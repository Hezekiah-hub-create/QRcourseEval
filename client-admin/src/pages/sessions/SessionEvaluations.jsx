import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { DashboardHeader } from '../../components/dashboard/DashboardComponents'
import evaluationService from '../../services/evaluationService'

const SENTIMENT_STYLE = {
  positive: { bg: '#dcfce7', color: '#16a34a', label: 'Positive' },
  neutral: { bg: '#f3f4f6', color: '#6b7280', label: 'Neutral' },
  negative: { bg: '#fee2e2', color: '#dc2626', label: 'Negative' },
}

const RATING_LABELS = [
  ['clarity', 'Clarity'],
  ['engagement', 'Engagement'],
  ['pace', 'Pace'],
  ['overall', 'Overall'],
]

const SessionEvaluations = () => {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const sessionTitle = location.state?.sessionTitle || 'Session'

  const [evaluations, setEvaluations] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all') // all | positive | neutral | negative

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true)
        const data = await evaluationService.getSessionEvaluations(sessionId)
        setEvaluations(Array.isArray(data) ? data : [])
      } catch (err) {
        console.error('Failed to load evaluations:', err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [sessionId])

  const filtered = filter === 'all' ? evaluations : evaluations.filter((e) => e.sentiment?.label === filter)

  const counts = evaluations.reduce(
    (acc, e) => {
      acc[e.sentiment?.label || 'neutral'] = (acc[e.sentiment?.label || 'neutral'] || 0) + 1
      return acc
    },
    { positive: 0, neutral: 0, negative: 0 }
  )

  return (
    <div style={{ padding: '24px' }}>
      <DashboardHeader title={sessionTitle} subtitle="Individual anonymous responses for this session" />

      <button
        onClick={() => navigate(-1)}
        style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '13px', cursor: 'pointer', marginBottom: '16px', padding: 0 }}
      >
        ← Back to Sessions
      </button>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
        {['all', 'positive', 'neutral', 'negative'].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: filter === f ? '1px solid #2563eb' : '1px solid #e6e9ee',
              background: filter === f ? '#eff6ff' : '#fff',
              color: filter === f ? '#2563eb' : '#374151',
              fontSize: '13px',
              fontWeight: '500',
              cursor: 'pointer',
              textTransform: 'capitalize',
            }}
          >
            {f === 'all' ? `All (${evaluations.length})` : `${f} (${counts[f] || 0})`}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ padding: '40px', textAlign: 'center', color: '#6b7280' }}>Loading...</div>
      ) : filtered.length === 0 ? (
        <div style={{ padding: '40px', textAlign: 'center', color: '#6b7280', background: '#fff', borderRadius: '12px', border: '1px solid #e6e9ee' }}>
          No responses in this category yet.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {filtered.map((ev) => {
            const sentiment = SENTIMENT_STYLE[ev.sentiment?.label || 'neutral']
            return (
              <div key={ev._id} style={{ background: '#fff', borderRadius: '12px', border: '1px solid #e6e9ee', padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
                    {RATING_LABELS.map(([key, label]) => (
                      <div key={key} style={{ fontSize: '12px', color: '#6b7280' }}>
                        {label}: <span style={{ fontWeight: '600', color: '#1f2937' }}>{ev.ratings?.[key]}/5</span>
                      </div>
                    ))}
                  </div>
                  <span style={{ background: sentiment.bg, color: sentiment.color, padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '500', whiteSpace: 'nowrap' }}>
                    {sentiment.label}
                  </span>
                </div>
                {ev.comment ? (
                  <p style={{ fontSize: '14px', color: '#374151', margin: 0, lineHeight: 1.5 }}>{ev.comment}</p>
                ) : (
                  <p style={{ fontSize: '13px', color: '#9ca3af', margin: 0, fontStyle: 'italic' }}>No comment left</p>
                )}
                <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '10px' }}>
                  {new Date(ev.createdAt).toLocaleString()}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default SessionEvaluations
