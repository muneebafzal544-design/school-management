// Student and parent self-service: announcements and parent-teacher meetings.
const db = require('../db');
const AppError = require('../utils/AppError');
const { ownClassFilter } = require('../middleware/ownership');

const AUDIENCE = { student: 'students', parent: 'parents' };

// GET /api/announcements/mine
async function getMyAnnouncements(req, res) {
  const own = ownClassFilter(req.user, 'a.class_id', 2);
  const { rows } = await db.query(
    `SELECT a.id, a.title, a.message, a.announcement_type, a.priority, a.created_at,
            c.name AS class_name, c.section AS class_section
     FROM announcements a
     LEFT JOIN classes c ON c.id = a.class_id
     WHERE a.is_active
       AND (a.expires_at IS NULL OR a.expires_at > NOW())
       AND (
         (a.target_audience IN ('all', $1) AND (a.class_id IS NULL OR ${own.sql}))
         OR (a.target_audience = 'class' AND ${own.sql})
       )
     ORDER BY
       CASE a.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END,
       a.created_at DESC
     LIMIT 100`,
    [AUDIENCE[req.user.role], own.value]
  );
  res.json({ success: true, data: rows });
}

// Teachers of a student's class: class teacher, subject teachers, timetabled teachers
const TEACHERS_OF_STUDENT = `
  SELECT t.teacher_id FROM students st
  JOIN LATERAL (
    SELECT c.teacher_id FROM classes c WHERE c.id = st.class_id
    UNION SELECT cs.teacher_id FROM class_subjects cs WHERE cs.class_id = st.class_id AND cs.is_active
    UNION SELECT te.teacher_id FROM timetable_entries te WHERE te.class_id = st.class_id
  ) t ON TRUE
  WHERE st.id = $1 AND t.teacher_id IS NOT NULL`;

// GET /api/meetings/parent/slots?student_id=
// Another family's booking shows only as "booked", with no details.
async function getParentSlots(req, res) {
  const { rows } = await db.query(
    `SELECT ms.id, ms.slot_date::text AS slot_date, ms.start_time, ms.end_time, ms.location,
            ms.is_booked, t.full_name AS teacher_name,
            mb.id AS booking_id, mb.notes
     FROM meeting_slots ms
     JOIN teachers t ON t.id = ms.teacher_id
     LEFT JOIN meeting_bookings mb
       ON mb.slot_id = ms.id AND mb.status = 'confirmed' AND mb.student_id = $1
     WHERE ms.slot_date >= (NOW() AT TIME ZONE 'Asia/Karachi')::date
       AND ms.teacher_id IN (${TEACHERS_OF_STUDENT})
     ORDER BY ms.slot_date, ms.start_time
     LIMIT 200`,
    [req.query.student_id]
  );
  res.json({ success: true, data: rows });
}

// POST /api/meetings/parent/slots/:id/book  { student_id, notes }
async function bookAsParent(req, res) {
  const { student_id, notes } = req.body;
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    // Lock the child first so two quick requests cannot both pass the one-per-teacher check
    await client.query('SELECT id FROM students WHERE id = $1 FOR UPDATE', [student_id]);

    const { rows: [slot] } = await client.query(
      `SELECT * FROM meeting_slots
       WHERE id = $2 AND slot_date >= (NOW() AT TIME ZONE 'Asia/Karachi')::date AND teacher_id IN (${TEACHERS_OF_STUDENT})
       FOR UPDATE`,
      [student_id, req.params.id]
    );
    if (!slot) throw new AppError('This meeting time is not available.', 404);
    if (slot.is_booked) throw new AppError('This time has just been booked. Please pick another.', 409);

    const { rowCount: already } = await client.query(
      `SELECT 1 FROM meeting_bookings mb
       JOIN meeting_slots ms ON ms.id = mb.slot_id
       WHERE mb.student_id = $1 AND mb.status = 'confirmed'
         AND ms.teacher_id = $2 AND ms.slot_date >= (NOW() AT TIME ZONE 'Asia/Karachi')::date`,
      [student_id, slot.teacher_id]
    );
    if (already) throw new AppError('You already have an upcoming meeting with this teacher.', 409);

    const { rows: [booking] } = await client.query(
      `INSERT INTO meeting_bookings (slot_id, student_id, parent_name, parent_phone, parent_email, notes, status)
       SELECT $1, s.id, COALESCE(u.name, s.father_name), COALESCE(s.father_phone, s.guardian_phone),
              COALESCE(u.email, s.father_email), $3, 'confirmed'
       FROM students s
       LEFT JOIN users u ON u.id = $4
       WHERE s.id = $2
       RETURNING id`,
      [slot.id, student_id, String(notes || '').trim().slice(0, 500) || null, req.user.id]
    );
    await client.query('UPDATE meeting_slots SET is_booked = TRUE WHERE id = $1', [slot.id]);
    await client.query('COMMIT');
    res.status(201).json({ success: true, data: booking, message: 'Meeting booked' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// PUT /api/meetings/parent/bookings/:id/cancel
async function cancelAsParent(req, res) {
  const { rows: [row] } = await db.query(
    `WITH cancelled AS (
       UPDATE meeting_bookings mb SET status = 'cancelled', updated_at = NOW()
       FROM students s, meeting_slots ms
       WHERE mb.id = $1 AND mb.status = 'confirmed'
         AND s.id = mb.student_id AND s.parent_user_id = $2
         AND ms.id = mb.slot_id AND ms.slot_date >= (NOW() AT TIME ZONE 'Asia/Karachi')::date
       RETURNING mb.slot_id
     )
     UPDATE meeting_slots SET is_booked = FALSE
     WHERE id IN (SELECT slot_id FROM cancelled)
     RETURNING id`,
    [req.params.id, req.user.id]
  );
  if (!row) throw new AppError('Booking not found.', 404);
  res.json({ success: true, message: 'Booking cancelled' });
}

module.exports = { getMyAnnouncements, getParentSlots, bookAsParent, cancelAsParent };
