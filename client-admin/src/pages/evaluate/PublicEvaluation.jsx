import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import {
  ShieldCheck,
  MapPin,
  Video,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Send,
  RefreshCw,
  UserCheck,
  Clock,
} from 'lucide-react';
import platformService from '../../services/platformService';
import { apiUrl } from '../../config/apiConfig';
import logoImg from '../../assets/logo.jpg';

const RATING_FIELDS = [
  { key: 'clarity', label: 'Lecture Clarity', desc: 'How clear were the explanations?' },
  { key: 'engagement', label: 'Engagement', desc: 'How interactive was the lecture?' },
  { key: 'pace', label: 'Teaching Pace', desc: 'Was the pacing comfortable to follow?' },
  { key: 'overall', label: 'Overall Quality', desc: 'Overall rating for this lecture session' },
];

const PULSE_OPTIONS = [
  { key: 'proceed', label: 'Move On — I Understand', color: '#16a34a', bg: '#f0fdf4' },
  { key: 'clarify', label: 'Stay Here — Need Clarification', color: '#d97706', bg: '#fffbeb' },
  { key: 'too_fast', label: 'Pace Too Fast — Slow Down', color: '#ea580c', bg: '#fff7ed' },
  { key: 'audio_visual', label: 'Audio / Screen Visibility Issue', color: '#dc2626', bg: '#fef2f2' },
];

/**
 * Student Web Check-In & Anonymous Evaluation Portal (Reached via QR scan or 60s Online Link)
 * Implements the full Chapter 3 4-step workflow on web browsers:
 *  1. Resolve & validate HMAC-SHA256 dynamic token
 *  2. Student authentication + Check-In (GPS for in-person, N/A for online) + Lecturer Presence Report
 *  3. Wait for Lecturer/Verifier confirmation -> Claim Single-Use Anonymous Credential
 *  4. Submit Pulse or Final Evaluation to strictly unauthenticated anonymous endpoint (Act 843)
 */
const PublicEvaluation = () => {
  const { qrToken } = useParams();

  const [resolved, setResolved] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Local student auth (isolated from staff localStorage so testing in another tab works cleanly!)
  const [studentJwt, setStudentJwt] = useState(() => sessionStorage.getItem('stu_jwt') || '');
  const [studentUser, setStudentUser] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('stu_user') || 'null');
    } catch {
      return null;
    }
  });
  const [loginId, setLoginId] = useState('0322080011@htu.edu.gh');
  const [loginPw, setLoginPw] = useState('Password@123');
  const [authError, setAuthError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Step 2: Check-in + presence
  const [presenceChoice, setPresenceChoice] = useState('present');
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkInError, setCheckInError] = useState('');
  const [attendance, setAttendance] = useState(null);
  const [openRound, setOpenRound] = useState(null);

  // Step 3 & 4: Volatile Single-Use Anonymous Credential (NEVER persisted to storage!)
  const [anonCred, setAnonCred] = useState(null);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState('');

  // Form state
  const [pulseChoice, setPulseChoice] = useState('');
  const [ratings, setRatings] = useState({ clarity: 0, engagement: 0, pace: 0, overall: 0 });
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedResult, setSubmittedResult] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const data = await platformService.resolvePublicToken(decodeURIComponent(qrToken || ''));
        setResolved(data);
        if (data.round) setOpenRound(data.round);
      } catch (err) {
        setLoadError(err.message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [qrToken]);

  const pollStatus = useCallback(async () => {
    if (!studentJwt || !resolved?.session?.session_id) return;
    try {
      const st = await platformService.getMySessionStatus(resolved.session.session_id, studentJwt);
      if (st.attendance) setAttendance(st.attendance);
      setOpenRound(st.openRound || null);
    } catch {
      // ignore poll error
    }
  }, [studentJwt, resolved?.session?.session_id]);

  useEffect(() => {
    if (!studentJwt || !resolved?.session?.session_id || anonCred || submittedResult) return;
    pollStatus();
    const id = setInterval(pollStatus, 4000);
    return () => clearInterval(id);
  }, [studentJwt, resolved?.session?.session_id, anonCred, submittedResult, pollStatus]);

  const handleStudentLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      setLoggingIn(true);
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: loginId, password: loginPw }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Sign-in failed.');
      if (data.user?.role !== 'student') {
        throw new Error('Please sign in with a Student account (e.g. 0322080011@htu.edu.gh).');
      }
      sessionStorage.setItem('stu_jwt', data.token);
      sessionStorage.setItem('stu_user', JSON.stringify(data.user));
      setStudentJwt(data.token);
      setStudentUser(data.user);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setLoggingIn(false);
    }
  };

  const getBrowserLocation = () =>
    new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            timestamp: pos.timestamp,
          }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
      );
    });

  const handleCheckIn = async () => {
    setCheckInError('');
    try {
      setCheckingIn(true);
      const isOnline = resolved.session.delivery_mode === 'online';
      const location = isOnline ? null : await getBrowserLocation();
      const res = await platformService.studentCheckIn(
        {
          token: decodeURIComponent(qrToken || ''),
          location,
          presence_report: presenceChoice,
        },
        studentJwt
      );
      setAttendance(res.data.attendance);
      pollStatus();
    } catch (err) {
      setCheckInError(err.message);
    } finally {
      setCheckingIn(false);
    }
  };

  const handleClaimCredential = async () => {
    setClaimError('');
    try {
      setClaiming(true);
      const cred = await platformService.issueAnonymousCredential(
        {
          sessionId: resolved.session.session_id,
          roundId: openRound?.round_id,
        },
        studentJwt
      );
      setAnonCred(cred);
    } catch (err) {
      setClaimError(err.message);
    } finally {
      setClaiming(false);
    }
  };

  const handleRedeem = async (e) => {
    e.preventDefault();
    setSubmitError('');
    try {
      setSubmitting(true);
      const payload =
        anonCred.roundType === 'pulse'
          ? { anonymousToken: anonCred.anonymousToken, pulseChoice, comment }
          : { anonymousToken: anonCred.anonymousToken, ...ratings, comment };

      if (anonCred.roundType === 'pulse' && !pulseChoice) {
        setSubmitError('Please select a pulse response.');
        setSubmitting(false);
        return;
      }
      if (anonCred.roundType === 'final' && Object.values(ratings).some((v) => v < 1)) {
        setSubmitError('Please rate all four dimensions (1–5).');
        setSubmitting(false);
        return;
      }

      const res = await platformService.redeemAnonymousEvaluation(payload);
      setSubmittedResult(res.data);
      // Immediately wipe raw single-use credential from memory
      setAnonCred(null);
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const pageWrap = {
    minHeight: '100vh',
    background: '#f4f7fc',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    padding: '0 0 40px',
  };
  const card = {
    width: 'calc(100% - 32px)',
    maxWidth: 500,
    background: '#ffffff',
    borderRadius: 20,
    border: '1px solid #e2e8f0',
    boxShadow: '0 14px 36px rgba(0, 0, 102, 0.10)',
    padding: 26,
    height: 'fit-content',
    marginTop: 20,
    position: 'relative',
    zIndex: 2,
  };

  if (loading) {
    return (
      <div style={pageWrap}>
        <div style={{ ...card, textAlign: 'center', color: '#64748b' }}>Validating signed lecture credential...</div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div style={pageWrap}>
        <div style={{ ...card, textAlign: 'center' }}>
          <AlertTriangle size={38} color="#dc2626" style={{ marginBottom: 10 }} />
          <h3 style={{ margin: '0 0 8px', color: '#0f172a' }}>Credential Invalid or Expired</h3>
          <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>{loadError}</p>
        </div>
      </div>
    );
  }

  const sess = resolved.session;
  const isOnline = sess.delivery_mode === 'online';

  return (
    <div style={pageWrap}>
      {/* Solid HTU Navy Header — pinned on scroll */}
      <div
        style={{
          width: '100%',
          background: '#000066',
          padding: '20px 20px 22px',
          borderBottomLeftRadius: 20,
          borderBottomRightRadius: 20,
          color: '#ffffff',
          textAlign: 'center',
          position: 'sticky',
          top: 0,
          zIndex: 40,
          boxShadow: '0 4px 16px rgba(15, 23, 42, 0.14)',
        }}
      >
        <div style={{ maxWidth: 500, margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
          <img src={logoImg} alt="HTU" style={{ width: 52, height: 52, borderRadius: 14, background: '#fff', padding: 4, objectFit: 'contain', marginBottom: 4 }} />
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#c7d2fe' }}>
            {sess.course?.code} • {sess.course?.class_group}
          </div>
          <div style={{ fontSize: 20, fontWeight: 800 }}>{sess.title}</div>
          <div style={{ fontSize: 12, color: 'rgba(224,231,255,0.88)', display: 'inline-flex', alignItems: 'center', gap: 5, background: 'rgba(255,255,255,0.16)', padding: '4px 12px', borderRadius: 999, marginTop: 4 }}>
            {isOnline ? <Video size={12} /> : <MapPin size={12} />}
            {isOnline ? `Online Session (${sess.meeting_platform || 'Link'})` : sess.venue?.name || 'Campus Lecture Venue'}
          </div>
        </div>
      </div>

      <div style={card}>

        {/* Completed State */}
        {submittedResult ? (
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            <CheckCircle2 size={46} color="#16a34a" style={{ marginBottom: 10 }} />
            <h3 style={{ margin: '0 0 6px', color: '#0f172a' }}>Feedback Submitted</h3>
            <p style={{ fontSize: 13, color: '#475569', marginBottom: 6 }}>
              Thank you. Your response has been recorded anonymously and is not linked to your student account.
            </p>
          </div>
        ) : anonCred ? (
          /* STEP 4: STRICTLY ANONYMOUS REDEMPTION FORM */
          <form onSubmit={handleRedeem}>
            <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 10, padding: '10px 12px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#065f46' }}>
              <Lock size={15} />
              <span>Your response is anonymous and is never linked to your student ID.</span>
            </div>

            <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a', marginBottom: 12 }}>
              {anonCred.roundPrompt}
            </div>

            {anonCred.roundType === 'pulse' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                {PULSE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setPulseChoice(opt.key)}
                    style={{
                      padding: '12px 14px',
                      borderRadius: 10,
                      border: pulseChoice === opt.key ? `2px solid ${opt.color}` : '1px solid #e2e8f0',
                      background: pulseChoice === opt.key ? opt.bg : '#fff',
                      color: '#0f172a',
                      fontWeight: 600,
                      fontSize: 13,
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 16 }}>
                {RATING_FIELDS.map((f) => (
                  <div key={f.key}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{f.label}</div>
                    <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>{f.desc}</div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRatings((prev) => ({ ...prev, [f.key]: n }))}
                          style={{
                            flex: 1,
                            height: 38,
                            borderRadius: 8,
                            border: '1px solid #cbd5e1',
                            background: ratings[f.key] === n ? '#000066' : '#fff',
                            color: ratings[f.key] === n ? '#fff' : '#334155',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 5 }}>
                Optional Anonymous Comment (PII automatically redacted)
              </label>
              <textarea
                rows={3}
                placeholder="Share constructive feedback about clarity, pace, examples, or audibility..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13 }}
              />
            </div>

            {submitError && <div style={{ color: '#dc2626', fontSize: 13, marginBottom: 10 }}>{submitError}</div>}

            <button
              type="submit"
              disabled={submitting}
              style={{
                width: '100%',
                background: '#000066',
                color: '#fff',
                border: 'none',
                padding: '12px',
                borderRadius: 10,
                fontSize: 14,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <Send size={15} />
              <span>{submitting ? 'Submitting Anonymously...' : 'Submit Anonymous Feedback'}</span>
            </button>
          </form>
        ) : !studentJwt ? (
          /* STEP 1: STUDENT AUTHENTICATION */
          <form onSubmit={handleStudentLogin}>
            <h3 style={{ margin: '0 0 6px', fontSize: 16, color: '#0f172a' }}>Step 1: Verify Student Enrolment</h3>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
              Sign in to verify your course enrolment and record attendance. Your identity is never linked to feedback responses.
            </p>
            <div style={{ marginBottom: 10 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Student Email or Index Number</label>
              <input
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14 }}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Password</label>
              <input
                type="password"
                value={loginPw}
                onChange={(e) => setLoginPw(e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14 }}
              />
            </div>
            {authError && <div style={{ color: '#dc2626', fontSize: 13, marginBottom: 10 }}>{authError}</div>}
            <button
              type="submit"
              disabled={loggingIn}
              style={{ width: '100%', background: '#000066', color: '#fff', border: 'none', padding: 12, borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
            >
              {loggingIn ? 'Verifying...' : 'Sign In & Continue'}
            </button>
          </form>
        ) : !attendance ? (
          /* STEP 2: ATTENDANCE CHECK-IN + LECTURER PRESENCE REPORT */
          <div>
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12, marginBottom: 14, fontSize: 12, color: '#334155' }}>
              Signed in as <strong>{studentUser?.full_name}</strong> ({studentUser?.index_or_staff_id})<br />
              Department: <strong>{studentUser?.department}</strong> (Locked) • Stream: <strong>{studentUser?.stream}</strong>
            </div>

            <h3 style={{ margin: '0 0 6px', fontSize: 16, color: '#0f172a' }}>Step 2: Record Lecture Attendance</h3>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
              {isOnline
                ? 'Online session: GPS is not required. Your check-in will be verified against the meeting participant list.'
                : 'In-person session: Your browser will request a one-time GPS reading for proximity review priority.'}
            </p>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                Is the lecturer in class?
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                {[
                  ['present', 'Lecturer Present'],
                  ['late', 'Arrived Late'],
                  ['absent', 'Lecturer Absent'],
                ].map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setPresenceChoice(val)}
                    style={{
                      flex: 1,
                      padding: '8px 6px',
                      borderRadius: 8,
                      border: presenceChoice === val ? '2px solid #000066' : '1px solid #cbd5e1',
                      background: presenceChoice === val ? '#eef2ff' : '#fff',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {checkInError && <div style={{ color: '#dc2626', fontSize: 13, marginBottom: 10 }}>{checkInError}</div>}

            <button
              onClick={handleCheckIn}
              disabled={checkingIn}
              style={{
                width: '100%',
                background: '#000066',
                color: '#fff',
                border: 'none',
                padding: 12,
                borderRadius: 10,
                fontSize: 14,
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <UserCheck size={16} />
              <span>{checkingIn ? 'Checking In...' : 'Submit Attendance Check-In'}</span>
            </button>
          </div>
        ) : (
          /* STEP 3: VERIFICATION STATUS & CLAIM ANONYMOUS CREDENTIAL */
          <div>
            <div
              style={{
                background: attendance.initial_status === 'confirmed' ? '#ecfdf5' : '#fffbeb',
                border: `1px solid ${attendance.initial_status === 'confirmed' ? '#a7f3d0' : '#fde68a'}`,
                borderRadius: 12,
                padding: 14,
                marginBottom: 16,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14, color: attendance.initial_status === 'confirmed' ? '#065f46' : '#92400e', marginBottom: 4 }}>
                {attendance.initial_status === 'confirmed' ? <ShieldCheck size={18} /> : <Clock size={18} />}
                <span>
                  {attendance.initial_status === 'confirmed'
                    ? 'Attendance Confirmed by Verifier!'
                    : 'Waiting for Lecturer Confirmation...'}
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#475569' }}>
                Proximity Class: <strong style={{ textTransform: 'uppercase' }}>{attendance.proximity_class}</strong> • Final Reconciliation: <strong style={{ textTransform: 'capitalize' }}>{attendance.final_status}</strong>
              </div>
            </div>

            {openRound ? (
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 14, marginBottom: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase', marginBottom: 4 }}>
                  Open {openRound.round_type} Round
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#0f172a', marginBottom: 12 }}>{openRound.prompt}</div>

                {claimError && <div style={{ color: '#dc2626', fontSize: 12, marginBottom: 10 }}>{claimError}</div>}

                <button
                  onClick={handleClaimCredential}
                  disabled={claiming || attendance.initial_status !== 'confirmed'}
                  style={{
                    width: '100%',
                    background: attendance.initial_status === 'confirmed' ? '#000066' : '#94a3b8',
                    color: '#fff',
                    border: 'none',
                    padding: 12,
                    borderRadius: 10,
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: attendance.initial_status === 'confirmed' ? 'pointer' : 'not-allowed',
                  }}
                >
                  {claiming ? 'Issuing Anonymous Token...' : 'Claim Single-Use Anonymous Credential'}
                </button>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: 16, color: '#64748b', fontSize: 13 }}>
                No feedback round is currently open. Keep this page open — it checks automatically every few seconds.
              </div>
            )}

            <button
              onClick={pollStatus}
              style={{
                width: '100%',
                background: '#f1f5f9',
                color: '#334155',
                border: '1px solid #cbd5e1',
                padding: 9,
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <RefreshCw size={13} />
              <span>Refresh Confirmation Status</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default PublicEvaluation;
