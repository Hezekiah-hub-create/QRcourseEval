/**
 * Session Service — Client Admin
 */

const API_BASE = '/api/sessions';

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

const sessionService = {
  /** @param {object} payload - { courseId, title?, scheduledAt? } */
  createSession: async (payload) => {
    const res = await fetch(API_BASE, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await handleResponse(res);
    return data.data; // { session, evaluationUrl, qrDataUrl }
  },

  getSessionsForCourse: async (courseId) => {
    const res = await fetch(`${API_BASE}/course/${courseId}`, { headers: authHeaders() });
    const data = await handleResponse(res);
    return data.data || [];
  },

  getMySessions: async () => {
    const res = await fetch(`${API_BASE}/my`, { headers: authHeaders() });
    const data = await handleResponse(res);
    return data.data || [];
  },

  getSessionQr: async (sessionId) => {
    const res = await fetch(`${API_BASE}/${sessionId}/qr`, { headers: authHeaders() });
    const data = await handleResponse(res);
    return data.data; // { evaluationUrl, qrDataUrl }
  },

  closeSession: async (sessionId) => {
    const res = await fetch(`${API_BASE}/${sessionId}/close`, {
      method: 'PUT',
      headers: authHeaders(),
    });
    const data = await handleResponse(res);
    return data.data;
  },

  // ── Public (no auth) — used by the QR landing page ────────────────
  getSessionByToken: async (qrToken) => {
    const res = await fetch(`${API_BASE}/public/${qrToken}`);
    const data = await handleResponse(res);
    return data.data;
  },
};

export default sessionService;
