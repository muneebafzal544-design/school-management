/**
 * Access control on per-record endpoints. Real routers + real JWT, mocked DB.
 */
jest.mock('../src/db', () => ({
  query: jest.fn(),
  connect: jest.fn(),
  schemaStore: { run: (_s, fn) => fn(), getStore: () => undefined },
  raw: { query: jest.fn() },
  on: jest.fn(),
}));
jest.mock('../src/middleware/auditLog', () => ({
  auditMiddleware: () => (_req, _res, next) => next(),
  logAction: jest.fn(),
}));

const express = require('express');
const request = require('supertest');
const jwt     = require('jsonwebtoken');
const db      = require('../src/db');
const { verifyToken } = require('../src/middleware/authMiddleware');
const errorHandler    = require('../src/middleware/errorHandler');

const app = express();
app.use(express.json());
app.use(verifyToken);
app.use('/documents',   require('../src/routes/documentRoutes'));
app.use('/discipline',  require('../src/routes/disciplineRoutes'));
app.use('/hostel',      require('../src/routes/hostelRoutes'));
app.use('/pay',         require('../src/routes/onlinePaymentRoutes'));
app.use('/tracking',    require('../src/routes/trackingRoutes'));
app.use('/quizzes',     require('../src/routes/quizRoutes'));
app.use('/hw',          require('../src/routes/homeworkSubmissionRoutes'));
app.use('/plan',        require('../src/routes/studyPlannerRoutes'));
app.use(errorHandler);

const token = (role, entity_id = 7, id = 100) =>
  `Bearer ${jwt.sign({ id, role, entity_id }, process.env.JWT_SECRET)}`;
const call = (method, url, role, body) =>
  request(app)[method](url).set('Authorization', token(role)).send(body);

beforeEach(() => db.query.mockReset().mockResolvedValue({ rows: [] }));

describe('staff-only reads', () => {
  const urls = [
    '/documents', '/documents/1',
    '/discipline', '/discipline/1', '/discipline/summary', '/discipline/trend',
    '/hostel', '/hostel/summary', '/hostel/rooms', '/hostel/boarders',
    '/pay/status/T1',
  ];
  test.each(urls)('%s rejects student and parent without touching data', async (url) => {
    for (const role of ['student', 'parent']) {
      expect((await call('get', url, role)).status).toBe(403);
    }
    expect(db.query).not.toHaveBeenCalled();
  });
  test.each(urls)('%s still lets a teacher through', async (url) => {
    expect((await call('get', url, 'teacher')).status).not.toBe(403);
  });
});

describe('students are limited to their own records', () => {
  test('homework history', async () => {
    expect((await call('get', '/hw/student/8/history', 'student')).status).toBe(403);
    expect((await call('get', '/hw/student/7/history', 'student')).status).toBe(200);
    expect((await call('get', '/hw/student/8/history', 'teacher')).status).toBe(200);
  });
  test('submitting homework', async () => {
    expect((await call('post', '/hw/1/submissions', 'student', { student_id: 8 })).status).toBe(403);
    expect((await call('post', '/hw/1/submissions', 'student', { student_id: 7, status: 'checked' })).status).toBe(403);
    expect((await call('post', '/hw/1/submissions', 'student', { student_id: 7, status: 'submitted' })).status).toBe(201);
  });
  test('study plan', async () => {
    expect((await call('get', '/plan/student/8', 'student')).status).toBe(403);
    expect((await call('patch', '/plan/1/complete', 'student', {})).status).toBe(403);
  });
  test('quiz attempt results', async () => {
    db.query.mockResolvedValue({ rows: [{ student_id: 8 }] });
    expect((await call('get', '/quizzes/attempts/1', 'student')).status).toBe(403);
    db.query.mockResolvedValue({ rows: [{ student_id: 7 }] });
    expect((await call('get', '/quizzes/attempts/1', 'student')).status).toBe(200);
  });
  test('quiz start uses the token identity, not the body', async () => {
    await call('post', '/quizzes/1/start', 'student', { student_id: 8 });
    db.query.mockResolvedValueOnce({ rows: [{ id: 1, status: 'published' }] });
    db.query.mockClear();
    db.query.mockResolvedValueOnce({ rows: [{ id: 1, status: 'published' }] });
    await call('post', '/quizzes/1/start', 'student', { student_id: 8 });
    expect(db.query.mock.calls[1][1]).toEqual(['1', 7]);
  });
});

describe('bus location', () => {
  test.each(['student', 'parent'])('%s unrelated to the bus is rejected', async (role) => {
    expect((await call('get', '/tracking/live/3', role)).status).toBe(403);
    expect((await call('get', '/tracking/route-stops/3', role)).status).toBe(403);
    expect((await call('post', '/tracking/emergency', role, { busId: 3 })).status).toBe(403);
  });
  test('a related parent gets the stops', async () => {
    db.query.mockResolvedValue({ rows: [{ ok: 1 }] });
    expect((await call('get', '/tracking/route-stops/3', 'parent')).status).toBe(200);
  });
});

describe('cache key', () => {
  test('differs by user and by router', async () => {
    jest.resetModules();
    const keys = [];
    jest.doMock('../src/cache/redis', () => ({ get: async (k) => { keys.push(k); return null; }, set: jest.fn() }));
    const { cacheRoute } = require('../src/cache/cacheMiddleware');
    const run = (id, baseUrl) =>
      cacheRoute(60)({ user: { id, schema: 's' }, query: {}, method: 'GET', path: '/', baseUrl }, { json() {} }, () => {});
    await run(1, '/api/classes');
    await run(2, '/api/classes');
    await run(1, '/api/subjects');
    expect(new Set(keys).size).toBe(3);
  });
});

describe('payment callbacks without a configured secret', () => {
  test('are rejected even with a hash computed from an empty key', () => {
    delete process.env.JAZZCASH_INTEGRITY_SALT;
    delete process.env.EASYPAISA_HASH_KEY;
    jest.resetModules();
    const crypto = require('crypto');
    const svc = require('../src/services/onlinePaymentService');
    const hmac = (s) => crypto.createHmac('sha256', '').update(s).digest('hex');
    expect(svc.verifyJazzCashCallback({ pp_A: 'x', pp_SecureHash: hmac('&x').toUpperCase() })).toBe(false);
    expect(svc.verifyEasyPaisaCallback({ a: 'x', signature: hmac('a=x') })).toBe(false);
  });
});
