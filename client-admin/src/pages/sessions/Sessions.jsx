import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  QrCode,
  Video,
  MapPin,
  Radio,
  ShieldCheck,
  CheckCircle2,
  Lock,
  Users,
} from 'lucide-react';
import { DashboardHeader } from '../../components/dashboard/DashboardComponents';
import CustomSelect from '../../components/CustomSelect';
import LoadingState from '../../components/LoadingState';
import platformService from '../../services/platformService';
import { useAuth } from '../../context/AuthContext';

const Sessions = () => {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [course, setCourse] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    title: '',
    delivery_mode: 'in_person',
    venue_id: '',
    meeting_platform: 'Google Meet',
    meeting_url: '',
    min_response_threshold: 3,
    auto_activate: true,
  });

  const load = async () => {
    try {
      setLoading(true);
      const [cData, sData, vData] = await Promise.all([
        platformService.getCourse(courseId),
        platformService.getSessionsForCourse(courseId),
        platformService.getVenues(),
      ]);
      setCourse(cData);
      setSessions(sData);
      setVenues(vData);
      if (vData.length > 0 && !form.venue_id) {
        setForm((prev) => ({ ...prev, venue_id: vData[0].venue_id }));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.title.trim()) {
      setError('Please enter a lecture session title.');
      return;
    }
    try {
      setCreating(true);
      const created = await platformService.createSession({
        course_id: courseId,
        ...form,
      });
      setForm((prev) => ({ ...prev, title: '', meeting_url: '' }));
      navigate(`/dashboard/sessions/${created.session_id}/live`);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleLecturerCheckIn = async (sessionId) => {
    await platformService.lecturerCheckIn(sessionId);
    load();
  };

  const canExecute = user?.role === 'lecturer';

  return (
    <div style={{ padding: '0 0 24px' }}>
      <DashboardHeader
        title={course ? `${course.code} — Lecture Sessions` : 'Lecture Sessions'}
        subtitle={
          canExecute
            ? 'Schedule and manage in-person QR or online lecture sessions.'
            : 'Read-only view of scheduled, active, and completed lecture sessions.'
        }
      />
      <div style={{ padding: '0 14px' }}>

      <div style={{ marginBottom: 16 }}>
        <button
          onClick={() => navigate('/dashboard/courses')}
          style={{
            background: '#f1f5f9',
            border: '1px solid #cbd5e1',
            color: '#334155',
            padding: '7px 14px',
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <ArrowLeft size={14} />
          <span>Back to Courses</span>
        </button>
      </div>

      {error && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '12px 16px', borderRadius: 10, marginBottom: 16, fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Create Session Card — Lecturer-only write/execute */}
      {canExecute && (
      <form
        onSubmit={handleCreate}
        style={{
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
          padding: 20,
          marginBottom: 24,
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Plus size={18} color="#000066" />
          <span>Start or Schedule Lecture Session</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
              Lecture Topic / Week Title
            </label>
            <input
              placeholder="e.g. Week 5: Normalisation & Transactions"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 14 }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
              Delivery Mode
            </label>
            <CustomSelect
              value={form.delivery_mode}
              onChange={(val) => setForm({ ...form, delivery_mode: val })}
              options={[
                { value: 'in_person', label: 'In-Person Lecture', sublabel: '30s rotating QR code + classroom location' },
                { value: 'online', label: 'Online Lecture', sublabel: '60s signed session link' },
              ]}
            />
          </div>

          {form.delivery_mode === 'in_person' ? (
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                Lecture Venue
              </label>
              <CustomSelect
                value={form.venue_id}
                onChange={(val) => setForm({ ...form, venue_id: val })}
                placeholder="Select lecture hall"
                options={venues.map((v) => ({
                  value: v.venue_id,
                  label: `${v.code} — ${v.name}`,
                  sublabel: `Radius ${v.radius_r}m`,
                }))}
              />
            </div>
          ) : (
            <>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                  Meeting Platform
                </label>
                <CustomSelect
                  value={form.meeting_platform}
                  onChange={(val) => setForm({ ...form, meeting_platform: val })}
                  options={['Google Meet', 'Zoom', 'Microsoft Teams']}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                  Meeting Link (Optional)
                </label>
                <input
                  placeholder="https://meet.google.com/..."
                  value={form.meeting_url}
                  onChange={(e) => setForm({ ...form, meeting_url: e.target.value })}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 14 }}
                />
              </div>
            </>
          )}

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
              Minimum Responses Before Display
            </label>
            <input
              type="number"
              min="1"
              max="20"
              value={form.min_response_threshold}
              onChange={(e) => setForm({ ...form, min_response_threshold: Number(e.target.value) })}
              style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 14 }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#334155', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.auto_activate}
              onChange={(e) => setForm({ ...form, auto_activate: e.target.checked })}
            />
            <span>Record lecturer check-in and activate session immediately</span>
          </label>

          <button
            type="submit"
            disabled={creating}
            style={{
              background: '#000066',
              color: '#fff',
              border: 'none',
              padding: '10px 20px',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {creating ? 'Creating...' : form.auto_activate ? 'Launch Live Session' : 'Schedule Timetable Session'}
          </button>
        </div>
      </form>
      )}

      {/* Sessions List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {loading ? (
          <LoadingState variant="cards" />
        ) : sessions.length === 0 ? (
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 36, textAlign: 'center', color: '#64748b' }}>
            No sessions scheduled for this course yet.
          </div>
        ) : (
          sessions.map((s) => (
            <div
              key={s.session_id}
              style={{
                background: '#fff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 18,
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 14,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '3px 9px',
                      borderRadius: 999,
                      background: s.status === 'active' ? '#dcfce7' : s.status === 'scheduled' ? '#fef3c7' : '#f1f5f9',
                      color: s.status === 'active' ? '#15803d' : s.status === 'scheduled' ? '#92400e' : '#475569',
                      textTransform: 'uppercase',
                    }}
                  >
                    {s.status}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      padding: '3px 9px',
                      borderRadius: 999,
                      background: s.delivery_mode === 'online' ? '#eef2ff' : '#e0f2fe',
                      color: s.delivery_mode === 'online' ? '#000066' : '#0369a1',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    {s.delivery_mode === 'online' ? <Video size={12} /> : <MapPin size={12} />}
                    {s.delivery_mode === 'online' ? `Online (${s.meeting_platform || 'Link'}) • 60s` : `${s.venue?.code || 'Venue'} • 30s QR`}
                  </span>
                  {s.exception_mode && (
                    <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: '#fee2e2', color: '#b91c1c' }}>
                      Exception Mode
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>{s.title}</div>
                <div style={{ fontSize: 12, color: '#64748b', display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                  <span>{new Date(s.scheduled_start).toLocaleString()}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Users size={13} /> Confirmed: {s.stats.confirmedInitial} initial / {s.stats.confirmedFinal} final
                  </span>
                  <span>Pulse: {s.stats.pulseCount} • Final Evals: {s.stats.finalCount}</span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {canExecute && s.status === 'scheduled' && (
                  <button
                    onClick={() => handleLecturerCheckIn(s.session_id)}
                    style={{
                      background: '#16a34a',
                      color: '#fff',
                      border: 'none',
                      padding: '8px 13px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <CheckCircle2 size={14} />
                    <span>Lecturer Check-In</span>
                  </button>
                )}

                <button
                  onClick={() => navigate(`/dashboard/sessions/${s.session_id}/live`)}
                  style={{
                    background: '#000066',
                    color: '#fff',
                    border: 'none',
                    padding: '8px 14px',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  {canExecute && s.status === 'active' ? <Radio size={14} /> : <ShieldCheck size={14} />}
                  <span>
                    {canExecute
                      ? s.status === 'active'
                        ? 'Open Live Control Room'
                        : 'View Session Report'
                      : 'View Session Details'}
                  </span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
      </div>
    </div>
  );
};

export default Sessions;
