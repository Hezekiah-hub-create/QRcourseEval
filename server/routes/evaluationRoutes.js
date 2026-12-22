const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const {
  submitEvaluation,
  getSessionEvaluations,
  getLecturerTrend,
} = require('../controllers/evaluationController');

const CAN_VIEW = ['lecturer', 'hod', 'admin'];

// ── Public (no auth) ───────────────────────────────────────────────
// @route   POST /api/evaluations/public/:qrToken
// @desc    The only public write in this feature — anonymous student submission
router.post('/public/:qrToken', submitEvaluation);

// ── Protected analytics ────────────────────────────────────────────
// @route   GET /api/evaluations/trend?lecturerId=&courseId=
router.get('/trend', protect, authorize(...CAN_VIEW), getLecturerTrend);

// @route   GET /api/evaluations/session/:sessionId
router.get('/session/:sessionId', protect, authorize(...CAN_VIEW), getSessionEvaluations);

module.exports = router;
