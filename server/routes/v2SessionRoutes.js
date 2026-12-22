const express = require('express');
const QRCode = require('qrcode');
const dataStore = require('../db/dataStore');
const tokenService = require('../services/tokenService');
const sseService = require('../services/sseService');
const analyticsEngine = require('../services/analyticsEngine');
const { getFacultyForDepartment } = require('../config/htuHandbook');
const { protect, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

const APPROVED_PLATFORMS = ['Zoom', 'Google Meet', 'Microsoft Teams'];

function getFrontendOrigin(req) {
  return process.env.FRONTEND_URL || req.headers.origin || `${req.protocol}://${req.get('host')}`;
}

// GET /api/sessions/public/resolve-token?token=...
// Validates HMAC & expiry of a dynamic QR/link token and returns non-sensitive session metadata
router.get('/public/resolve-token', async (req, res, next) => {
  try {
    const rawToken = String(req.query.token || '').trim();
    const peek = tokenService.peekTokenPayload(rawToken);
    if (!peek || !peek.sid) {
      return res.status(400).json({ success: false, message: 'Unrecognised or malformed lecture QR/link token.' });
    }

    const session = await dataStore.getSessionById(peek.sid);
    if (!session) {
      return res.status(404).json({ success: false, message: 'Lecture session not found.' });
    }

    const check = tokenService.verifyDynamicToken(rawToken, session.signing_key_ref, {
      expectedSessionId: session.session_id,
    });
    if (!check.valid) {
      return res.status(check.expired ? 410 : 400).json({ success: false, expired: Boolean(check.expired), message: check.reason });
    }

    const round = check.payload.rid ? await dataStore.getRoundById(check.payload.rid) : null;

    res.json({
      success: true,
      data: {
        purpose: check.payload.p, // 'checkin' | 'round'
        expiresAt: new Date(check.payload.exp * 1000).toISOString(),
        session: {
          session_id: session.session_id,
          title: session.title,
          delivery_mode: session.delivery_mode,
          meeting_platform: session.meeting_platform,
          status: session.status,
          lecturer_name: session.lecturer_name,
          course: session.course,
          venue: session.venue ? { code: session.venue.code, name: session.venue.name, building: session.venue.building, radius_r: session.venue.radius_r } : null,
        },
        round,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/sessions/student/active — enrolled sessions for the logged-in student (strictly matching stream)
router.get('/student/active', protect, async (req, res, next) => {
  try {
    const myCourses = await dataStore.listCourses({ studentId: req.user.user_id });
    const studentStream = String(req.user.stream || '').trim().toLowerCase();
    const courseIds = new Set(
      myCourses
        .filter((c) => {
          if (!studentStream || !c.stream) return true;
          return String(c.stream).trim().toLowerCase() === studentStream;
        })
        .map((c) => c.course_id)
    );
    const allSessions = await dataStore.listSessions();
    const mySessions = allSessions.filter((s) => courseIds.has(s.course_id) && s.status !== 'closed');

    // Attach student's own attendance state for each session
    const enriched = await Promise.all(
      mySessions.map(async (s) => {
        const myAttendance = await dataStore.findAttendance(s.session_id, req.user.user_id);
        return { ...s, myAttendance };
      })
    );
    res.json({ success: true, data: enriched });
  } catch (err) {
    next(err);
  }
});

// GET /api/sessions — list sessions scoped along the HTU Academic Chain
router.get('/', protect, async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === 'lecturer') filter.lecturerId = req.user.user_id;
    if (req.query.courseId) filter.courseId = req.query.courseId;
    if (req.query.status) filter.status = req.query.status;
    let sessions = await dataStore.listSessions(filter);
    if (req.user.role === 'hod') {
      sessions = sessions.filter((s) => s.course?.department === req.user.department);
    } else if (req.user.role === 'dean_faculty') {
      sessions = sessions.filter(
        (s) => (s.course?.faculty || getFacultyForDepartment(s.course?.department)) === req.user.faculty
      );
    }
    res.json({ success: true, data: sessions });
  } catch (err) {
    next(err);
  }
});

const sameUnit = (a, b) =>
  Boolean(a && b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase());

function canReadCourseScope(user, course) {
  if (!course) return true;
  if (user.role === 'hod') return sameUnit(course.department, user.department);
  if (user.role === 'dean_faculty') {
    return sameUnit(course.faculty || getFacultyForDepartment(course.department), user.faculty);
  }
  return true;
}

// GET /api/sessions/course/:courseId
router.get('/course/:courseId', protect, async (req, res, next) => {
  try {
    const course = await dataStore.getCourseById(req.params.courseId);
    if (!course) return res.status(404).json({ success: false, message: 'Course not found.' });
    if (!canReadCourseScope(req.user, course)) {
      return res.status(403).json({ success: false, message: 'Access restricted to lectures in your department or faculty.' });
    }
    const sessions = await dataStore.listSessions({ courseId: req.params.courseId });
    res.json({ success: true, data: sessions });
  } catch (err) {
    next(err);
  }
});

// POST /api/sessions — schedule or activate an in-person or online lecture session (lecturer-only write/execute)
router.post('/', protect, requireRole('lecturer'), async (req, res, next) => {
  try {
    const {
      course_id,
      courseId,
      venue_id,
      venueId,
      title,
      delivery_mode = 'in_person',
      meeting_platform = null,
      meeting_url = null,
      scheduled_start,
      scheduled_end,
      min_response_threshold = 3,
      auto_activate = true,
    } = req.body;

    const cid = course_id || courseId;
    if (!cid || !title) {
      return res.status(400).json({ success: false, message: 'Course and lecture title are required.' });
    }

    const course = await dataStore.getCourseById(cid);
    if (!course) return res.status(404).json({ success: false, message: 'Course not found.' });
    if (course.lecturer_id !== req.user.user_id) {
      return res.status(403).json({
        success: false,
        message: 'Only the Lecturer assigned to this course may launch or schedule its lecture sessions.',
      });
    }

    if (delivery_mode === 'online' && meeting_platform && !APPROVED_PLATFORMS.includes(meeting_platform)) {
      return res.status(400).json({ success: false, message: `Meeting platform must be one of: ${APPROVED_PLATFORMS.join(', ')}.` });
    }

    const session = await dataStore.createSession({
      course_id: cid,
      lecturer_id: course.lecturer_id,
      venue_id: delivery_mode === 'in_person' ? (venue_id || venueId || null) : null,
      title: title.trim(),
      delivery_mode,
      meeting_platform: delivery_mode === 'online' ? (meeting_platform || 'Google Meet') : null,
      meeting_url: delivery_mode === 'online' ? meeting_url : null,
      scheduled_start,
      scheduled_end,
      min_response_threshold,
      auto_activate: Boolean(auto_activate),
    });

    await dataStore.writeLog({
      actor_id: req.user.user_id,
      actor_role: req.user.role,
      action: 'CREATE_SESSION',
      target_type: 'session',
      target_id: session.session_id,
    });

    res.status(201).json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
});

// GET /api/sessions/:sessionId
router.get('/:sessionId', protect, async (req, res, next) => {
  try {
    const session = await dataStore.getSessionById(req.params.sessionId);
    if (!session) return res.status(404).json({ success: false, message: 'Session not found.' });
    if (!canReadCourseScope(req.user, session.course)) {
      return res.status(403).json({ success: false, message: 'Access restricted to lectures in your department or faculty.' });
    }
    res.json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
});

// POST /api/sessions/:sessionId/check-in-lecturer — lecturer records check-in & activates session (lecturer-only execute)
router.post('/:sessionId/check-in-lecturer', protect, requireRole('lecturer'), async (req, res, next) => {
  try {
    const updated = await dataStore.updateSession(req.params.sessionId, {
      status: 'active',
      lecturer_check_in: new Date().toISOString(),
    });
    if (!updated) return res.status(404).json({ success: false, message: 'Session not found.' });
    await dataStore.writeLog({
      actor_id: req.user.user_id,
      actor_role: req.user.role,
      action: 'LECTURER_CHECK_IN',
      target_type: 'session',
      target_id: updated.session_id,
    });
    const dashboard = await analyticsEngine.buildSessionDashboard(updated.session_id);
    sseService.broadcast(updated.session_id, 'dashboard_update', dashboard);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/sessions/:sessionId/exception-activate — lecturer-only execute
router.post('/:sessionId/exception-activate', protect, requireRole('lecturer'), async (req, res, next) => {
  try {
    const updated = await dataStore.updateSession(req.params.sessionId, {
      status: 'active',
      exception_mode: true,
      exception_by: req.user.user_id,
    });
    if (!updated) return res.status(404).json({ success: false, message: 'Session not found.' });
    await dataStore.writeLog({
      actor_id: req.user.user_id,
      actor_role: req.user.role,
      action: 'ACTIVATE_EXCEPTION_SESSION',
      target_type: 'session',
      target_id: updated.session_id,
    });
    const dashboard = await analyticsEngine.buildSessionDashboard(updated.session_id);
    sseService.broadcast(updated.session_id, 'dashboard_update', dashboard);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// PUT /api/sessions/:sessionId/close — lecturer-only execute
router.put('/:sessionId/close', protect, requireRole('lecturer'), async (req, res, next) => {
  try {
    const session = await dataStore.getSessionById(req.params.sessionId);
    if (!session) return res.status(404).json({ success: false, message: 'Session not found.' });
    for (const r of session.rounds || []) {
      if (r.status === 'open') await dataStore.closeRound(r.round_id);
    }
    const updated = await dataStore.updateSession(req.params.sessionId, { status: 'closed' });
    await dataStore.writeLog({
      actor_id: req.user.user_id,
      actor_role: req.user.role,
      action: 'CLOSE_SESSION',
      target_type: 'session',
      target_id: updated.session_id,
    });
    const dashboard = await analyticsEngine.buildSessionDashboard(updated.session_id);
    sseService.broadcast(updated.session_id, 'dashboard_update', dashboard);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// GET /api/sessions/:sessionId/dynamic-token?purpose=checkin|round&roundId=...
// Generates fresh short-lived HMAC-SHA256 rotating QR PNG (30s in-person) or Signed Link (60s online) — lecturer-only execute
router.get('/:sessionId/dynamic-token', protect, requireRole('lecturer'), async (req, res, next) => {
  try {
    const session = await dataStore.getSessionById(req.params.sessionId);
    if (!session) return res.status(404).json({ success: false, message: 'Session not found.' });
    if (session.status !== 'active') {
      return res.status(400).json({ success: false, message: 'Session must be active to issue QR codes or signed links.' });
    }

    const purpose = req.query.purpose === 'round' ? 'round' : 'checkin';
    const roundId = req.query.roundId || null;
    if (purpose === 'round' && !roundId) {
      return res.status(400).json({ success: false, message: 'roundId is required when purpose=round.' });
    }

    const signed = tokenService.signDynamicToken({
      sessionId: session.session_id,
      signingKeyRef: session.signing_key_ref,
      purpose,
      roundId,
      intervalSec: session.token_interval_sec || (session.delivery_mode === 'online' ? 60 : 30),
    });

    const origin = getFrontendOrigin(req);
    const signedUrl = `${origin}/evaluate/${encodeURIComponent(signed.token)}`;
    const qrDataUrl = await QRCode.toDataURL(signedUrl, {
      width: 360,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    });

    res.json({
      success: true,
      data: {
        ...signed,
        purpose,
        roundId,
        delivery_mode: session.delivery_mode,
        signedUrl,
        qrDataUrl,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/sessions/:sessionId/rounds — open a pulse or final evaluation round (lecturer-only execute)
router.post('/:sessionId/rounds', protect, requireRole('lecturer'), async (req, res, next) => {
  try {
    const session = await dataStore.getSessionById(req.params.sessionId);
    if (!session) return res.status(404).json({ success: false, message: 'Session not found.' });
    if (session.status !== 'active') {
      return res.status(400).json({ success: false, message: 'Session must be active to open a feedback round.' });
    }

    const round_type = req.body.round_type === 'final' ? 'final' : 'pulse';
    // Close any currently open rounds of the same type cleanly
    for (const r of session.rounds || []) {
      if (r.status === 'open') await dataStore.closeRound(r.round_id);
    }

    const round = await dataStore.createRound({
      session_id: session.session_id,
      round_type,
      prompt: req.body.prompt,
    });

    await dataStore.writeLog({
      actor_id: req.user.user_id,
      actor_role: req.user.role,
      action: `OPEN_${round_type.toUpperCase()}_ROUND`,
      target_type: 'round',
      target_id: round.round_id,
    });

    const dashboard = await analyticsEngine.buildSessionDashboard(session.session_id);
    sseService.broadcast(session.session_id, 'dashboard_update', dashboard);

    res.status(201).json({ success: true, data: round });
  } catch (err) {
    next(err);
  }
});

// PUT /api/sessions/:sessionId/rounds/:roundId/close — lecturer-only execute
router.put('/:sessionId/rounds/:roundId/close', protect, requireRole('lecturer'), async (req, res, next) => {
  try {
    const closed = await dataStore.closeRound(req.params.roundId);
    if (!closed) return res.status(404).json({ success: false, message: 'Round not found.' });
    const dashboard = await analyticsEngine.buildSessionDashboard(req.params.sessionId);
    sseService.broadcast(req.params.sessionId, 'dashboard_update', dashboard);
    res.json({ success: true, data: closed });
  } catch (err) {
    next(err);
  }
});

// GET /api/sessions/:sessionId/dashboard — full live dashboard snapshot
router.get('/:sessionId/dashboard', protect, requireRole('lecturer', 'hod', 'dean_faculty', 'quality_assurance', 'admin'), async (req, res, next) => {
  try {
    const dashboard = await analyticsEngine.buildSessionDashboard(req.params.sessionId);
    if (!dashboard) return res.status(404).json({ success: false, message: 'Session not found.' });
    if (!canReadCourseScope(req.user, dashboard.session?.course)) {
      return res.status(403).json({ success: false, message: 'Access restricted to lectures in your department or faculty.' });
    }
    res.json({ success: true, data: dashboard });
  } catch (err) {
    next(err);
  }
});

// GET /api/sessions/:sessionId/stream — Real-Time SSE Dashboard Stream (Objective 4)
router.get('/:sessionId/stream', protect, requireRole('lecturer', 'hod', 'dean_faculty', 'quality_assurance', 'admin'), async (req, res, next) => {
  try {
    const dashboard = await analyticsEngine.buildSessionDashboard(req.params.sessionId);
    if (!dashboard) return res.status(404).json({ success: false, message: 'Session not found.' });
    if (!canReadCourseScope(req.user, dashboard.session?.course)) {
      return res.status(403).json({ success: false, message: 'Access restricted to lectures in your department or faculty.' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    // Send initial snapshot immediately
    res.write(`event: dashboard_update\ndata: ${JSON.stringify({ ...dashboard, serverTimestamp: Date.now() })}\n\n`);
    sseService.subscribe(req.params.sessionId, res);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
