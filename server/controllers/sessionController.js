/**
 * Session Controller
 *
 * A session is one class meeting under a course. Creating a session
 * generates a unique qrToken (on the model) and this controller turns
 * that token into an actual scannable QR code image (a data URL) the
 * lecturer can display or print — students scan it to reach the
 * public evaluation form for exactly that session.
 */

const QRCode = require('qrcode');
const Session = require('../models/Session');
const Course = require('../models/Course');

// The base URL the QR code should point to. Set EVALUATION_BASE_URL
// in .env to your deployed client URL, e.g. https://smf.example.com
const BASE_URL = process.env.EVALUATION_BASE_URL || 'http://localhost:5173';

// @desc    Create a session for a course (auto-generates QR token + image)
// @route   POST /api/sessions
// @access  lecturer, hod, admin
const createSession = async (req, res, next) => {
  try {
    const { courseId, title, scheduledAt, classGroup } = req.body;

    if (!courseId) {
      return res.status(400).json({ success: false, message: 'courseId is required' });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    if (req.user.role === 'lecturer' && String(course.lecturer) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'You can only create sessions for your own courses' });
    }

    const session = await Session.create({
      course: course._id,
      lecturer: course.lecturer,
      title: title || '',
      classGroup: classGroup || course.classGroup || '',
      scheduledAt: scheduledAt || Date.now(),
    });

    const evaluationUrl = `${BASE_URL}/evaluate/${session.qrToken}`;
    const qrDataUrl = await QRCode.toDataURL(evaluationUrl, { margin: 1, width: 320 });

    res.status(201).json({
      success: true,
      data: {
        session,
        evaluationUrl,
        qrDataUrl, // <img src={qrDataUrl} /> on the frontend — no client-side QR lib needed
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    List sessions for a course (with QR re-derivable on demand)
// @route   GET /api/sessions/course/:courseId
// @access  lecturer (own), hod, admin
const getSessionsForCourse = async (req, res, next) => {
  try {
    const sessions = await Session.find({ course: req.params.courseId }).sort({ scheduledAt: -1 });
    res.json({ success: true, count: sessions.length, data: sessions });
  } catch (error) {
    next(error);
  }
};

// @desc    List sessions created by current lecturer (or across all courses)
// @route   GET /api/sessions/my
// @access  lecturer, hod, admin
const getMySessions = async (req, res, next) => {
  try {
    const filter = req.user.role === 'lecturer' ? { lecturer: req.user._id } : {};
    const sessions = await Session.find(filter)
      .populate('course', 'code title department classGroup')
      .populate('lecturer', 'name email')
      .sort({ scheduledAt: -1 })
      .limit(50);
    res.json({ success: true, count: sessions.length, data: sessions });
  } catch (error) {
    next(error);
  }
};

// @desc    Regenerate the QR image for an existing session (e.g. to reprint)
// @route   GET /api/sessions/:id/qr
// @access  lecturer (own), hod, admin
const getSessionQr = async (req, res, next) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }

    const evaluationUrl = `${BASE_URL}/evaluate/${session.qrToken}`;
    const qrDataUrl = await QRCode.toDataURL(evaluationUrl, { margin: 1, width: 320 });

    res.json({ success: true, data: { evaluationUrl, qrDataUrl } });
  } catch (error) {
    next(error);
  }
};

// @desc    Get public session info by QR token — powers the evaluation landing page
// @route   GET /api/sessions/public/:qrToken
// @access  PUBLIC (no auth — this is what an anonymous student hits after scanning)
const getSessionByToken = async (req, res, next) => {
  try {
    const session = await Session.findOne({ qrToken: req.params.qrToken })
      .populate('course', 'code title department classGroup')
      .populate('lecturer', 'name');

    if (!session) {
      return res.status(404).json({ success: false, message: 'This evaluation link is invalid' });
    }

    res.json({
      success: true,
      data: {
        sessionId: session._id,
        isOpen: session.isOpen,
        title: session.title,
        classGroup: session.classGroup || session.course?.classGroup || '',
        department: session.course?.department || '',
        scheduledAt: session.scheduledAt,
        course: session.course,
        lecturer: session.lecturer,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Close a session (stop accepting new evaluations)
// @route   PUT /api/sessions/:id/close
// @access  lecturer (own), hod, admin
const closeSession = async (req, res, next) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }

    if (req.user.role === 'lecturer' && String(session.lecturer) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'You can only close your own sessions' });
    }

    session.isOpen = false;
    session.closedAt = new Date();
    await session.save();

    res.json({ success: true, data: session });
  } catch (error) {
    next(error);
  }
};

// @desc    Get currently open sessions for students (public, no auth)
// @route   GET /api/sessions/public/active
const getActiveSessions = async (req, res, next) => {
  try {
    const sessions = await Session.find({ isOpen: true })
      .populate('course', 'code title department classGroup')
      .populate('lecturer', 'name')
      .sort({ createdAt: -1 })
      .limit(10);

    res.json({ success: true, data: sessions });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSession,
  getSessionsForCourse,
  getMySessions,
  getSessionQr,
  getSessionByToken,
  getActiveSessions,
  closeSession,
};
