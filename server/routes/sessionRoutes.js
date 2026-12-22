const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const {
  createSession,
  getSessionsForCourse,
  getMySessions,
  getSessionQr,
  getSessionByToken,
  getActiveSessions,
  closeSession,
} = require('../controllers/sessionController');

const CAN_MANAGE = ['lecturer', 'hod', 'admin'];

// ── Public (no auth) — must come before any /:id style routes ────
// @route   GET /api/sessions/public/active
// @desc    List all currently open sessions for students
router.get('/public/active', getActiveSessions);

// @route   GET /api/sessions/public/:qrToken
// @desc    What a student's phone hits right after scanning the QR code
router.get('/public/:qrToken', getSessionByToken);

// ── Protected — lecturer/hod/admin session management ────────────
// @route   POST /api/sessions
router.post('/', protect, authorize(...CAN_MANAGE), createSession);

// @route   GET /api/sessions/my
// @desc    List sessions created by current lecturer (or across all courses)
router.get('/my', protect, authorize(...CAN_MANAGE), getMySessions);

// @route   GET /api/sessions/course/:courseId
router.get('/course/:courseId', protect, authorize(...CAN_MANAGE), getSessionsForCourse);

// @route   GET /api/sessions/:id/qr
router.get('/:id/qr', protect, authorize(...CAN_MANAGE), getSessionQr);

// @route   PUT /api/sessions/:id/close
router.put('/:id/close', protect, authorize(...CAN_MANAGE), closeSession);

module.exports = router;
