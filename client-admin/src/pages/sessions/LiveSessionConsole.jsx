import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  QrCode,
  Tv,
  Copy,
  Check,
  Users,
  Radio,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Lock,
  ExternalLink,
  X,
  Video,
  MapPin,
  UserCheck,
  UserX,
  Clock,
  CheckCircle2,
  Activity,
} from 'lucide-react';
import platformService from '../../services/platformService';
import LoadingState from '../../components/LoadingState';
import { useAuth } from '../../context/AuthContext';
import logoImg from '../../assets/logo.jpg';

const CAMPUS_BG = 'https://htu.edu.gh/wp-content/uploads/2022/06/HEAD-PHOTOS-06-2048x978.jpg';

const PROX_BADGE = {
  high: { bg: '#dcfce7', color: '#15803d', label: 'High Priority' },
  uncertain: { bg: '#fef3c7', color: '#b45309', label: 'Uncertain' },
  low: { bg: '#fee2e2', color: '#b91c1c', label: 'Low Priority' },
  na_online: { bg: '#eef2ff', color: '#000066', label: 'Online (N/A)' },
};

const PULSE_META = [
  { key: 'proceed', label: 'Move On — Clear', color: '#16a34a' },
  { key: 'clarify', label: 'Need Clarification', color: '#f59e0b' },
  { key: 'too_fast', label: 'Pace Too Fast', color: '#ea580c' },
  { key: 'audio_visual', label: 'Audio / Visual Issue', color: '#dc2626' },
];

const LiveSessionConsole = () => {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const canExecute = user?.role === 'lecturer';

  const [tab, setTab] = useState(canExecute ? 'qr' : 'dashboard'); // 'qr' | 'roster' | 'dashboard'
  const [dashboard, setDashboard] = useState(null);
  const [rosterData, setRosterData] = useState({ attendance: [], notCheckedIn: [], venue: null });
  const [sseStatus, setSseStatus] = useState('connecting');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Dynamic rotating QR / Signed Link state
  const [tokenPurpose, setTokenPurpose] = useState('checkin'); // 'checkin' | 'round'
  const [selectedRoundId, setSelectedRoundId] = useState('');
  const [dynamicCred, setDynamicCred] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [copied, setCopied] = useState(false);
  const [projectorMode, setProjectorMode] = useState(false);

  // Round creation state
  const [pulsePrompt, setPulsePrompt] = useState('How clearly are you following the current topic?');
  const [busyAction, setBusyAction] = useState('');

  const loadRoster = useCallback(async () => {
    try {
      const data = await platformService.getSessionAttendance(sessionId);
      setRosterData(data);
    } catch (err) {
      console.error('Failed to load attendance roster:', err);
    }
  }, [sessionId]);

  const refreshDynamicToken = useCallback(
    async (purposeOverride, roundIdOverride) => {
      const p = purposeOverride ?? tokenPurpose;
      const rid = roundIdOverride ?? selectedRoundId;
      if (p === 'round' && !rid) return;
      try {
        const data = await platformService.getDynamicToken(sessionId, { purpose: p, roundId: rid });
        setDynamicCred(data);
        const rem = Math.max(0, Math.ceil((new Date(data.expiresAt).getTime() - Date.now()) / 1000));
        setSecondsLeft(rem);
      } catch {
        setDynamicCred(null);
      }
    },
    [sessionId, tokenPurpose, selectedRoundId]
  );

  // Initial load + SSE live subscription
  useEffect(() => {
    let unsub = () => {};
    const boot = async () => {
      try {
        setLoading(true);
        const snap = await platformService.getSessionDashboard(sessionId);
        setDashboard(snap);
        if (!canExecute || snap?.session?.status === 'closed') {
          setTab('dashboard');
        }
        await loadRoster();

        unsub = platformService.subscribeSessionStream(
          sessionId,
          (liveSnap) => {
            setDashboard(liveSnap);
            loadRoster();
          },
          setSseStatus
        );
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    boot();
    return () => unsub();
  }, [sessionId, loadRoster]);

  // Auto-rotate dynamic QR/Link whenever session is active (lecturer-only execute)
  useEffect(() => {
    if (!canExecute || !dashboard || dashboard.session.status !== 'active') return;
    refreshDynamicToken();
  }, [canExecute, dashboard?.session?.status, tokenPurpose, selectedRoundId, refreshDynamicToken]);

  useEffect(() => {
    if (!canExecute || !dynamicCred || dashboard?.session?.status !== 'active') return;
    const timer = setInterval(() => {
      const rem = Math.max(0, Math.ceil((new Date(dynamicCred.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem <= 1) {
        refreshDynamicToken();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [dynamicCred, dashboard?.session?.status, refreshDynamicToken]);

  const handleCopyLink = () => {
    if (!dynamicCred?.signedUrl) return;
    navigator.clipboard.writeText(dynamicCred.signedUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleConfirm = async (attendanceId, phase, status) => {
    await platformService.confirmAttendance(attendanceId, { phase, status, sessionId });
    await loadRoster();
  };

  const handleBulkConfirm = async (phase) => {
    setBusyAction(`bulk-${phase}`);
    try {
      await platformService.bulkConfirmAttendance(sessionId, phase);
      await loadRoster();
    } finally {
      setBusyAction('');
    }
  };

  const handleManualException = async (studentId) => {
    await platformService.manualExceptionConfirm(sessionId, studentId);
    await loadRoster();
  };

  const handleOpenRound = async (roundType) => {
    setBusyAction(`open-${roundType}`);
    try {
      const round = await platformService.openRound(sessionId, {
        round_type: roundType,
        prompt: roundType === 'final' ? 'End-of-lecture evaluation (Clarity, Engagement, Pace, Overall)' : pulsePrompt,
      });
      setTokenPurpose('round');
      setSelectedRoundId(round.round_id);
      await refreshDynamicToken('round', round.round_id);
    } finally {
      setBusyAction('');
    }
  };

  const handleCloseRound = async (roundId) => {
    await platformService.closeRound(sessionId, roundId);
    if (selectedRoundId === roundId) {
      setTokenPurpose('checkin');
      setSelectedRoundId('');
    }
  };

  const handleCloseSession = async () => {
    if (!window.confirm('Close this lecture session and stop all active rounds?')) return;
    await platformService.closeSession(sessionId);
    const snap = await platformService.getSessionDashboard(sessionId);
    setDashboard(snap);
  };

  if (loading) {
    return <LoadingState variant="page" fullHeight label="Loading session" />;
  }

  if (error || !dashboard) {
    return (
      <div style={{ padding: 24 }}>
        <div style={{ background: '#fef2f2', color: '#b91c1c', padding: 16, borderRadius: 10 }}>
          {error || 'Session not found.'}
        </div>
      </div>
    );
  }

  const { session, integrity, pulse, final: finalEval, alerts, presenceCorroboration, privacyThreshold, telemetry } = dashboard;
  const openRound = (session.rounds || []).find((r) => r.status === 'open') || null;
  const isOnline = session.delivery_mode === 'online';
  const intervalSec = dynamicCred?.intervalSec || session.token_interval_sec || (isOnline ? 60 : 30);
  const pctLeft = Math.min(100, Math.max(0, (secondsLeft / intervalSec) * 100));

  const statusBadge =
    session.status === 'active'
      ? { bg: '#dcfce7', color: '#15803d', border: '#bbf7d0', label: 'Live', dot: '#16a34a' }
      : session.status === 'closed'
      ? { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1', label: 'Closed', dot: null }
      : { bg: '#fef3c7', color: '#b45309', border: '#fde68a', label: 'Scheduled', dot: null };

  const metaChipStyle = {
    background: '#ffffff',
    border: '1px solid #e2e8f0',
    color: '#475569',
    padding: '4px 10px',
    borderRadius: 6,
    fontSize: 12,
    fontWeight: 500,
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
  };

  return (
    <div style={{ padding: '0 0 24px', width: '100%' }}>
      {/* Clean Open-Canvas Sticky Header — No Blue Banner */}
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 40,
          background: '#f4f7fc',
          padding: '16px 14px 14px',
          marginBottom: 14,
          borderBottom: '1px solid #e2e8f0',
        }}
      >
        {/* Top utility & actions row */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              onClick={() => navigate(`/dashboard/courses/${session.course_id}/sessions`)}
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                color: '#334155',
                padding: '6px 11px',
                borderRadius: 8,
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <ArrowLeft size={14} />
              <span>Back to Sessions</span>
            </button>

            <span
              style={{
                background: '#eef2ff',
                color: '#000066',
                border: '1px solid #c7d2fe',
                padding: '4px 9px',
                borderRadius: 6,
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              {session.course?.code}
            </span>

            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: 999,
                background: statusBadge.bg,
                color: statusBadge.color,
                border: `1px solid ${statusBadge.border}`,
              }}
            >
              {statusBadge.dot && (
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: statusBadge.dot,
                    display: 'inline-block',
                  }}
                />
              )}
              <span>{statusBadge.label}</span>
            </span>

            {!canExecute && (
              <span
                style={{
                  background: '#f8fafc',
                  color: '#475569',
                  border: '1px solid #cbd5e1',
                  padding: '4px 9px',
                  borderRadius: 6,
                  fontSize: 11.5,
                  fontWeight: 600,
                }}
              >
                Read-Only Access
              </span>
            )}
          </div>

          {session.status === 'active' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  color: '#334155',
                  padding: '6px 11px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: sseStatus === 'connected' ? '#16a34a' : '#d97706',
                    display: 'inline-block',
                  }}
                />
                <span>{sseStatus === 'connected' ? 'Live updates' : 'Connecting...'}</span>
              </span>

              {canExecute && !isOnline && dynamicCred && (
                <button
                  onClick={() => setProjectorMode(true)}
                  style={{
                    background: '#000066',
                    color: '#ffffff',
                    border: 'none',
                    padding: '7px 12px',
                    borderRadius: 8,
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Tv size={14} />
                  <span>Projector Slide</span>
                </button>
              )}

              {canExecute && (
                <button
                  onClick={handleCloseSession}
                  style={{
                    background: '#fef2f2',
                    color: '#b91c1c',
                    border: '1px solid #fecaca',
                    padding: '7px 12px',
                    borderRadius: 8,
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <Lock size={13} />
                  <span>Close Session</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Title & structured metadata chips */}
        <h1 style={{ margin: '10px 0 8px', fontSize: 21, fontWeight: 700, color: '#000066', letterSpacing: '-0.01em' }}>
          {session.course?.code} — {session.title}
        </h1>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={metaChipStyle}>
            <Users size={13} color="#000066" />
            <span>{session.course?.class_group}</span>
          </span>
          <span style={metaChipStyle}>
            {isOnline ? <Video size={13} color="#000066" /> : <MapPin size={13} color="#000066" />}
            <span>
              {isOnline
                ? `Online (${session.meeting_platform || 'Link'})`
                : `${session.venue?.name || 'Campus Venue'} (R = ${session.venue?.radius_r || 20}m)`}
            </span>
          </span>
          <span style={metaChipStyle}>
            <QrCode size={13} color="#000066" />
            <span>{isOnline ? '60s Signed Link' : '30s Rotating QR'}</span>
          </span>
          <span style={metaChipStyle}>
            <Clock size={13} color="#64748b" />
            <span>
              {new Date(session.scheduled_start).toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}
            </span>
          </span>
        </div>
      </div>

      <div style={{ padding: '0 14px' }}>
      {/* Session KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 18 }}>
        {[
          { label: 'Total Check-Ins', value: integrity.totalCheckIns, sub: 'Enrolled attempts', accent: '#000066' },
          { label: 'Confirmed Initial', value: integrity.confirmedInitial, sub: 'Pulse-eligible', accent: '#1d4ed8' },
          { label: 'Confirmed Final', value: integrity.confirmedFinal, sub: 'Final-eval eligible', accent: '#2563eb' },
          { label: 'Pulse Responses', value: pulse.count, sub: pulse.suppressed ? `Suppressed (<${privacyThreshold})` : 'Live aggregate', accent: '#0284c7' },
          { label: 'Final Evaluations', value: finalEval.count, sub: finalEval.suppressed ? `Suppressed (<${privacyThreshold})` : 'Post-lecture', accent: '#16a34a' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              padding: '14px 16px',
              borderTop: `3px solid ${kpi.accent}`,
              boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{kpi.label}</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#000066', margin: '4px 0' }}>{kpi.value}</div>
            <div style={{ fontSize: 11, color: '#64748b' }}>{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Instructional Threshold Alerts Banner */}
      {alerts.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18 }}>
          {alerts.map((al) => (
            <div
              key={al.id}
              style={{
                background: al.severity === 'high' ? '#fef2f2' : '#fffbeb',
                border: `1px solid ${al.severity === 'high' ? '#fca5a5' : '#fcd34d'}`,
                color: al.severity === 'high' ? '#991b1b' : '#92400e',
                borderRadius: 10,
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
              }}
            >
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{al.title}</div>
                <div style={{ fontSize: 13 }}>{al.message}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div
        style={{
          display: 'inline-flex',
          gap: 4,
          marginBottom: 18,
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 10,
          padding: 4,
          width: 'fit-content',
          flexWrap: 'wrap',
        }}
      >
        {[
          ...(canExecute ? [{ id: 'qr', label: isOnline ? 'Online Link & Rounds' : 'QR Code & Rounds', icon: QrCode }] : []),
          { id: 'roster', label: `Attendance Roster (${rosterData.attendance.length})`, icon: Users },
          { id: 'dashboard', label: 'Feedback & Presence', icon: Activity },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              padding: '8px 14px',
              borderRadius: 7,
              border: 'none',
              background: tab === id ? '#000066' : 'transparent',
              color: tab === id ? '#ffffff' : '#475569',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Icon size={15} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* ──────────────── TAB 1: DYNAMIC QR / ONLINE LINK & ROUNDS ──────────────── */}
      {tab === 'qr' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 20 }}>
          {/* Left: Dynamic QR / Link Card */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 8, flexWrap: 'wrap' }}>
              <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
                {isOnline ? <Video size={18} color="#1d4ed8" /> : <QrCode size={18} color="#000066" />}
                <span>
                  {tokenPurpose === 'round' ? 'Active Feedback Round Credential' : 'Attendance Check-In Credential'}
                </span>
              </div>
              {session.status === 'active' && (
                <button
                  onClick={() => refreshDynamicToken()}
                  style={{
                    background: '#f1f5f9',
                    border: '1px solid #cbd5e1',
                    color: '#334155',
                    padding: '5px 10px',
                    borderRadius: 7,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <RefreshCw size={13} />
                  <span>Rotate Now</span>
                </button>
              )}
            </div>

            {/* Mode switcher between Check-in and Open Round */}
            <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
              <button
                onClick={() => {
                  setTokenPurpose('checkin');
                  setSelectedRoundId('');
                }}
                style={{
                  flex: 1,
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: tokenPurpose === 'checkin' ? '1px solid #000066' : '1px solid #cbd5e1',
                  background: tokenPurpose === 'checkin' ? '#eef2ff' : '#fff',
                  color: tokenPurpose === 'checkin' ? '#000066' : '#475569',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                1. Attendance Check-In
              </button>
              <button
                disabled={!openRound}
                onClick={() => {
                  if (openRound) {
                    setTokenPurpose('round');
                    setSelectedRoundId(openRound.round_id);
                  }
                }}
                style={{
                  flex: 1,
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: tokenPurpose === 'round' ? '1px solid #1d4ed8' : '1px solid #cbd5e1',
                  background: tokenPurpose === 'round' ? '#eff6ff' : '#fff',
                  color: !openRound ? '#94a3b8' : tokenPurpose === 'round' ? '#1d4ed8' : '#475569',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: openRound ? 'pointer' : 'not-allowed',
                }}
              >
                2. Round QR ({openRound ? openRound.round_type.toUpperCase() : 'None Open'})
              </button>
            </div>

            {session.status !== 'active' ? (
              <div style={{ padding: 36, textAlign: 'center', background: '#f8fafc', borderRadius: 12, color: '#64748b' }}>
                Session is {session.status}. Activate the session to issue rotating QR codes or online links.
              </div>
            ) : dynamicCred ? (
              <div style={{ textAlign: 'center' }}>
                <div style={{ display: 'inline-block', padding: 14, background: '#fff', border: '2px solid #e2e8f0', borderRadius: 16, marginBottom: 14 }}>
                  <img src={dynamicCred.qrDataUrl} alt="Dynamic Session QR" style={{ width: 230, height: 230, display: 'block' }} />
                </div>

                {/* Live Countdown Bar */}
                <div style={{ maxWidth: 320, margin: '0 auto 14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, color: secondsLeft <= 6 ? '#dc2626' : '#334155', marginBottom: 4 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={13} /> HMAC-SHA256 auto-rotates in
                    </span>
                    <span>{secondsLeft}s / {intervalSec}s</span>
                  </div>
                  <div style={{ height: 7, background: '#e2e8f0', borderRadius: 999, overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${pctLeft}%`,
                        height: '100%',
                        background: secondsLeft <= 6 ? '#dc2626' : '#000066',
                        transition: 'width 0.8s linear',
                      }}
                    />
                  </div>
                </div>

                {/* Signed Link Copy + Open in Tab + Fullscreen Projector */}
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => setProjectorMode(true)}
                    style={{
                      background: '#000066',
                      color: '#fff',
                      border: 'none',
                      padding: '9px 14px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Tv size={14} />
                    <span>Open Fullscreen Projector Slide</span>
                  </button>

                  <button
                    onClick={handleCopyLink}
                    style={{
                      background: '#f1f5f9',
                      color: '#0f172a',
                      border: '1px solid #cbd5e1',
                      padding: '9px 14px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    {copied ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
                    <span>{copied ? 'Link Copied' : isOnline ? 'Copy 60s Online Link' : 'Copy Link'}</span>
                  </button>

                  <a
                    href={dynamicCred.signedUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      background: '#eff6ff',
                      color: '#1d4ed8',
                      border: '1px solid #bfdbfe',
                      padding: '9px 12px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 600,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <ExternalLink size={14} />
                    <span>Test Student Link</span>
                  </a>
                </div>
              </div>
            ) : (
              <div style={{ padding: 30, textAlign: 'center', color: '#64748b' }}>Generating signed token...</div>
            )}
          </div>

          {/* Right: Feedback Rounds Control */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 22 }}>
            <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Radio size={18} color="#000066" />
              <span>Feedback Rounds Control</span>
            </div>
            <p style={{ fontSize: 12, color: '#64748b', marginTop: 0, marginBottom: 16 }}>
              Confirmed students may claim at most one single-use anonymous credential per round. Final evaluation requires end-of-lecture roster confirmation.
            </p>

            {session.status === 'active' && (
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                  In-Lecture Pulse Prompt
                </label>
                <input
                  value={pulsePrompt}
                  onChange={(e) => setPulsePrompt(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '9px 11px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, marginBottom: 10 }}
                />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    disabled={busyAction === 'open-pulse'}
                    onClick={() => handleOpenRound('pulse')}
                    style={{
                      background: '#1d4ed8',
                      color: '#fff',
                      border: 'none',
                      padding: '9px 14px',
                      borderRadius: 9,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Start In-Lecture Pulse Round
                  </button>
                  <button
                    disabled={busyAction === 'open-final'}
                    onClick={() => handleOpenRound('final')}
                    style={{
                      background: '#000066',
                      color: '#fff',
                      border: 'none',
                      padding: '9px 14px',
                      borderRadius: 9,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Open Final Evaluation Round
                  </button>
                </div>
              </div>
            )}

            <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 8 }}>
              Session Rounds History ({(session.rounds || []).length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(session.rounds || []).length === 0 ? (
                <div style={{ fontSize: 13, color: '#94a3b8' }}>No feedback rounds opened yet.</div>
              ) : (
                session.rounds.map((r) => (
                  <div
                    key={r.round_id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: r.status === 'open' ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                      background: r.status === 'open' ? '#eff6ff' : '#fff',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: r.round_type === 'final' ? '#000066' : '#1d4ed8' }}>
                          {r.round_type}
                        </span>
                        <span style={{ fontSize: 11, padding: '2px 7px', borderRadius: 999, background: r.status === 'open' ? '#dcfce7' : '#f1f5f9', color: r.status === 'open' ? '#15803d' : '#64748b', fontWeight: 600 }}>
                          {r.status}
                        </span>
                        <span style={{ fontSize: 11, color: '#64748b' }}>
                          • Issued: {integrity.roundIssuanceCounts?.[r.round_id] ?? 0}
                        </span>
                      </div>
                      <div style={{ fontSize: 13, color: '#1e293b' }}>{r.prompt}</div>
                    </div>
                    {r.status === 'open' && (
                      <button
                        onClick={() => handleCloseRound(r.round_id)}
                        style={{
                          background: '#fff',
                          border: '1px solid #cbd5e1',
                          color: '#334155',
                          padding: '6px 10px',
                          borderRadius: 7,
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Close Round
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ──────────────── TAB 2: PROXIMITY-PRIORITISED NAMED ROSTER ──────────────── */}
      {tab === 'roster' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, color: '#0f172a' }}>
                  Attendance Register
                </h3>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  {isOnline
                    ? 'Verify students against your online meeting participant list.'
                    : `Ordered by proximity to classroom (${rosterData.venue?.radius_r || 20}m radius) for quick attendance verification.`}
                </div>
              </div>
              {canExecute && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  disabled={busyAction === 'bulk-initial'}
                  onClick={() => handleBulkConfirm('initial')}
                  style={{
                    background: '#16a34a',
                    color: '#fff',
                    border: 'none',
                    padding: '8px 13px',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Confirm All {isOnline ? 'Online' : 'High-Priority'} (Initial)
                </button>
                <button
                  disabled={busyAction === 'bulk-final'}
                  onClick={() => handleBulkConfirm('final')}
                  style={{
                    background: '#2563eb',
                    color: '#fff',
                    border: 'none',
                    padding: '8px 13px',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Reconcile Confirmed Roster (Final)
                </button>
              </div>
              )}
            </div>

            {rosterData.attendance.length === 0 ? (
              <div style={{ padding: 30, textAlign: 'center', color: '#64748b' }}>
                No student check-ins recorded yet. Display the dynamic QR or signed online link.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                      <th style={{ padding: '11px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Student</th>
                      <th style={{ padding: '11px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Proximity Evidence</th>
                      <th style={{ padding: '11px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Initial Check</th>
                      <th style={{ padding: '11px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Final Check</th>
                      {canExecute && (
                        <th style={{ padding: '11px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {rosterData.attendance.map((rec) => {
                      const pb = PROX_BADGE[rec.proximity_class] || PROX_BADGE.uncertain;
                      const minD = rec.distance_d != null && rec.accuracy_u != null ? Math.max(0, rec.distance_d - rec.accuracy_u).toFixed(1) : null;
                      const maxD = rec.distance_d != null && rec.accuracy_u != null ? (rec.distance_d + rec.accuracy_u).toFixed(1) : null;
                      return (
                        <tr key={rec.attendance_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '12px' }}>
                            <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>{rec.student_name}</div>
                            <div style={{ fontSize: 11, color: '#64748b' }}>{rec.index_or_staff_id} • {rec.check_in_method}</div>
                          </td>
                          <td style={{ padding: '12px' }}>
                            <span style={{ background: pb.bg, color: pb.color, padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                              {pb.label}
                            </span>
                            {minD !== null && (
                              <div style={{ fontSize: 11, color: '#475569', marginTop: 4 }}>
                                d={rec.distance_d}m, u=±{rec.accuracy_u}m → [{minD}m, {maxD}m]
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '12px', fontSize: 12, fontWeight: 700, color: rec.initial_status === 'confirmed' ? '#15803d' : rec.initial_status === 'rejected' ? '#dc2626' : '#b45309', textTransform: 'capitalize' }}>
                            {rec.initial_status}
                          </td>
                          <td style={{ padding: '12px', fontSize: 12, fontWeight: 700, color: rec.final_status === 'confirmed' ? '#2563eb' : '#64748b', textTransform: 'capitalize' }}>
                            {rec.final_status}
                          </td>
                          {canExecute && (
                          <td style={{ padding: '12px' }}>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {rec.initial_status !== 'confirmed' && (
                                <button
                                  onClick={() => handleConfirm(rec.attendance_id, 'initial', 'confirmed')}
                                  style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', padding: '5px 9px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                  <UserCheck size={12} /> Confirm Initial
                                </button>
                              )}
                              {rec.initial_status === 'confirmed' && rec.final_status !== 'confirmed' && (
                                <button
                                  onClick={() => handleConfirm(rec.attendance_id, 'final', 'confirmed')}
                                  style={{ background: '#dbeafe', color: '#1d4ed8', border: '1px solid #93c5fd', padding: '5px 9px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                  <CheckCircle2 size={12} /> Confirm Final
                                </button>
                              )}
                              {rec.initial_status !== 'rejected' && (
                                <button
                                  onClick={() => handleConfirm(rec.attendance_id, 'initial', 'rejected')}
                                  style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fca5a5', padding: '5px 9px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                  <UserX size={12} /> Reject
                                </button>
                              )}
                            </div>
                          </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Enrolled Students Not Yet Checked In (Manual confirmation available to Lecturer only) */}
          {rosterData.notCheckedIn?.length > 0 && (
            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 20 }}>
              <h4 style={{ margin: '0 0 6px', fontSize: 14, color: '#0f172a' }}>
                {canExecute ? 'Supervised Manual Exception (Enrolled Students Not Yet Checked In)' : 'Enrolled Students Not Yet Checked In'}
              </h4>
              <p style={{ margin: '0 0 12px', fontSize: 12, color: '#64748b' }}>
                {canExecute
                  ? 'For physically present students whose smartphone lacks GPS or internet, confirm manually after visual identity check.'
                  : 'Read-only list of enrolled students without a recorded check-in for this session.'}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {rosterData.notCheckedIn.map((stu) => (
                  <div
                    key={stu.user_id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      background: '#f8fafc',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{stu.full_name}</div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>{stu.index_or_staff_id}</div>
                    </div>
                    {canExecute && (
                      <button
                        onClick={() => handleManualException(stu.user_id)}
                        style={{
                          background: '#000066',
                          color: '#fff',
                          border: 'none',
                          padding: '5px 10px',
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Confirm Manually
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ──────────────── TAB 3: LIVE SSE DASHBOARD, NLP & PRESENCE ──────────────── */}
      {tab === 'dashboard' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 18 }}>
          {/* Live Pulse Distribution */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 15, color: '#0f172a' }}>In-Lecture Pulse Aggregates</h3>
              <span style={{ fontSize: 11, color: '#64748b' }}>Median delivery: {telemetry.medianLatencyMs} ms</span>
            </div>

            {pulse.count === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
                No pulse responses received yet.
              </div>
            ) : pulse.suppressed ? (
              <div style={{ padding: 18, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, color: '#92400e', fontSize: 13 }}>
                <strong>Waiting for minimum responses:</strong> {pulse.count} of {privacyThreshold} responses received. Results appear once at least {privacyThreshold} responses arrive to protect student anonymity.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {PULSE_META.map((pm) => {
                  const cnt = pulse.counts?.[pm.key] || 0;
                  const pct = pulse.count ? Math.round((cnt / pulse.count) * 100) : 0;
                  return (
                    <div key={pm.key}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                        <span style={{ fontWeight: 600, color: '#1e293b' }}>{pm.label}</span>
                        <span style={{ fontWeight: 700, color: pm.color }}>{cnt} ({pct}%)</span>
                      </div>
                      <div style={{ height: 10, background: '#f1f5f9', borderRadius: 999, overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: pm.color, borderRadius: 999 }} />
                      </div>
                    </div>
                  );
                })}
                {pulse.summary?.summaryText && (
                  <div style={{ marginTop: 8, padding: 12, background: '#f8fafc', borderRadius: 8, fontSize: 12, color: '#334155' }}>
                    {pulse.summary.summaryText}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Lecturer Presence Corroboration */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 15, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                <ShieldCheck size={17} color="#000066" /> Lecturer Attendance Verification
              </h3>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: 999,
                  textTransform: 'uppercase',
                  background:
                    presenceCorroboration.status === 'corroborated'
                      ? '#dcfce7'
                      : presenceCorroboration.status === 'discrepant'
                      ? '#fee2e2'
                      : '#fef3c7',
                  color:
                    presenceCorroboration.status === 'corroborated'
                      ? '#15803d'
                      : presenceCorroboration.status === 'discrepant'
                      ? '#b91c1c'
                      : '#b45309',
                }}
              >
                {presenceCorroboration.status}
              </span>
            </div>

            <p style={{ fontSize: 13, color: '#334155', marginTop: 0, lineHeight: 1.5 }}>
              {presenceCorroboration.explanation}
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 12 }}>
              <div style={{ background: '#f8fafc', padding: 10, borderRadius: 8, textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: '#64748b' }}>Lecturer Check-In</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: presenceCorroboration.lecturerCheckedIn ? '#15803d' : '#dc2626' }}>
                  {presenceCorroboration.lecturerCheckedIn ? 'Recorded' : 'Missing'}
                </div>
              </div>
              <div style={{ background: '#f8fafc', padding: 10, borderRadius: 8, textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: '#64748b' }}>Confirmed Present</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>{presenceCorroboration.presentVotes}</div>
              </div>
              <div style={{ background: '#f8fafc', padding: 10, borderRadius: 8, textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: '#64748b' }}>Reported Absent</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: presenceCorroboration.absentVotes > 0 ? '#dc2626' : '#0f172a' }}>
                  {presenceCorroboration.absentVotes}
                </div>
              </div>
            </div>
          </div>

          {/* Final Evaluation Ratings, VADER Sentiment & Redacted Comments */}
          <div style={{ gridColumn: '1 / -1', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 20 }}>
            <h3 style={{ margin: '0 0 14px', fontSize: 15, color: '#0f172a' }}>
              End-of-Lecture Evaluations &amp; Feedback Summary
            </h3>

            {finalEval.count === 0 ? (
              <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
                No final evaluations submitted yet. Confirm final attendance and open the Final Evaluation round at the end of class.
              </div>
            ) : finalEval.suppressed ? (
              <div style={{ padding: 18, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, color: '#92400e', fontSize: 13 }}>
                <strong>Waiting for minimum responses:</strong> {finalEval.count} of {privacyThreshold} responses received.
              </div>
            ) : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 16 }}>
                  {[
                    ['Clarity', finalEval.averages.clarity],
                    ['Engagement', finalEval.averages.engagement],
                    ['Pace', finalEval.averages.pace],
                    ['Overall Quality', finalEval.averages.overall_quality],
                  ].map(([lbl, val]) => (
                    <div key={lbl} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, textAlign: 'center' }}>
                      <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{lbl}</div>
                      <div style={{ fontSize: 24, fontWeight: 800, color: '#000066', marginTop: 4 }}>{val} / 5</div>
                    </div>
                  ))}
                </div>

                {finalEval.summary && (
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, marginBottom: 16, fontSize: 13, color: '#1e293b' }}>
                    <strong>Key Themes:</strong> {finalEval.summary.summaryText}
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {finalEval.responses.map((ev) => (
                    <div key={ev.eval_id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, background: '#fff' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
                        <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#475569' }}>
                          <span>Clarity: <strong>{ev.clarity}/5</strong></span>
                          <span>Engagement: <strong>{ev.engagement}/5</strong></span>
                          <span>Pace: <strong>{ev.pace}/5</strong></span>
                          <span>Overall: <strong>{ev.overall_quality}/5</strong></span>
                        </div>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: 6,
                            textTransform: 'capitalize',
                            background: ev.sentiment === 'positive' ? '#dcfce7' : ev.sentiment === 'negative' ? '#fee2e2' : '#f1f5f9',
                            color: ev.sentiment === 'positive' ? '#15803d' : ev.sentiment === 'negative' ? '#b91c1c' : '#475569',
                          }}
                        >
                          Sentiment: {ev.sentiment}
                        </span>
                      </div>
                      <p style={{ margin: '4px 0 8px', fontSize: 13, color: '#1e293b' }}>
                        {ev.comment || <em style={{ color: '#94a3b8' }}>No written comment</em>}
                      </p>
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, fontSize: 11, color: '#64748b' }}>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {(ev.themes || []).map((t) => (
                            <span key={t} style={{ background: '#f1f5f9', color: '#334155', padding: '2px 7px', borderRadius: 4 }}>
                              {t}
                            </span>
                          ))}
                        </div>
                        <span>5-min bucket: {new Date(ev.time_bucket).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ──────────────── FULLSCREEN PROJECTOR SLIDE (Campus BG + Lucide Icons, Zero Emojis) ──────────────── */}
      {projectorMode && dynamicCred && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 2000,
            backgroundImage: `linear-gradient(135deg, rgba(0, 0, 102, 0.88), rgba(15, 23, 42, 0.90)), url("${CAMPUS_BG}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 32,
            color: '#fff',
          }}
        >
          <button
            onClick={() => setProjectorMode(false)}
            style={{
              position: 'absolute',
              top: 24,
              right: 24,
              background: 'rgba(255,255,255,0.16)',
              color: '#fff',
              border: '1px solid rgba(255,255,255,0.35)',
              padding: '10px 16px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <X size={16} />
            <span>Exit Projector</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
            <img src={logoImg} alt="HTU" style={{ width: 54, height: 54, borderRadius: 12, background: '#fff', padding: 4 }} />
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.85 }}>
                Ho Technical University • {session.course?.department}
              </div>
              <div style={{ fontSize: 28, fontWeight: 800 }}>
                {session.course?.code} — {session.title}
              </div>
            </div>
          </div>

          <div style={{ background: '#fff', padding: 24, borderRadius: 24, boxShadow: '0 24px 60px rgba(0,0,0,0.45)', textAlign: 'center', color: '#0f172a' }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#000066', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
              {tokenPurpose === 'round'
                ? `Scan for ${openRound?.round_type === 'final' ? 'Final Evaluation' : 'In-Lecture Pulse'} Credential`
                : 'Scan with HTU Student App to Check In'}
            </div>
            <img src={dynamicCred.qrDataUrl} alt="Projector QR" style={{ width: 340, height: 340, display: 'block', margin: '0 auto' }} />
            <div style={{ marginTop: 12, fontSize: 15, fontWeight: 700, color: secondsLeft <= 6 ? '#dc2626' : '#0f172a', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Clock size={16} />
              <span>Code refreshes automatically in {secondsLeft}s</span>
            </div>
          </div>

          <div style={{ marginTop: 22, display: 'flex', gap: 24, fontSize: 14, opacity: 0.92, flexWrap: 'wrap', justifyContent: 'center' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={16} /> Attendance-Verified Eligibility
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Lock size={16} /> 100% Anonymous Feedback
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Users size={16} /> {session.course?.class_group}
            </span>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};

export default LiveSessionConsole;
