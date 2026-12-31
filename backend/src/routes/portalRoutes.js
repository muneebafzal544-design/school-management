const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/authMiddleware');
const asyncHandler = require('../utils/asyncHandler');
const { getMyTeachingTimetable, getMyFees, getMyTimetable, getMyLibrary, getMyExamResults, getMyAttendance } = require('../controllers/portalController');

// Student self-service (the mobile app). Always the signed-in student's own record.
router.get('/timetable',    requireRole('student'), asyncHandler(getMyTimetable));
router.get('/teacher-timetable', requireRole('teacher'), asyncHandler(getMyTeachingTimetable));
router.get('/fees',         requireRole('student', 'parent'), asyncHandler(getMyFees));
router.get('/library',      requireRole('student'), asyncHandler(getMyLibrary));
router.get('/exam-results', requireRole('student'), asyncHandler(getMyExamResults));
router.get('/attendance',   requireRole('student'), asyncHandler(getMyAttendance));

module.exports = router;
