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


// ── Student self-service data for the mobile app ─────────────────────────────
// The student's own record is req.user.entity_id; nothing here accepts an id from the client.
const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// GET /api/portal/timetable — the student's class timetable (latest academic year on file)
async function getMyTimetable(req, res) {
  const { rows } = await db.query(
    `SELECT te.day_of_week, p.period_no AS period_number, p.name AS period_name,
            p.start_time, p.end_time, p.is_break, te.subject AS subject_name, te.room,
            t.full_name AS teacher_name
       FROM students st
       JOIN timetable_entries te ON te.class_id = st.class_id
       JOIN periods p ON p.id = te.period_id
       LEFT JOIN teachers t ON t.id = te.teacher_id
      WHERE st.id = $1
        AND te.academic_year = (SELECT te2.academic_year FROM timetable_entries te2
                                 WHERE te2.class_id = st.class_id ORDER BY te2.created_at DESC LIMIT 1)
      ORDER BY te.day_of_week, p.period_no`,
    [req.user.entity_id]
  );
  res.json({ success: true, data: rows.map((r) => ({ ...r, day_no: r.day_of_week, day_of_week: DAY_NAMES[r.day_of_week] || String(r.day_of_week) })) });
}

// GET /api/portal/library — books issued to the student
async function getMyLibrary(req, res) {
  const { rows } = await db.query(
    `SELECT bi.id, b.title AS book_title, b.author, bi.issue_date::text AS issue_date, bi.due_date::text AS due_date, bi.return_date::text AS return_date,
            CASE WHEN bi.return_date IS NULL AND bi.due_date < (NOW() AT TIME ZONE 'Asia/Karachi')::date
                 THEN 'overdue' ELSE bi.status END AS status,
            lf.fine_amount
       FROM book_issues bi
       JOIN book_copies cop ON cop.id = bi.book_copy_id
       JOIN books b ON b.id = cop.book_id
       LEFT JOIN library_fines lf ON lf.issue_id = bi.id
      WHERE bi.borrower_type = 'student' AND bi.borrower_id = $1
      ORDER BY bi.issue_date DESC
      LIMIT 200`,
    [req.user.entity_id]
  );
  res.json({ success: true, data: rows.map((r) => ({ ...r, fine_amount: r.fine_amount == null ? null : Number(r.fine_amount) })) });
}

const gradeFor = (pct) => (pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B' : pct >= 60 ? 'C' : pct >= 50 ? 'D' : 'F');

// GET /api/portal/exam-results — per-subject marks of exams the school has published
async function getMyExamResults(req, res) {
  const { rows } = await db.query(
    `SELECT e.id AS exam_id, e.exam_name AS exam_title, e.start_date::text AS exam_date,
            sub.name AS subject_name, sm.obtained_marks, es.total_marks, es.passing_marks
       FROM student_marks sm
       JOIN exams e ON e.id = sm.exam_id
       JOIN exam_subjects es ON es.exam_id = sm.exam_id AND es.class_id = sm.class_id AND es.subject_id = sm.subject_id
       JOIN subjects sub ON sub.id = sm.subject_id
      WHERE sm.student_id = $1 AND e.results_published_at IS NOT NULL
      ORDER BY e.start_date DESC, sub.name`,
    [req.user.entity_id]
  );
  res.json({
    success: true,
    data: rows.map((r) => {
      const obtained = Number(r.obtained_marks), total = Number(r.total_marks), passing = Number(r.passing_marks);
      return { ...r, marks_obtained: obtained, total_marks: total, passing_marks: passing,
        grade: gradeFor(total ? (obtained / total) * 100 : 0), status: obtained >= passing ? 'pass' : 'fail' };
    }),
  });
}

// GET /api/portal/attendance — the student's daily attendance, newest first
async function getMyAttendance(req, res) {
  const { rows } = await db.query(
    `SELECT date::text AS date, status, remarks FROM attendance
      WHERE entity_type = 'student' AND entity_id = $1 AND period_id IS NULL
      ORDER BY date DESC LIMIT 300`,
    [req.user.entity_id]
  );
  res.json({ success: true, data: rows });
}


// GET /api/portal/fees — invoices of all the parent's children (or the student's own)
async function getMyFees(req, res) {
  const byParent = req.user.role === 'parent';
  const { rows } = await db.query(
    `SELECT fi.id, fi.invoice_no, fi.invoice_type, fi.billing_month, fi.due_date::text AS due_date, fi.status, fi.academic_year,
            fi.total_amount, fi.paid_amount, fi.discount_amount, fi.fine_amount,
            (fi.total_amount + fi.fine_amount - fi.discount_amount) AS net_amount,
            (fi.total_amount + fi.fine_amount - fi.discount_amount - fi.paid_amount) AS balance,
            fi.created_at, s.id AS student_id, s.full_name AS student_name
       FROM fee_invoices fi
       JOIN students s ON s.id = fi.student_id
      WHERE s.deleted_at IS NULL AND ${byParent ? 's.parent_user_id' : 's.id'} = $1
      ORDER BY fi.created_at DESC
      LIMIT 200`,
    [byParent ? req.user.id : req.user.entity_id]
  );
  res.json({ success: true, data: rows });
}


// GET /api/portal/teacher-timetable — the signed-in teacher's own periods (latest year on file per class)
async function getMyTeachingTimetable(req, res) {
  const { rows } = await db.query(
    `SELECT te.day_of_week, p.period_no AS period_number, p.name AS period_name, p.start_time, p.end_time,
            COALESCE(te.subject, t.subject) AS subject_name, te.room, c.name AS class_name, c.section
       FROM timetable_entries te
       JOIN periods p ON p.id = te.period_id
       JOIN classes c ON c.id = te.class_id
       JOIN teachers t ON t.id = te.teacher_id
      WHERE te.teacher_id = $1 AND p.is_break = FALSE
        AND te.academic_year = (SELECT te2.academic_year FROM timetable_entries te2
                                 WHERE te2.class_id = te.class_id ORDER BY te2.created_at DESC LIMIT 1)
      ORDER BY te.day_of_week, p.period_no`,
    [req.user.entity_id]
  );
  res.json({ success: true, data: rows.map((r) => ({ ...r, day_no: r.day_of_week, day_of_week: DAY_NAMES[r.day_of_week] || String(r.day_of_week) })) });
}

module.exports = {
  getMyTeachingTimetable, getMyFees, getMyTimetable, getMyLibrary, getMyExamResults, getMyAttendance, getMyAnnouncements, getParentSlots, bookAsParent, cancelAsParent };
