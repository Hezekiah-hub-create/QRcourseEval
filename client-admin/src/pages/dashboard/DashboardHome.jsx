import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  QrCode,
  BookOpen,
  MapPin,
  Radio,
  ShieldCheck,
  TrendingUp,
  Video,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  Activity,
  BarChart3,
  Users,
  FileText,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { DashboardHeader } from '../../components/dashboard/DashboardComponents';
import platformService from '../../services/platformService';
import { useAuth } from '../../context/AuthContext';

const cardStyle = {
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: 10,
  padding: 18,
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
};

const primaryBtn = {
  background: '#000066',
  color: '#ffffff',
  border: 'none',
  padding: '8px 13px',
  borderRadius: 8,
  fontSize: 12.5,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
};

const subtleBtn = {
  background: '#f8fafc',
  color: '#0f172a',
  border: '1px solid #cbd5e1',
  padding: '7px 12px',
  borderRadius: 8,
  fontSize: 12.5,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
};

const KpiTile = ({ label, value, sub, icon: Icon, accent = '#000066', onClick }) => (
  <div
    onClick={onClick}
    style={{
      ...cardStyle,
      padding: '15px 18px',
      cursor: onClick ? 'pointer' : 'default',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 12,
    }}
  >
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>{label}</div>
      <div style={{ fontSize: 25, fontWeight: 700, color: '#0f172a', marginTop: 3, lineHeight: 1.15 }}>
        {value}
      </div>
      {sub && <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>{sub}</div>}
    </div>
    <div
      style={{
        width: 36,
        height: 36,
        borderRadius: 9,
        background: `${accent}12`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <Icon size={18} color={accent} />
    </div>
  </div>
);

const ModePill = ({ session }) => {
  const isOnline = session.delivery_mode === 'online';
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 600,
        padding: '2px 8px',
        borderRadius: 6,
        background: isOnline ? '#eef2ff' : '#f1f5f9',
        color: isOnline ? '#000066' : '#334155',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
      }}
    >
      {isOnline ? <Video size={11} /> : <MapPin size={11} />}
      {isOnline ? session.meeting_platform || 'Online' : session.venue?.code || 'Campus'}
    </span>
  );
};

const StatusPill = ({ status }) => {
  const map = {
    active: { bg: '#dcfce7', color: '#15803d', label: 'Live' },
    scheduled: { bg: '#fef3c7', color: '#b45309', label: 'Scheduled' },
    closed: { bg: '#f1f5f9', color: '#475569', label: 'Closed' },
    corroborated: { bg: '#dcfce7', color: '#15803d', label: 'Corroborated' },
    discrepant: { bg: '#fee2e2', color: '#b91c1c', label: 'Discrepancy' },
    insufficient_evidence: { bg: '#fef3c7', color: '#b45309', label: 'Needs Review' },
  };
  const cfg = map[status] || { bg: '#f1f5f9', color: '#475569', label: status || 'Unknown' };
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 600,
        padding: '3px 8px',
        borderRadius: 6,
        background: cfg.bg,
        color: cfg.color,
        whiteSpace: 'nowrap',
      }}
    >
      {cfg.label}
    </span>
  );
};

const computeAverageRatings = (trendSessions = []) => {
  const valid = trendSessions.filter((s) => s.averages && s.finalCount > 0);
  if (valid.length === 0) return null;
  const avg = (key) =>
    Number((valid.reduce((acc, s) => acc + Number(s.averages[key] || 0), 0) / valid.length).toFixed(2));
  return {
    count: valid.length,
    clarity: avg('clarity'),
    engagement: avg('engagement'),
    pace: avg('pace'),
    overall: avg('overall_quality'),
  };
};

/* ============================================================================
 * 1. LECTURER DASHBOARD — Teaching Hub, Assigned Courses & Formative Feedback
 * ==========================================================================*/
const LecturerDashboardView = ({ user, courses, sessions, trends, loading, navigate }) => {
  const activeSessions = sessions.filter((s) => s.status === 'active');
  const totalConfirmed = sessions.reduce((acc, s) => acc + (s.stats?.confirmedInitial || 0), 0);
  const avgRatings = useMemo(() => computeAverageRatings(trends?.sessions), [trends]);

  return (
    <div style={{ padding: '0 0 28px' }}>
      <DashboardHeader
        title={`Welcome back, ${user?.full_name || user?.name || 'Lecturer'}`}
        subtitle="Manage your lectures, launch live QR check-in, and review student feedback."
        actions={
          <button style={primaryBtn} onClick={() => navigate('/dashboard/courses')}>
            <QrCode size={15} />
            <span>Launch Lecture Session</span>
          </button>
        }
      />

      <div style={{ padding: '0 14px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* KPI Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
          <KpiTile
            label="My Courses"
            value={loading ? '—' : courses.length}
            sub="Assigned this semester"
            icon={BookOpen}
            accent="#000066"
            onClick={() => navigate('/dashboard/courses')}
          />
          <KpiTile
            label="Live Lectures"
            value={loading ? '—' : activeSessions.length}
            sub="Open for student check-in"
            icon={Radio}
            accent="#16a34a"
          />
          <KpiTile
            label="Verified Attendance"
            value={loading ? '—' : totalConfirmed}
            sub="Confirmed check-ins"
            icon={Users}
            accent="#1d4ed8"
          />
          <KpiTile
            label="Avg. Overall Rating"
            value={loading ? '—' : avgRatings ? `${avgRatings.overall} / 5` : 'No ratings'}
            sub={avgRatings ? `Across ${avgRatings.count} evaluated session(s)` : 'Awaiting evaluations'}
            icon={TrendingUp}
            accent="#0284c7"
            onClick={() => navigate('/dashboard/trends')}
          />
        </div>

        {/* My Courses Quick Strip */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>My Teaching Courses</h3>
            <button style={subtleBtn} onClick={() => navigate('/dashboard/courses')}>
              <span>All Courses</span>
              <ArrowRight size={13} />
            </button>
          </div>
          {courses.length === 0 ? (
            <div style={{ fontSize: 13, color: '#64748b' }}>No courses assigned yet.</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 12 }}>
              {courses.map((c) => (
                <div
                  key={c.course_id}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: 9,
                    padding: 14,
                    background: '#f8fafc',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#000066' }}>{c.code}</span>
                      <span style={{ fontSize: 11, fontWeight: 600, color: '#475569', background: '#ffffff', border: '1px solid #e2e8f0', padding: '2px 7px', borderRadius: 5 }}>
                        {c.stream}
                      </span>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>{c.title}</div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{c.class_group}</div>
                  </div>
                  <button
                    style={{ ...primaryBtn, width: '100%', justifyContent: 'center' }}
                    onClick={() => navigate(`/dashboard/courses/${c.course_id}/sessions`)}
                  >
                    <QrCode size={14} />
                    <span>Sessions &amp; QR</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2-Column Split: Active Lectures + Feedback Snapshot */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
          {/* Active & Recent Lectures */}
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 7 }}>
                <Radio size={16} color="#16a34a" />
                <span>Live &amp; Recent Sessions</span>
              </h3>
            </div>
            {sessions.length === 0 ? (
              <div style={{ fontSize: 13, color: '#64748b', padding: '12px 0' }}>
                No lecture sessions yet. Select a course above to start one.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {sessions.slice(0, 5).map((s) => (
                  <div
                    key={s.session_id}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: 9,
                      padding: '12px 14px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 3 }}>
                        <span style={{ fontWeight: 700, fontSize: 12.5, color: '#000066' }}>{s.course?.code}</span>
                        <ModePill session={s} />
                        <StatusPill status={s.status} />
                      </div>
                      <div style={{ fontWeight: 600, fontSize: 14, color: '#0f172a' }}>{s.title}</div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                        {s.stats?.confirmedInitial || 0} confirmed · {s.stats?.pulseCount || 0} pulse · {s.stats?.finalCount || 0} final
                      </div>
                    </div>
                    <button
                      style={s.status === 'active' ? primaryBtn : subtleBtn}
                      onClick={() => navigate(`/dashboard/sessions/${s.session_id}/live`)}
                    >
                      <span>{s.status === 'active' ? 'Open Live' : 'View Report'}</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Formative Ratings Snapshot */}
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Feedback Snapshot</h3>
              <button style={subtleBtn} onClick={() => navigate('/dashboard/trends')}>
                <span>Full Trends</span>
                <ArrowRight size={13} />
              </button>
            </div>
            {avgRatings ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {[
                  { label: 'Clarity of Explanation', val: avgRatings.clarity, color: '#000066' },
                  { label: 'Student Engagement', val: avgRatings.engagement, color: '#1d4ed8' },
                  { label: 'Teaching Pace', val: avgRatings.pace, color: '#2563eb' },
                  { label: 'Overall Quality', val: avgRatings.overall, color: '#16a34a' },
                ].map((row) => (
                  <div key={row.label}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                      <span style={{ color: '#334155', fontWeight: 500 }}>{row.label}</span>
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>{row.val} / 5</span>
                    </div>
                    <div style={{ height: 8, background: '#f1f5f9', borderRadius: 999, overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(100, (row.val / 5) * 100)}%`, height: '100%', background: row.color, borderRadius: 999 }} />
                    </div>
                  </div>
                ))}
                {trends?.summary?.summaryText && (
                  <div style={{ marginTop: 6, padding: 12, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 12.5, color: '#334155', lineHeight: 1.5 }}>
                    {trends.summary.summaryText}
                  </div>
                )}
              </div>
            ) : (
              <div style={{ fontSize: 13, color: '#64748b', padding: '16px 0' }}>
                Once students submit end-of-lecture evaluations, your rating breakdown across clarity, engagement, and pace will appear here.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. HEAD OF DEPARTMENT (HOD) — Presence Oversight, Streams & Class Delivery
 * ==========================================================================*/
const HODDashboardView = ({ user, courses, sessions, trends, monitor, hodOverview, loading, navigate }) => {
  const monitorSessions = monitor?.sessions || [];
  const corroboratedCount = monitorSessions.filter((s) => s.corroboration?.status === 'corroborated').length;
  const discrepantCount = monitorSessions.filter((s) => s.corroboration?.status === 'discrepant').length;
  const absenceFlagCount = monitor?.attendanceCompliance?.flaggedStudents?.length || 0;
  const regularCourses = courses.filter((c) => c.stream === 'Regular').length;
  const weekendCourses = courses.filter((c) => c.stream === 'Weekend').length;

  const studentBreakdown = hodOverview?.student_breakdown || [];
  const semesterEntries = Object.entries(hodOverview?.courses_by_semester || {}).sort(([a], [b]) => a.localeCompare(b));
  const deptLecturers = hodOverview?.lecturers || [];

  return (
    <div style={{ padding: '0 0 28px' }}>
      <DashboardHeader
        title={user?.department ? `Department of ${user.department}` : 'Department Overview'}
        subtitle={`Head of Department overview — ${user?.full_name || user?.name || 'HOD'}`}
        actions={
          <button style={primaryBtn} onClick={() => navigate('/dashboard/monitor')}>
            <ShieldCheck size={15} />
            <span>Open Presence Monitor</span>
          </button>
        }
      />

      <div style={{ padding: '0 14px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 14 }}>
          <KpiTile
            label="Department Students"
            value={loading ? '—' : (hodOverview?.total_students ?? 0).toLocaleString()}
            sub={hodOverview ? `${hodOverview.regular_students} Reg · ${hodOverview.weekend_students} Wkd` : 'By level & stream'}
            icon={Users}
            accent="#000066"
          />
          <KpiTile
            label="Department Lecturers"
            value={loading ? '—' : hodOverview?.lecturer_count ?? 0}
            sub="Lecturers teaching dept courses"
            icon={Users}
            accent="#1d4ed8"
          />
          <KpiTile
            label="Courses per Stream"
            value={loading ? '—' : `${regularCourses} Reg · ${weekendCourses} Wkd`}
            sub={`${courses.length} active department courses`}
            icon={BookOpen}
            accent="#0284c7"
            onClick={() => navigate('/dashboard/courses')}
          />
          <KpiTile
            label="Corroborated Classes"
            value={loading ? '—' : corroboratedCount}
            sub={`${discrepantCount} discrepancy flag(s)`}
            icon={CheckCircle2}
            accent={discrepantCount > 0 ? '#dc2626' : '#16a34a'}
            onClick={() => navigate('/dashboard/monitor')}
          />
          <KpiTile
            label="Attendance Watchlist"
            value={loading ? '—' : absenceFlagCount}
            sub={absenceFlagCount > 0 ? '2+ missed lecture weeks' : 'Good standing'}
            icon={AlertTriangle}
            accent={absenceFlagCount > 0 ? '#b45309' : '#16a34a'}
            onClick={() => navigate('/dashboard/monitor')}
          />
        </div>

        {/* Students by Level & Stream + Assigned Lecturers */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(260px, 1fr)', gap: 16 }}>
          <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid #e2e8f0' }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Students by Level &amp; Stream</h3>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                    <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Level</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Regular</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Weekend</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {studentBreakdown.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ padding: 18, textAlign: 'center', color: '#64748b', fontSize: 13 }}>No student records found.</td>
                    </tr>
                  ) : (
                    studentBreakdown.map((row) => (
                      <tr key={row.level} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px 14px', fontWeight: 700, fontSize: 13, color: '#0f172a' }}>Level {row.level}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontSize: 13, color: '#1d4ed8', fontWeight: 600 }}>{row.regular}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontSize: 13, color: '#92400e', fontWeight: 600 }}>{row.weekend}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontSize: 13, color: '#0f172a', fontWeight: 700 }}>{row.total}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div style={cardStyle}>
            <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
              Assigned Lecturers ({deptLecturers.length})
            </h3>
            {deptLecturers.length === 0 ? (
              <div style={{ fontSize: 12.5, color: '#64748b' }}>No lecturers assigned yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {deptLecturers.map((l) => (
                  <div key={l.user_id} style={{ padding: '10px 12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>{l.full_name}</div>
                    {l.email && <div style={{ fontSize: 11.5, color: '#64748b' }}>{l.email}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Courses per Semester (Code + Title) */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
              Department Courses by Semester ({hodOverview?.total_courses ?? courses.length})
            </h3>
            <button style={subtleBtn} onClick={() => navigate('/dashboard/courses')}>
              <span>Manage Courses</span>
              <ArrowRight size={13} />
            </button>
          </div>
          {semesterEntries.length === 0 ? (
            <div style={{ fontSize: 13, color: '#64748b' }}>No courses registered in this department yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {semesterEntries.map(([sem, list]) => (
                <div key={sem}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#000066', textTransform: 'uppercase', marginBottom: 8 }}>
                    {sem} ({list.length} {list.length === 1 ? 'course' : 'courses'})
                  </div>
                  <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                          <th style={{ padding: '8px 12px', textAlign: 'left', fontSize: 11, color: '#64748b', textTransform: 'uppercase' }}>Code</th>
                          <th style={{ padding: '8px 12px', textAlign: 'left', fontSize: 11, color: '#64748b', textTransform: 'uppercase' }}>Course Title</th>
                          <th style={{ padding: '8px 12px', textAlign: 'left', fontSize: 11, color: '#64748b', textTransform: 'uppercase' }}>Level / Stream</th>
                          <th style={{ padding: '8px 12px', textAlign: 'left', fontSize: 11, color: '#64748b', textTransform: 'uppercase' }}>Lecturer</th>
                          <th style={{ padding: '8px 12px', textAlign: 'right', fontSize: 11, color: '#64748b', textTransform: 'uppercase' }}>Enrolled</th>
                        </tr>
                      </thead>
                      <tbody>
                        {list.map((c) => (
                          <tr key={c.course_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '9px 12px', fontWeight: 700, fontSize: 12.5, color: '#000066' }}>{c.code}</td>
                            <td style={{ padding: '9px 12px', fontSize: 13, color: '#0f172a' }}>{c.title}</td>
                            <td style={{ padding: '9px 12px', fontSize: 12, color: '#475569' }}>Level {c.level} · {c.stream}</td>
                            <td style={{ padding: '9px 12px', fontSize: 12.5, color: '#334155' }}>{c.lecturer_name}</td>
                            <td style={{ padding: '9px 12px', textAlign: 'right', fontSize: 12.5, fontWeight: 600, color: '#0f172a' }}>{c.enrolled_count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Presence Watchlist Table */}
        <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '16px 18px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Class Delivery &amp; Presence Status</h3>
            <button style={subtleBtn} onClick={() => navigate('/dashboard/monitor')}>
              <span>View Full Monitor</span>
              <ArrowRight size={13} />
            </button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Course &amp; Session</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Lecturer</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Status</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {monitorSessions.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: 20, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                      No sessions recorded yet.
                    </td>
                  </tr>
                ) : (
                  monitorSessions.slice(0, 6).map((s) => (
                    <tr key={s.session_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '11px 14px' }}>
                        <div style={{ fontWeight: 600, fontSize: 13, color: '#0f172a' }}>{s.course_code} — {s.title}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>{s.stream} · {s.delivery_mode === 'online' ? 'Online' : 'In-Person'}</div>
                      </td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, color: '#334155' }}>
                        {s.lecturer_name}
                        <div style={{ fontSize: 11, color: s.corroboration?.lecturerCheckedIn ? '#15803d' : '#dc2626' }}>
                          {s.corroboration?.lecturerCheckedIn ? 'Checked in' : 'No check-in'}
                        </div>
                      </td>
                      <td style={{ padding: '11px 14px' }}>
                        <StatusPill status={s.corroboration?.status} />
                      </td>
                      <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                        <button style={subtleBtn} onClick={() => navigate(`/dashboard/sessions/${s.session_id}/live`)}>
                          <span>Inspect</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. QUALITY ASSURANCE (QA) — Rating Benchmarks, Charts & Sentiment Overview
 * ==========================================================================*/
const QADashboardView = ({ user, trends, monitor, loading, navigate }) => {
  const trendSessions = trends?.sessions || [];
  const avgRatings = useMemo(() => computeAverageRatings(trendSessions), [trendSessions]);
  const monitorSessions = monitor?.sessions || [];
  const discrepantCount = monitorSessions.filter((s) => s.corroboration?.status === 'discrepant').length;
  const absenceFlagCount = monitor?.attendanceCompliance?.flaggedStudents?.length || 0;

  const chartRows = useMemo(
    () =>
      trendSessions
        .filter((s) => s.averages)
        .slice(0, 8)
        .map((s) => ({
          name: `${s.course_code}`,
          Clarity: s.averages.clarity,
          Engagement: s.averages.engagement,
          Pace: s.averages.pace,
          Overall: s.averages.overall_quality,
        })),
    [trendSessions]
  );

  const sentimentTotals = useMemo(() => {
    const t = { positive: 0, neutral: 0, negative: 0 };
    trendSessions.forEach((s) => {
      t.positive += s.sentimentCounts?.positive || 0;
      t.neutral += s.sentimentCounts?.neutral || 0;
      t.negative += s.sentimentCounts?.negative || 0;
    });
    const total = t.positive + t.neutral + t.negative;
    return { ...t, total };
  }, [trendSessions]);

  return (
    <div style={{ padding: '0 0 28px' }}>
      <DashboardHeader
        title="Quality Assurance Overview"
        subtitle={`Teaching quality benchmarks & student sentiment — ${user?.full_name || user?.name || 'Quality Assurance'}`}
        actions={
          <button style={primaryBtn} onClick={() => navigate('/dashboard/trends')}>
            <BarChart3 size={15} />
            <span>Full Analytics</span>
          </button>
        }
      />

      <div style={{ padding: '0 14px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
          <KpiTile
            label="Evaluated Sessions"
            value={loading ? '—' : avgRatings?.count || 0}
            sub={`Of ${trendSessions.length} total sessions`}
            icon={FileText}
            accent="#000066"
            onClick={() => navigate('/dashboard/trends')}
          />
          <KpiTile
            label="Avg. Clarity"
            value={loading ? '—' : avgRatings ? `${avgRatings.clarity} / 5` : '—'}
            sub="Department benchmark"
            icon={TrendingUp}
            accent="#1d4ed8"
          />
          <KpiTile
            label="Avg. Teaching Pace"
            value={loading ? '—' : avgRatings ? `${avgRatings.pace} / 5` : '—'}
            sub="Lecture pacing balance"
            icon={Activity}
            accent="#0284c7"
          />
          <KpiTile
            label="Presence Discrepancies"
            value={loading ? '—' : discrepantCount}
            sub={absenceFlagCount > 0 ? `${absenceFlagCount} on attendance watchlist` : 'Flagged for QA review'}
            icon={AlertTriangle}
            accent={discrepantCount > 0 ? '#dc2626' : '#16a34a'}
            onClick={() => navigate('/dashboard/monitor')}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(280px, 1fr)', gap: 16 }}>
          {/* Dimension Chart */}
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                Evaluation Ratings Across Courses (1–5 Scale)
              </h3>
              <button style={subtleBtn} onClick={() => navigate('/dashboard/trends')}>
                <span>Details</span>
                <ArrowRight size={13} />
              </button>
            </div>
            {chartRows.length === 0 ? (
              <div style={{ padding: '36px 0', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                No evaluated sessions meet the display threshold yet.
              </div>
            ) : (
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer>
                  <BarChart data={chartRows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 5]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Clarity" fill="#000066" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Engagement" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Pace" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Overall" fill="#16a34a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Sentiment & Summary */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={cardStyle}>
              <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Comment Sentiment Mix</h3>
              {sentimentTotals.total === 0 ? (
                <div style={{ fontSize: 13, color: '#64748b' }}>No written comments analysed yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                  {[
                    { label: 'Positive', count: sentimentTotals.positive, color: '#16a34a' },
                    { label: 'Neutral', count: sentimentTotals.neutral, color: '#64748b' },
                    { label: 'Negative', count: sentimentTotals.negative, color: '#dc2626' },
                  ].map((item) => {
                    const pct = Math.round((item.count / sentimentTotals.total) * 100);
                    return (
                      <div key={item.label}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                          <span style={{ color: '#334155', fontWeight: 500 }}>{item.label}</span>
                          <span style={{ fontWeight: 700, color: item.color }}>{item.count} ({pct}%)</span>
                        </div>
                        <div style={{ height: 8, background: '#f1f5f9', borderRadius: 999, overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: item.color, borderRadius: 999 }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {trends?.summary?.summaryText && (
              <div style={cardStyle}>
                <h3 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Summary</h3>
                <p style={{ margin: 0, fontSize: 13, color: '#475569', lineHeight: 1.55 }}>{trends.summary.summaryText}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. DEAN OF FACULTY / SCHOOL — Faculty-Wide Read-Only Academic Oversight
 * ==========================================================================*/
const DeanFacultyDashboardView = ({ user, courses, monitor, deanOverview, loading, navigate }) => {
  const facultyName = user?.faculty || deanOverview?.faculty || 'Faculty Overview';
  const monitorSessions = monitor?.sessions || [];
  const absenceFlagCount = monitor?.attendanceCompliance?.flaggedStudents?.length || 0;
  const overviewDepts = deanOverview?.departments || [];

  return (
    <div style={{ padding: '0 0 28px' }}>
      <DashboardHeader
        title={facultyName}
        subtitle={`Dean of Faculty read-only academic oversight — ${user?.full_name || user?.name || 'Dean of Faculty'}`}
        actions={
          <button style={primaryBtn} onClick={() => navigate('/dashboard/monitor')}>
            <ShieldCheck size={15} />
            <span>Faculty Presence &amp; Attendance</span>
          </button>
        }
      />

      <div style={{ padding: '0 14px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* HTU Academic Chain Banner */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 10,
            padding: '11px 16px',
            fontSize: 12.5,
            color: '#334155',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <span>
            <strong style={{ color: '#000066' }}>HTU Academic Chain:</strong> Student → Course Lecturer (Classroom Execution) → Head of Department → <strong>Dean of Faculty</strong> → Academic Affairs (SRIS) / Planning &amp; QA
          </span>
          <span style={{ fontSize: 11.5, fontWeight: 700, background: '#f1f5f9', color: '#475569', padding: '3px 9px', borderRadius: 6 }}>
            Read-Only Faculty Scope
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 14 }}>
          <KpiTile
            label="Departments"
            value={loading ? '—' : deanOverview?.department_count ?? overviewDepts.length}
            sub="With assigned HODs"
            icon={BookOpen}
            accent="#000066"
          />
          <KpiTile
            label="Total Students"
            value={loading ? '—' : (deanOverview?.total_students ?? 0).toLocaleString()}
            sub="Across all departments"
            icon={Users}
            accent="#1d4ed8"
          />
          <KpiTile
            label="Lecturers Teaching"
            value={loading ? '—' : deanOverview?.total_lecturers ?? 0}
            sub="Active across faculty courses"
            icon={Users}
            accent="#0284c7"
          />
          <KpiTile
            label="Faculty Courses"
            value={loading ? '—' : deanOverview?.total_courses ?? courses.length}
            sub="Registered this academic year"
            icon={BookOpen}
            accent="#16a34a"
            onClick={() => navigate('/dashboard/courses')}
          />
          <KpiTile
            label="3-Week Absence Flags"
            value={loading ? '—' : absenceFlagCount}
            sub={absenceFlagCount > 0 ? 'Awaiting review' : 'Good standing'}
            icon={AlertTriangle}
            accent={absenceFlagCount > 0 ? '#b45309' : '#16a34a'}
            onClick={() => navigate('/dashboard/monitor')}
          />
        </div>

        {/* Full Faculty Department Breakdown (HOD, Students, Lecturers, Courses per Semester) */}
        <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '16px 18px', borderBottom: '1px solid #e2e8f0' }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
              Departments in {facultyName} ({overviewDepts.length})
            </h3>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '11px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Department</th>
                  <th style={{ padding: '11px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Head of Department (HOD)</th>
                  <th style={{ padding: '11px 14px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Students</th>
                  <th style={{ padding: '11px 14px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Lecturers</th>
                  <th style={{ padding: '11px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Courses by Semester (Code — Title)</th>
                </tr>
              </thead>
              <tbody>
                {overviewDepts.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ padding: 20, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                      Loading faculty departments...
                    </td>
                  </tr>
                ) : (
                  overviewDepts.map((d) => {
                    const semEntries = Object.entries(d.courses_by_semester || {}).sort(([a], [b]) => a.localeCompare(b));
                    return (
                      <tr key={d.department} style={{ borderBottom: '1px solid #f1f5f9', verticalAlign: 'top' }}>
                        <td style={{ padding: '12px 14px', fontWeight: 700, fontSize: 13.5, color: '#0f172a' }}>
                          {d.department}
                        </td>
                        <td style={{ padding: '12px 14px', fontSize: 13 }}>
                          <div style={{ fontWeight: 600, color: d.hod_name === 'Unassigned' ? '#94a3b8' : '#000066' }}>
                            {d.hod_name}
                          </div>
                          {d.hod_email && <div style={{ fontSize: 11, color: '#64748b' }}>{d.hod_email}</div>}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700, fontSize: 13, color: '#0f172a' }}>
                          {d.student_count.toLocaleString()}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700, fontSize: 13, color: '#1d4ed8' }}>
                          {d.lecturer_count}
                        </td>
                        <td style={{ padding: '12px 14px', fontSize: 12.5, color: '#334155' }}>
                          {semEntries.length === 0 ? (
                            <span style={{ color: '#94a3b8' }}>0 courses registered</span>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {semEntries.map(([sem, list]) => (
                                <div key={sem}>
                                  <div style={{ fontWeight: 700, fontSize: 11.5, color: '#000066', marginBottom: 3 }}>
                                    {sem} ({list.length})
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                    {list.map((c) => (
                                      <div key={c.course_id} style={{ fontSize: 12, color: '#334155' }}>
                                        <strong>{c.code}</strong> — {c.title}{' '}
                                        <span style={{ color: '#64748b', fontSize: 11 }}>({c.stream})</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.7fr) minmax(280px, 1fr)', gap: 16 }}>
          {/* Faculty Sessions Oversight Table */}
          <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '16px 18px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Faculty Lecture Delivery &amp; Presence</h3>
              <button style={subtleBtn} onClick={() => navigate('/dashboard/monitor')}>
                <span>Full Monitor</span>
                <ArrowRight size={13} />
              </button>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                    <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Course &amp; Session</th>
                    <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Lecturer</th>
                    <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Presence</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {monitorSessions.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ padding: 20, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                        No sessions recorded in this faculty yet.
                      </td>
                    </tr>
                  ) : (
                    monitorSessions.slice(0, 6).map((s) => (
                      <tr key={s.session_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '11px 14px' }}>
                          <div style={{ fontWeight: 600, fontSize: 13, color: '#0f172a' }}>{s.course_code} — {s.title}</div>
                          <div style={{ fontSize: 11.5, color: '#64748b' }}>{s.stream} · {s.delivery_mode === 'online' ? 'Online' : 'In-Person'}</div>
                        </td>
                        <td style={{ padding: '11px 14px', fontSize: 12.5, color: '#334155' }}>{s.lecturer_name}</td>
                        <td style={{ padding: '11px 14px' }}>
                          <StatusPill status={s.corroboration?.status} />
                        </td>
                        <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                          <button style={subtleBtn} onClick={() => navigate(`/dashboard/sessions/${s.session_id}/live`)}>
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Column: Quick Inspection Links */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={cardStyle}>
              <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Faculty Oversight</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button style={{ ...subtleBtn, justifyContent: 'space-between' }} onClick={() => navigate('/dashboard/trends')}>
                  <span>Faculty Evaluation Trends</span>
                  <ArrowRight size={14} />
                </button>
                <button style={{ ...subtleBtn, justifyContent: 'space-between' }} onClick={() => navigate('/dashboard/courses')}>
                  <span>Faculty Courses &amp; Rosters</span>
                  <ArrowRight size={14} />
                </button>
                <button style={{ ...subtleBtn, justifyContent: 'space-between' }} onClick={() => navigate('/dashboard/venues')}>
                  <span>Campus Lecture Venues</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 5. ICT DIRECTORATE & ACADEMIC AFFAIRS (SRIS) — User Accounts, Venues & Audit
 * ==========================================================================*/
const AdminDashboardView = ({ user, users, courses, sessions, venues, monitor, loading, navigate }) => {
  const activeSessions = sessions.filter((s) => s.status === 'active');
  const onlineCount = sessions.filter((s) => s.delivery_mode === 'online').length;
  const auditLogs = monitor?.recentLogs || [];
  const regularCount = courses.filter((c) => c.stream === 'Regular').length;
  const weekendCount = courses.filter((c) => c.stream === 'Weekend').length;

  return (
    <div style={{ padding: '0 0 28px' }}>
      <DashboardHeader
        title="ICT & SRIS Overview"
        subtitle="System users, lecture venues, active sessions, and audit logs."
        actions={
          <button style={primaryBtn} onClick={() => navigate('/dashboard/users')}>
            <Users size={14} />
            <span>User Accounts</span>
          </button>
        }
      />

      <div style={{ padding: '0 14px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Balanced 4-Column KPI Row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
          <KpiTile
            label="User Accounts"
            value={loading ? '—' : users.length}
            sub={`${users.filter((u) => u.role === 'student').length} students · ${users.filter((u) => u.role !== 'student').length} staff`}
            icon={Users}
            accent="#000066"
            onClick={() => navigate('/dashboard/users')}
          />
          <KpiTile
            label="Courses"
            value={loading ? '—' : courses.length}
            sub={`${regularCount} Regular · ${weekendCount} Weekend`}
            icon={BookOpen}
            accent="#1d4ed8"
            onClick={() => navigate('/dashboard/courses')}
          />
          <KpiTile
            label="Live Sessions"
            value={loading ? '—' : activeSessions.length}
            sub={`${sessions.length} total (${onlineCount} online)`}
            icon={Radio}
            accent="#16a34a"
            onClick={() => navigate('/dashboard/courses')}
          />
          <KpiTile
            label="Lecture Venues"
            value={loading ? '—' : venues.length}
            sub="Calibrated GPS boundaries"
            icon={MapPin}
            accent="#0284c7"
            onClick={() => navigate('/dashboard/venues')}
          />
        </div>

        {/* Clean 2-Column Split: Sessions Table + Recent Audit Log */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.75fr) minmax(280px, 1fr)', gap: 16, alignItems: 'start' }}>
          {/* Sessions Table */}
          <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '15px 18px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>All Lecture Sessions</h3>
              <button style={subtleBtn} onClick={() => navigate('/dashboard/courses')}>
                <span>Courses</span>
                <ArrowRight size={13} />
              </button>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                    <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Session</th>
                    <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Mode</th>
                    <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Attendance</th>
                    <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Status</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Control</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: 20, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                        No sessions scheduled yet.
                      </td>
                    </tr>
                  ) : (
                    sessions.slice(0, 7).map((s) => (
                      <tr key={s.session_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '11px 14px' }}>
                          <div style={{ fontWeight: 600, fontSize: 13, color: '#0f172a' }}>{s.course?.code} — {s.title}</div>
                          <div style={{ fontSize: 11.5, color: '#64748b' }}>{s.course?.class_group}</div>
                        </td>
                        <td style={{ padding: '11px 14px' }}>
                          <ModePill session={s} />
                        </td>
                        <td style={{ padding: '11px 14px', fontSize: 12.5, color: '#334155' }}>
                          <strong>{s.stats?.confirmedInitial || 0}</strong> confirmed
                        </td>
                        <td style={{ padding: '11px 14px' }}>
                          <StatusPill status={s.status} />
                        </td>
                        <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                          <button
                            style={subtleBtn}
                            onClick={() => navigate(`/dashboard/sessions/${s.session_id}/live`)}
                          >
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Column: Recent Audit Activity */}
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>Recent Audit Activity</h3>
              <button style={subtleBtn} onClick={() => navigate('/dashboard/monitor')}>
                <span>All Logs</span>
              </button>
            </div>
            {auditLogs.length === 0 ? (
              <div style={{ fontSize: 12.5, color: '#64748b' }}>No audit events recorded yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {auditLogs.slice(0, 7).map((l) => (
                  <div key={l.log_id} style={{ padding: '9px 11px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 7, fontSize: 12 }}>
                    <div style={{ fontWeight: 600, color: '#000066' }}>{l.action}</div>
                    <div style={{ color: '#64748b', fontSize: 11, marginTop: 2 }}>
                      {l.actor_role} · {new Date(l.created_at).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * ROOT ROLE DISPATCHER
 * ==========================================================================*/
const DashboardHome = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const role = String(user?.role || 'admin').toLowerCase().trim();

  const [sessions, setSessions] = useState([]);
  const [courses, setCourses] = useState([]);
  const [venues, setVenues] = useState([]);
  const [users, setUsers] = useState([]);
  const [trends, setTrends] = useState(null);
  const [monitor, setMonitor] = useState(null);
  const [deanOverview, setDeanOverview] = useState(null);
  const [hodOverview, setHodOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const canTrends = ['lecturer', 'hod', 'dean_faculty', 'quality_assurance', 'admin'].includes(role);
        const canMonitor = ['hod', 'dean_faculty', 'quality_assurance', 'admin'].includes(role);
        const needVenues = ['admin', 'hod', 'dean_faculty'].includes(role);
        const needUsers = role === 'admin';
        const needDeanOverview = role === 'dean_faculty';
        const needHodOverview = role === 'hod';

        const [s, c, v, t, m, uList, dOv, hOv] = await Promise.all([
          platformService.getSessions().catch(() => []),
          platformService.getCourses().catch(() => []),
          needVenues ? platformService.getVenues().catch(() => []) : Promise.resolve([]),
          canTrends ? platformService.getTrends().catch(() => null) : Promise.resolve(null),
          canMonitor ? platformService.getDepartmentalMonitor().catch(() => null) : Promise.resolve(null),
          needUsers ? platformService.getUsers().catch(() => []) : Promise.resolve([]),
          needDeanOverview ? platformService.getDeanOverview().catch(() => null) : Promise.resolve(null),
          needHodOverview ? platformService.getHodOverview().catch(() => null) : Promise.resolve(null),
        ]);

        if (!cancelled) {
          setSessions(s);
          setCourses(c);
          setVenues(v);
          setTrends(t);
          setMonitor(m);
          setUsers(uList);
          setDeanOverview(dOv);
          setHodOverview(hOv);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [role]);

  if (role === 'lecturer') {
    return (
      <LecturerDashboardView
        user={user}
        courses={courses}
        sessions={sessions}
        trends={trends}
        loading={loading}
        navigate={navigate}
      />
    );
  }

  if (role === 'hod') {
    return (
      <HODDashboardView
        user={user}
        courses={courses}
        sessions={sessions}
        trends={trends}
        monitor={monitor}
        hodOverview={hodOverview}
        loading={loading}
        navigate={navigate}
      />
    );
  }

  if (role === 'quality_assurance') {
    return (
      <QADashboardView
        user={user}
        trends={trends}
        monitor={monitor}
        loading={loading}
        navigate={navigate}
      />
    );
  }

  if (role === 'dean_faculty') {
    return (
      <DeanFacultyDashboardView
        user={user}
        courses={courses}
        sessions={sessions}
        trends={trends}
        monitor={monitor}
        deanOverview={deanOverview}
        loading={loading}
        navigate={navigate}
      />
    );
  }

  return (
    <AdminDashboardView
      user={user}
      users={users}
      courses={courses}
      sessions={sessions}
      venues={venues}
      monitor={monitor}
      loading={loading}
      navigate={navigate}
    />
  );
};

export default DashboardHome;
