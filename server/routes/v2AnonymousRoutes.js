const express = require('express');
const dataStore = require('../db/dataStore');
const tokenService = require('../services/tokenService');
const sentimentService = require('../services/sentimentService');
const sseService = require('../services/sseService');
const analyticsEngine = require('../services/analyticsEngine');
const { protect, requireRole } = require('../middleware/authMiddleware');

const credentialsRouter = express.Router();
const anonymousRouter = express.Router();

/**
 * POST /api/credentials/issue (AUTHENTICATED — Identified Zone A -> Anonymous Zone B boundary)
 *
 * Confirmed student presents either:
 *   - a fresh round dynamic QR/link token (`roundToken`), OR
 *   - `{ sessionId, roundId }` if already in the verified in-app flow with an open round.
 *
 * Enforces:
 *   - Pulse round requires `initial_status === 'confirmed'`
 *   - Final round requires `final_status === 'confirmed'` (end-of-lecture reconciliation!)
 *   - At most ONE issuance per confirmed student per round (UNIQUE (attendance_id, round_id))
 *   - Stores ONLY SHA-256(rawToken) in `anonymous_credentials` with ZERO student/attendance IDs
 */
credentialsRouter.post('/issue', protect, requireRole('student'), async (req, res, next) => {
  try {
    let { roundToken, sessionId, roundId } = req.body;

    if (roundToken) {
      const peek = tokenService.peekTokenPayload(roundToken);
      if (!peek || !peek.sid) {
        return res.status(400).json({ success: false, message: 'Invalid round QR/link credential.' });
      }
      const sessForVerify = await dataStore.getSessionById(peek.sid);
      if (!sessForVerify) return res.status(404).json({ success: false, message: 'Session not found.' });

      const v = tokenService.verifyDynamicToken(roundToken, sessForVerify.signing_key_ref, {
        expectedSessionId: sessForVerify.session_id,
      });
      if (!v.valid) {
        return res.status(v.expired ? 410 : 400).json({ success: false, expired: Boolean(v.expired), message: v.reason });
      }
      sessionId = v.payload.sid;
      if (v.payload.rid) roundId = v.payload.rid;
    }

    if (!sessionId) {
      return res.status(400).json({ success: false, message: 'Session or round token is required.' });
    }

    const session = await dataStore.getSessionById(sessionId);
    if (!session || session.status !== 'active') {
      return res.status(400).json({ success: false, message: 'Session is not active.' });
    }

    const round = roundId
      ? await dataStore.getRoundById(roundId)
      : (session.rounds || []).find((r) => r.status === 'open');

    if (!round || round.session_id !== session.session_id || round.status !== 'open') {
      return res.status(400).json({ success: false, message: 'No open feedback round found for this session.' });
    }

    const attendance = await dataStore.findAttendance(session.session_id, req.user.user_id);
    if (!attendance) {
      return res.status(403).json({ success: false, message: 'You must check in and be confirmed before receiving a feedback credential.' });
    }

    if (round.round_type === 'pulse' && attendance.initial_status !== 'confirmed') {
      return res.status(403).json({
        success: false,
        message: 'Your attendance has not yet been confirmed by the lecturer or session operator.',
      });
    }

    if (round.round_type === 'final' && attendance.final_status !== 'confirmed') {
      return res.status(403).json({
        success: false,
        message: 'End-of-lecture final roster confirmation is required before you can claim a final evaluation credential.',
      });
    }

    const { rawToken, tokenHash } = tokenService.generateAnonymousCredential();
    const expiresAt = new Date(Date.now() + 20 * 60_000).toISOString(); // 20-minute round expiry window

    await dataStore.issueCredentialTx({
      attendance_id: attendance.attendance_id,
      session_id: session.session_id,
      round_id: round.round_id,
      round_type: round.round_type,
      token_hash: tokenHash,
      expires_at: expiresAt,
    });

    // Deliberately DO NOT log student_id alongside tokenHash or cred_id (Act 843)
    res.status(201).json({
      success: true,
      data: {
        anonymousToken: rawToken,
        roundType: round.round_type,
        roundPrompt: round.prompt,
        expiresAt,
        sessionTitle: session.title,
        courseCode: session.course?.code,
        courseTitle: session.course?.title,
      },
      message: 'Single-use anonymous feedback credential issued. Your identity is detached from this token.',
    });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
    next(err);
  }
});

/**
 * POST /api/anonymous/evaluations/redeem (STRICTLY UNAUTHENTICATED — Isolated Zone B)
 *
 * Does NOT read `req.user`, `Authorization` headers, or cookies.
 * Atomically burns the SHA-256 token hash via conditional UPDATE ... RETURNING
 * and stores ONLY coarsened 5-minute time buckets, redacted comments, VADER sentiment, and themes.
 */
anonymousRouter.post('/redeem', async (req, res, next) => {
  const receivedAt = Date.now();
  try {
    const {
      anonymousToken,
      pulseChoice,
      clarity,
      engagement,
      pace,
      overall,
      overall_quality,
      comment = '',
      clientSubmittedAt,
    } = req.body;

    if (!anonymousToken || typeof anonymousToken !== 'string') {
      return res.status(400).json({ success: false, message: 'A valid single-use anonymous credential is required.' });
    }

    const tokenHash = tokenService.hashAnonymousToken(anonymousToken.trim());
    const nlp = sentimentService.analyze(comment);

    const validPulse = ['proceed', 'clarify', 'too_fast', 'audio_visual'].includes(pulseChoice) ? pulseChoice : null;
    const clampRating = (v) => {
      const n = Number(v);
      return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
    };

    const c = clampRating(clarity);
    const e = clampRating(engagement);
    const p = clampRating(pace);
    const o = clampRating(overall ?? overall_quality);

    if (!validPulse && (!c || !e || !p || !o)) {
      return res.status(400).json({
        success: false,
        message: 'Provide either a valid pulse choice (proceed, clarify, too_fast, audio_visual) or all four 1–5 ratings.',
      });
    }

    const latencyMs = clientSubmittedAt
      ? Math.max(0, Math.min(60000, Date.now() - Number(clientSubmittedAt)))
      : Math.max(1, Date.now() - receivedAt);

    const saved = await dataStore.redeemCredentialAndSaveEvaluationTx({
      token_hash: tokenHash,
      pulse_choice: validPulse,
      clarity: c,
      engagement: e,
      pace: p,
      overall_quality: o,
      redacted_comment: nlp.redactedComment,
      vader_score: nlp.score,
      vader_sentiment: nlp.label,
      themes: nlp.themes,
      time_bucket: tokenService.coarsenTimeBucket(new Date()),
      delivery_latency_ms: latencyMs,
    });

    // Push real-time aggregate update to Lecturer SSE Dashboard immediately after DB commit
    const dashboard = await analyticsEngine.buildSessionDashboard(saved.session_id);
    sseService.broadcast(saved.session_id, 'dashboard_update', dashboard);

    res.status(201).json({
      success: true,
      message: 'Anonymous feedback submitted and single-use credential permanently burned.',
      data: {
        roundType: saved.round_type,
        sentiment: saved.vader_sentiment,
        themes: saved.themes,
        deliveryLatencyMs: saved.delivery_latency_ms,
      },
    });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
    next(err);
  }
});

module.exports = { credentialsRouter, anonymousRouter };
