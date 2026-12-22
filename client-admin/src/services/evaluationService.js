/**
 * Evaluation Service — Client Admin
 */

const API_BASE = '/api/evaluations';

const parseJSON = async (res) => {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
};

const authHeaders = () => {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    Authorization: token ? `Bearer ${token}` : '',
  };
};

const handleResponse = async (res) => {
  const data = await parseJSON(res);
  if (!res.ok) {
    throw new Error(data.message || `Request failed with status ${res.status}`);
  }
  return data;
};

const evaluationService = {
  // ── Public (no auth) — the QR-scoped submission ───────────────────
  /** @param {string} qrToken  @param {object} payload - { clarity, engagement, pace, overall, comment? } */
  submitEvaluation: async (qrToken, payload) => {
    const res = await fetch(`${API_BASE}/public/${qrToken}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleResponse(res);
  },

  // ── Protected analytics ─────────────────────────────────────────
  getSessionEvaluations: async (sessionId) => {
    const res = await fetch(`${API_BASE}/session/${sessionId}`, { headers: authHeaders() });
    const data = await handleResponse(res);
    return data.data || [];
  },

  /** @param {object} [params] - { lecturerId?, courseId? } */
  getLecturerTrend: async (params = {}) => {
    const query = new URLSearchParams(
      Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''))
    ).toString();
    const res = await fetch(`${API_BASE}/trend${query ? `?${query}` : ''}`, { headers: authHeaders() });
    const data = await handleResponse(res);
    return data.data; // { sessions, summary }
  },
};

export default evaluationService;
