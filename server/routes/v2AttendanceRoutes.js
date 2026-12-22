const express = require('express');
const dataStore = require('../db/dataStore');
const tokenService = require('../services/tokenService');
const geofenceService = require('../services/geofenceService');
const sseService = require('../services/sseService');
const analyticsEngine = require('../services/analyticsEngine');
const { HTU_ATTENDANCE_POLICY, getFacultyForDepartment } = require('../config/htuHandbook');
const { protect, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

// POST /api/attendance/check-in — Authenticated student checks in via dynamic QR or 60s online link
router.post('/check-in', protect, requireRole('student'), async (req, res, next) => {
  try {
    const { token, location, presence_report } = req.body;
    const peek = tokenService.peekTokenPayload(token);
    if (!peek || !peek.sid) {
      return res.status(400).json({ success: false, message: 'Invalid or malformed session credential.' });
    }

    const session = await dataStore.getSessionById(peek.sid);
    if (!session) {
      return res.status(404).json({ success: false, message: 'Lecture session not found.' });
    }
    if (session.status !== 'active') {
      return res.status(400).json({ success: false, message: 'This lecture session is not currently open for check-in.' });
    }

    // 1. Verify HMAC-SHA256 signature & expiry
    const verification = tokenService.verifyDynamicToken(token, session.signing_key_ref, {
      expectedSessionId: session.session_id,
    });
    if (!verification.valid) {
      return res.status(verification.expired ? 410 : 400).json({
        success: false,
        expired: Boolean(verification.expired),
        message: verification.reason,
      });
    }

    // 2. Verify course enrolment + department/stream eligibility
    const enrolled = await dataStore.isStudentEnrolled(session.course_id, req.user.user_id);
    if (!enrolled) {
      return res.status(403).json({
        success: false,
        code: 'NOT_ENROLLED',
        message: `You are not enrolled in ${session.course?.code} (${session.course?.class_group}). Only enrolled students in the ${session.course?.department} — ${session.course?.stream} stream may check in.`,
      });
    }

    // 3. Accuracy-aware proximity screening (Table 3.1) — skipped for online sessions
    const prox = geofenceService.evaluateProximity({
      deliveryMode: session.delivery_mode,
      venue: session.venue,
      location,
    });

    const record = await dataStore.createOrRetryAttendance({
      session_id: session.session_id,
      student_id: req.user.user_id,
      check_in_method: session.delivery_mode === 'online' ? 'online_link' : 'qr_geofence',
      distance_d: prox.distance_d,
      accuracy_u: prox.accuracy_u,
      proximity_class: prox.proximity_class,
      presence_report: ['present', 'absent', 'late'].includes(presence_report) ? presence_report : null,
      initial_status: 'pending',
    });

    // Notify live lecturer roster & dashboard via SSE
    const dashboard = await analyticsEngine.buildSessionDashboard(session.session_id);
    sseService.broadcast(session.session_id, 'dashboard_update', dashboard);

    res.status(201).json({
      success: true,
      data: {
        attendance: record,
        proximity: prox,
        session: {
          session_id: session.session_id,
          title: session.title,
          delivery_mode: session.delivery_mode,
          course: session.course,
        },
      },
      message:
        session.delivery_mode === 'online'
          ? 'Online check-in recorded. Waiting for lecturer to confirm your name on the meeting participant list.'
          : `Check-in recorded (${prox.proximity_class.toUpperCase()} priority). Waiting for lecturer physical confirmation.`,
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
});

// GET /api/attendance/my — Student's attendance history + per-course semester standing
router.get('/my', protect, async (req, res, next) => {
  try {
    const [records, summary] = await Promise.all([
      dataStore.listAttendanceForStudent(req.user.user_id),
      analyticsEngine.computeStudentAttendanceSummary(req.user.user_id),
    ]);
    res.json({ success: true, data: records, summary });
  } catch (err) {
    next(err);
  }
});

// GET /api/attendance/my-summary — Student's per-course semester attendance standing (3-week rule)
router.get('/my-summary', protect, async (req, res, next) => {
  try {
    const courses = await analyticsEngine.computeStudentAttendanceSummary(req.user.user_id);
    res.json({
      success: true,
      data: {
        policy: HTU_ATTENDANCE_POLICY,
        courses,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/attendance/session/:sessionId/me — Student's live status for a specific session
router.get('/session/:sessionId/me', protect, async (req, res, next) => {
  try {
    const session = await dataStore.getSessionById(req.params.sessionId);
    if (!session) return res.status(404).json({ success: false, message: 'Session not found.' });
    const record = await dataStore.findAttendance(req.params.sessionId, req.user.user_id);
    const openRound = (session.rounds || []).find((r) => r.status === 'open') || null;
    res.json({ success: true, data: { attendance: record, openRound, sessionStatus: session.status } });
  } catch (err) {
    next(err);
  }
});

// POST /api/attendance/session/:sessionId/presence-report — Confirmed student corroborates lecturer presence
router.post('/session/:sessionId/presence-report', protect, requireRole('student'), async (req, res, next) => {
  try {
    const { presence_report } = req.body;
    if (!['present', 'absent', 'late'].includes(presence_report)) {
      return res.status(400).json({ success: false, message: 'presence_report must be present, late, or absent.' });
    }
    const existing = await dataStore.findAttendance(req.params.sessionId, req.user.user_id);
    if (!existing) {
      return res.status(403).json({ success: false, message: 'You must check in to this session first.' });
    }
    const updated = await dataStore.updateAttendanceStatus(existing.attendance_id, { presence_report });
    const dashboard = await analyticsEngine.buildSessionDashboard(req.params.sessionId);
    sseService.broadcast(req.params.sessionId, 'dashboard_update', dashboard);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// GET /api/attendance/session/:sessionId — Proximity-prioritised named roster
router.get('/session/:sessionId', protect, requireRole('lecturer', 'hod', 'dean_faculty', 'quality_assurance', 'admin'), async (req, res, next) => {
  try {
    const session = await dataStore.getSessionById(req.params.sessionId);
    if (!session) return res.status(404).json({ success: false, message: 'Session not found.' });
    if (
      req.user.role === 'hod' &&
      String(session.course?.department || '').trim().toLowerCase() !== String(req.user.department || '').trim().toLowerCase()
    ) {
      return res.status(403).json({ success: false, message: 'Access restricted to attendance registers in your department.' });
    }
    if (
      req.user.role === 'dean_faculty' &&
      String(session.course?.faculty || getFacultyForDepartment(session.course?.department) || '').trim().toLowerCase() !==
        String(req.user.faculty || '').trim().toLowerCase()
    ) {
      return res.status(403).json({ success: false, message: 'Access restricted to attendance registers in your faculty.' });
    }
    const list = await dataStore.listAttendanceForSession(req.params.sessionId);
    const sorted = geofenceService.sortAttendanceByProximity(list);
    const roster = await dataStore.getCourseRoster(session.course_id);
    const checkedInIds = new Set(list.map((a) => a.student_id));
    const notCheckedIn = roster.filter((r) => !checkedInIds.has(r.user_id));

    res.json({
      success: true,
      data: {
        attendance: sorted,
        notCheckedIn,
        venue: session.venue,
        delivery_mode: session.delivery_mode,
      },
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/attendance/:attendanceId/confirm — Confirm or reject initial/final named attendance (lecturer-only write/execute)
router.patch('/:attendanceId/confirm', protect, requireRole('lecturer'), async (req, res, next) => {
  try {
    const { phase = 'initial', status = 'confirmed', sessionId } = req.body;
    if (!['confirmed', 'rejected', 'pending'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }
    const patch = { confirmed_by: req.user.user_id };
    if (phase === 'final') patch.final_status = status;
    else patch.initial_status = status;

    const updated = await dataStore.updateAttendanceStatus(req.params.attendanceId, patch);
    if (!updated) return res.status(404).json({ success: false, message: 'Attendance record not found.' });

    const sid = sessionId || updated.session_id;
    await dataStore.writeLog({
      actor_id: req.user.user_id,
      actor_role: req.user.role,
      action: `${phase.toUpperCase()}_ATTENDANCE_${status.toUpperCase()}`,
      target_type: 'attendance',
      target_id: updated.attendance_id,
    });

    const dashboard = await analyticsEngine.buildSessionDashboard(sid);
    sseService.broadcast(sid, 'dashboard_update', dashboard);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/attendance/session/:sessionId/bulk-confirm — Confirm all High/Online check-ins or Final reconciliation (lecturer-only execute)
router.post('/session/:sessionId/bulk-confirm', protect, requireRole('lecturer'), async (req, res, next) => {
  try {
    const { phase = 'initial' } = req.body;
    const list = await dataStore.listAttendanceForSession(req.params.sessionId);
    let count = 0;

    for (const rec of list) {
      if (phase === 'initial') {
        if (rec.initial_status === 'pending' && ['high', 'na_online'].includes(rec.proximity_class)) {
          await dataStore.updateAttendanceStatus(rec.attendance_id, {
            initial_status: 'confirmed',
            confirmed_by: req.user.user_id,
          });
          count++;
        }
      } else if (phase === 'final') {
        if (rec.initial_status === 'confirmed' && rec.final_status !== 'confirmed') {
          await dataStore.updateAttendanceStatus(rec.attendance_id, {
            final_status: 'confirmed',
            confirmed_by: req.user.user_id,
          });
          count++;
        }
      }
    }

    await dataStore.writeLog({
      actor_id: req.user.user_id,
      actor_role: req.user.role,
      action: `BULK_CONFIRM_${phase.toUpperCase()}_${count}`,
      target_type: 'session',
      target_id: req.params.sessionId,
    });

    const dashboard = await analyticsEngine.buildSessionDashboard(req.params.sessionId);
    sseService.broadcast(req.params.sessionId, 'dashboard_update', dashboard);
    res.json({ success: true, confirmedCount: count });
  } catch (err) {
    next(err);
  }
});

// POST /api/attendance/session/:sessionId/manual-exception — Supervised manual confirmation (lecturer-only write/execute)
router.post('/session/:sessionId/manual-exception', protect, requireRole('lecturer'), async (req, res, next) => {
  try {
    const { studentId } = req.body;
    if (!studentId) return res.status(400).json({ success: false, message: 'studentId is required.' });

    const session = await dataStore.getSessionById(req.params.sessionId);
    if (!session) return res.status(404).json({ success: false, message: 'Session not found.' });

    const enrolled = await dataStore.isStudentEnrolled(session.course_id, studentId);
    if (!enrolled) {
      return res.status(403).json({ success: false, message: 'Student is not enrolled in this course.' });
    }

    const record = await dataStore.createOrRetryAttendance({
      session_id: session.session_id,
      student_id: studentId,
      check_in_method: 'manual_exception',
      distance_d: null,
      accuracy_u: null,
      proximity_class: session.delivery_mode === 'online' ? 'na_online' : 'uncertain',
      initial_status: 'confirmed',
      confirmed_by: req.user.user_id,
    });

    await dataStore.writeLog({
      actor_id: req.user.user_id,
      actor_role: req.user.role,
      action: 'MANUAL_EXCEPTION_CONFIRM',
      target_type: 'attendance',
      target_id: record.attendance_id,
    });

    const dashboard = await analyticsEngine.buildSessionDashboard(session.session_id);
    sseService.broadcast(session.session_id, 'dashboard_update', dashboard);
    res.status(201).json({ success: true, data: record });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
    next(err);
  }
});

module.exports = router;
