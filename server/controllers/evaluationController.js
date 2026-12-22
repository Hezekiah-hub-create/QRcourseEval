/**
 * Evaluation Controller
 *
 * submitEvaluation is the one PUBLIC write endpoint in this entire
 * feature — reached only via a session's QR code, no auth, nothing
 * that identifies the student. Everything else here is protected
 * analytics for lecturers/HOD/admin.
 */

const mongoose = require('mongoose');
const Evaluation = require('../models/Evaluation');
const Session = require('../models/Session');
const sentimentService = require('../services/sentimentService');

// @desc    Submit an anonymous evaluation for a session
// @route   POST /api/evaluations/public/:qrToken
// @access  PUBLIC
const submitEvaluation = async (req, res, next) => {
  try {
    const session = await Session.findOne({ qrToken: req.params.qrToken }).populate('course', 'department classGroup code title');

    if (!session) {
      return res.status(404).json({ success: false, message: 'This evaluation link is invalid' });
    }
    if (!session.isOpen) {
      return res.status(400).json({ success: false, message: 'This session is no longer accepting evaluations' });
    }

    // Eligibility check: verify student belongs to designated department and cohort
    const studentDept = req.user?.department || req.body.studentDepartment;
    const studentCohort = req.user?.classGroup || req.body.studentCohort;
    const targetDept = session.course?.department;
    const targetCohort = session.classGroup || session.course?.classGroup;

    const normalize = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    if (targetDept && studentDept && normalize(studentDept) !== normalize(targetDept)) {
      return res.status(403).json({
        success: false,
        message: `Department Restriction: This course (${session.course?.code || 'Course'}) is for ${targetDept} students. Students registered in ${studentDept} cannot evaluate this session.`,
      });
    }

    if (targetCohort && studentCohort && normalize(studentCohort) !== normalize(targetCohort)) {
      return res.status(403).json({
        success: false,
        message: `Cohort Restriction: This class session is designated for ${targetCohort}. Students registered in ${studentCohort} cannot evaluate this session.`,
      });
    }

    const { clarity, engagement, pace, overall, comment } = req.body;
    const ratings = { clarity, engagement, pace, overall };

    for (const [key, value] of Object.entries(ratings)) {
      const num = Number(value);
      if (!num || num < 1 || num > 5) {
        return res.status(400).json({ success: false, message: `Rating "${key}" must be a number from 1 to 5` });
      }
      ratings[key] = num;
    }

    const sentiment = sentimentService.analyze(comment);

    const evaluation = await Evaluation.create({
      session: session._id,
      course: session.course?._id || session.course,
      lecturer: session.lecturer,
      classGroup: targetCohort || '',
      ratings,
      comment: (comment || '').trim(),
      sentiment,
    });

    res.status(201).json({
      success: true,
      message: 'Thank you — your evaluation has been submitted anonymously.',
      data: { id: evaluation._id },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    List evaluations for one session
// @route   GET /api/evaluations/session/:sessionId
// @access  lecturer (own), hod, admin
const getSessionEvaluations = async (req, res, next) => {
  try {
    const evaluations = await Evaluation.find({ session: req.params.sessionId }).sort({ createdAt: -1 });
    res.json({ success: true, count: evaluations.length, data: evaluations });
  } catch (error) {
    next(error);
  }
};

// @desc    Trend analytics for a lecturer: average ratings + sentiment
//          distribution per session, ordered over time.
// @route   GET /api/evaluations/trend?lecturerId=&courseId=
// @access  lecturer (self by default), hod, admin
const getLecturerTrend = async (req, res, next) => {
  try {
    const lecturerId =
      req.user.role === 'lecturer' ? req.user._id : req.query.lecturerId;

    if (!lecturerId) {
      return res.status(400).json({ success: false, message: 'lecturerId is required' });
    }

    const match = { lecturer: new mongoose.Types.ObjectId(lecturerId) };
    if (req.query.courseId) {
      match.course = new mongoose.Types.ObjectId(req.query.courseId);
    }

    // Per-session trend: average ratings + sentiment counts, ordered by when the session happened
    const bySession = await Evaluation.aggregate([
      { $match: match },
      {
        $lookup: {
          from: 'sessions',
          localField: 'session',
          foreignField: '_id',
          as: 'sessionInfo',
        },
      },
      { $unwind: '$sessionInfo' },
      {
        $group: {
          _id: '$session',
          sessionTitle: { $first: '$sessionInfo.title' },
          scheduledAt: { $first: '$sessionInfo.scheduledAt' },
          responseCount: { $sum: 1 },
          avgClarity: { $avg: '$ratings.clarity' },
          avgEngagement: { $avg: '$ratings.engagement' },
          avgPace: { $avg: '$ratings.pace' },
          avgOverall: { $avg: '$ratings.overall' },
          positive: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'positive'] }, 1, 0] } },
          neutral: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'neutral'] }, 1, 0] } },
          negative: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'negative'] }, 1, 0] } },
        },
      },
      { $sort: { scheduledAt: 1 } },
    ]);

    // Overall summary across every session in scope
    const overall = await Evaluation.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalResponses: { $sum: 1 },
          avgOverall: { $avg: '$ratings.overall' },
          positive: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'positive'] }, 1, 0] } },
          neutral: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'neutral'] }, 1, 0] } },
          negative: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'negative'] }, 1, 0] } },
        },
      },
    ]);

    res.json({
      success: true,
      data: {
        sessions: bySession.map((s) => ({
          sessionId: s._id,
          title: s.sessionTitle,
          scheduledAt: s.scheduledAt,
          responseCount: s.responseCount,
          avgRatings: {
            clarity: Number(s.avgClarity.toFixed(2)),
            engagement: Number(s.avgEngagement.toFixed(2)),
            pace: Number(s.avgPace.toFixed(2)),
            overall: Number(s.avgOverall.toFixed(2)),
          },
          sentiment: { positive: s.positive, neutral: s.neutral, negative: s.negative },
        })),
        summary: overall[0]
          ? {
              totalResponses: overall[0].totalResponses,
              avgOverall: Number(overall[0].avgOverall.toFixed(2)),
              sentiment: {
                positive: overall[0].positive,
                neutral: overall[0].neutral,
                negative: overall[0].negative,
              },
            }
          : { totalResponses: 0, avgOverall: 0, sentiment: { positive: 0, neutral: 0, negative: 0 } },
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  submitEvaluation,
  getSessionEvaluations,
  getLecturerTrend,
};
