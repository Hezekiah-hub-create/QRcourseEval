import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, AlertTriangle, Clock, Terminal, ExternalLink } from 'lucide-react';
import { DashboardHeader } from '../../components/dashboard/DashboardComponents';
import LoadingState from '../../components/LoadingState';
import platformService from '../../services/platformService';

const DepartmentalMonitor = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    platformService
      .getDepartmentalMonitor()
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return <LoadingState variant="page" fullHeight label="Loading monitor" />;
  }

  const sessions = data?.sessions || [];
  const logs = data?.recentLogs || [];
  const compliance = data?.attendanceCompliance || { courseBreakdown: [], flaggedStudents: [], policy: { maxAbsenceWeeksThreshold: 3, teachingWeeksPerSemester: 12 } };
  const courseBreakdown = compliance.courseBreakdown || [];
  const flaggedStudents = compliance.flaggedStudents || [];

  return (
    <div style={{ padding: '0 0 24px' }}>
      <DashboardHeader
        title="Presence Monitor"
        subtitle="Review lecturer check-ins, student attendance confirmations, and session discrepancies."
      />
      <div style={{ padding: '0 14px' }}>

      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', color: '#475569', padding: '11px 15px', borderRadius: 10, fontSize: 13, marginBottom: 20 }}>
        <strong>Note:</strong> Presence indicators assist departmental review and are not automatic disciplinary records.
      </div>

      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, overflow: 'hidden', marginBottom: 24 }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Session &amp; Lecturer</th>
                <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Check-In</th>
                <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Student Reports</th>
                <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Indicator</th>
                <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => {
                const c = s.corroboration;
                return (
                  <tr key={s.session_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>{s.course_code} — {s.title}</div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>{s.lecturer_name} • {s.stream} ({s.delivery_mode})</div>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: 12, fontWeight: 600, color: c.lecturerCheckedIn ? '#15803d' : '#dc2626' }}>
                      {c.lecturerCheckedIn ? new Date(c.lecturerCheckInAt).toLocaleTimeString() : 'Not recorded'}
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: 12, color: '#334155' }}>
                      Present: <strong>{c.presentVotes}</strong> • Absent: <strong>{c.absentVotes}</strong> ({c.confirmedAttendees} confirmed)
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '4px 9px',
                          borderRadius: 999,
                          textTransform: 'uppercase',
                          background: c.status === 'corroborated' ? '#dcfce7' : c.status === 'discrepant' ? '#fee2e2' : '#fef3c7',
                          color: c.status === 'corroborated' ? '#15803d' : c.status === 'discrepant' ? '#b91c1c' : '#b45309',
                        }}
                      >
                        {c.status === 'corroborated' ? <ShieldCheck size={12} /> : c.status === 'discrepant' ? <AlertTriangle size={12} /> : <Clock size={12} />}
                        {c.status}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          onClick={() => navigate(`/dashboard/sessions/${s.session_id}/live`)}
                          style={{ background: '#eff6ff', color: '#1d4ed8', border: 'none', padding: '5px 9px', borderRadius: 6, fontSize: 11, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          <span>Inspect</span>
                          <ExternalLink size={11} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Semester Attendance Threshold Watchlist (3-Week Absence Rule) */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, overflow: 'hidden', marginBottom: 24 }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a' }}>
              Semester Attendance Threshold Watchlist
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
              Students who miss {compliance.policy?.maxAbsenceWeeksThreshold || 3} cumulative lecture weeks in a semester ({compliance.policy?.teachingWeeksPerSemester || 12} teaching weeks) require departmental review before semester examinations.
            </div>
          </div>
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              padding: '4px 10px',
              borderRadius: 999,
              background: flaggedStudents.length > 0 ? '#fee2e2' : '#dcfce7',
              color: flaggedStudents.length > 0 ? '#b91c1c' : '#15803d',
            }}
          >
            {flaggedStudents.length} Flagged Student{flaggedStudents.length === 1 ? '' : 's'}
          </span>
        </div>

        {courseBreakdown.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, padding: '14px 20px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
            {courseBreakdown.map((cb) => (
              <div key={cb.course_id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9, padding: '10px 12px' }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#000066' }}>{cb.course_code} · {cb.stream}</div>
                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                  {cb.held_sessions} of {cb.teaching_weeks} lecture weeks completed
                </div>
                <div style={{ display: 'flex', gap: 10, fontSize: 11.5, fontWeight: 600, marginTop: 6 }}>
                  <span style={{ color: '#15803d' }}>{cb.counts?.good_standing ?? 0} Good</span>
                  <span style={{ color: '#b45309' }}>{cb.counts?.at_risk ?? 0} Warning</span>
                  <span style={{ color: '#b91c1c' }}>{cb.counts?.threshold_reached ?? 0} Limit</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {flaggedStudents.length === 0 ? (
          <div style={{ padding: 20, fontSize: 13, color: '#64748b' }}>
            No enrolled students have reached 2 or more missed lecture weeks yet.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '11px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Student</th>
                  <th style={{ padding: '11px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Course &amp; Stream</th>
                  <th style={{ padding: '11px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Attendance</th>
                  <th style={{ padding: '11px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Standing</th>
                </tr>
              </thead>
              <tbody>
                {flaggedStudents.map((fs) => {
                  const isLimit = fs.standing === 'threshold_reached';
                  return (
                    <tr key={`${fs.course_id}-${fs.user_id}`} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '11px 14px' }}>
                        <div style={{ fontWeight: 600, fontSize: 13, color: '#0f172a' }}>{fs.full_name}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>{fs.index_or_staff_id} • {fs.department}</div>
                      </td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, color: '#334155' }}>
                        <strong>{fs.course_code}</strong> · {fs.stream}
                      </td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, color: '#334155' }}>
                        Attended <strong>{fs.attended_sessions}/{fs.held_sessions}</strong> wks · Missed <strong>{fs.missed_weeks}/{fs.max_missed_weeks}</strong> wks
                      </td>
                      <td style={{ padding: '11px 14px' }}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '4px 9px',
                            borderRadius: 999,
                            background: isLimit ? '#fee2e2' : '#fef3c7',
                            color: isLimit ? '#b91c1c' : '#b45309',
                          }}
                        >
                          {fs.standing_label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Restricted Administrative Audit Log */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 20 }}>
        <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Terminal size={17} color="#000066" />
          <span>System Verification Audit Log</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {logs.map((l) => (
            <div key={l.log_id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '8px 10px', background: '#f8fafc', borderRadius: 8 }}>
              <span>
                <strong style={{ color: '#000066' }}>{l.action}</strong> <span style={{ color: '#64748b' }}>({l.actor_role} → {l.target_type})</span>
              </span>
              <span style={{ color: '#64748b' }}>{new Date(l.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
      </div>
    </div>
  );
};

export default DepartmentalMonitor;
