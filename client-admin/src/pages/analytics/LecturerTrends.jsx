import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts';
import { TrendingUp, ExternalLink } from 'lucide-react';
import { DashboardHeader } from '../../components/dashboard/DashboardComponents';
import LoadingState from '../../components/LoadingState';
import platformService from '../../services/platformService';

const LecturerTrends = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    platformService
      .getTrends()
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <LoadingState variant="page" fullHeight label="Loading trends" />;
  }

  const sessions = data?.sessions || [];
  const summary = data?.overallSummary || {};
  const chartRows = sessions
    .filter((s) => s.finalResponses > 0)
    .map((s) => ({
      name: `${s.course_code} (${s.stream})`,
      Clarity: s.averages.clarity,
      Engagement: s.averages.engagement,
      Pace: s.averages.pace,
      Overall: s.averages.overall_quality,
    }));

  return (
    <div style={{ padding: '0 0 24px' }}>
      <DashboardHeader
        title="Evaluation Trends"
        subtitle="Session-by-session ratings and student feedback sentiment across Regular and Weekend courses."
      />
      <div style={{ padding: '0 14px' }}>

      {summary.summaryText && (
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, marginBottom: 20, fontSize: 13, color: '#1e293b' }}>
          <strong>Summary:</strong> {summary.summaryText}
        </div>
      )}

      {chartRows.length > 0 && (
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 20, marginBottom: 22 }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <TrendingUp size={17} color="#000066" />
            <span>Session Rating Breakdown (1–5 Scale)</span>
          </div>
          <div style={{ width: '100%', height: 290 }}>
            <ResponsiveContainer>
              <BarChart data={chartRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 5]} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Clarity" fill="#000066" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Engagement" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Pace" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Overall" fill="#60a5fa" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Session</th>
                <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Stream / Mode</th>
                <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Responses</th>
                <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Avg Overall</th>
                <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Sentiment</th>
                <th style={{ padding: '12px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Report</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.session_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>{s.course_code} — {s.title}</div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>{s.lecturer_name} • {new Date(s.scheduled_start).toLocaleDateString()}</div>
                  </td>
                  <td style={{ padding: '12px 14px', fontSize: 12, color: '#334155' }}>
                    {s.stream} • {s.delivery_mode === 'online' ? 'Online' : 'In-Person'}
                  </td>
                  <td style={{ padding: '12px 14px', fontSize: 12, color: '#334155' }}>
                    {s.finalResponses} final / {s.pulseResponses} pulse ({s.confirmedAttendees} confirmed)
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: 700, fontSize: 13, color: '#000066' }}>
                    {s.finalResponses > 0 ? `${s.averages.overall_quality} / 5` : '—'}
                  </td>
                  <td style={{ padding: '12px 14px', fontSize: 12 }}>
                    <span style={{ color: '#15803d', fontWeight: 600 }}>+{s.sentimentCounts.positive}</span> /{' '}
                    <span style={{ color: '#64748b' }}>{s.sentimentCounts.neutral}</span> /{' '}
                    <span style={{ color: '#dc2626', fontWeight: 600 }}>-{s.sentimentCounts.negative}</span>
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <button
                      onClick={() => navigate(`/dashboard/sessions/${s.session_id}/live`)}
                      style={{
                        background: '#eff6ff',
                        color: '#1d4ed8',
                        border: 'none',
                        padding: '6px 10px',
                        borderRadius: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <span>Open</span>
                      <ExternalLink size={12} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </div>
    </div>
  );
};

export default LecturerTrends;
