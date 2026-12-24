/**
 * Unified Platform API Service — HTU QR-Based Real-Time Student Feedback System
 *
 * Strictly enforces the Act 843 privacy separation:
 * - Identified calls attach `Authorization: Bearer <jwt>`
 * - `redeemAnonymousEvaluation` sends NO Authorization header and NO credentials/cookies
 */

import { apiUrl } from '../config/apiConfig';

const parseJson = async (res) => {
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
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

const req = async (url, options = {}) => {
  const res = await fetch(apiUrl(url), {
    ...options,
    headers: {
      ...authHeaders(),
      ...(options.headers || {}),
    },
  });
  const data = await parseJson(res);
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.expired = Boolean(data.expired);
    throw err;
  }
  return data;
};

const platformService = {
  // Health, Demo Accounts & User Provisioning (ICT / SRIS Admin)
  getHealth: () => fetch(apiUrl('/api/health')).then(parseJson),
  getDemoAccounts: () => fetch(apiUrl('/api/auth/demo-accounts')).then(parseJson).then((r) => r.data || []),
  getUsers: (role = '') =>
    req(`/api/auth/users${role ? `?role=${encodeURIComponent(role)}` : ''}`).then((r) => r.data || []),
  createUser: (payload) =>
    req('/api/auth/users', { method: 'POST', body: JSON.stringify(payload) }).then((r) => r.data),
  toggleUserStatus: (userId, is_active) =>
    req(`/api/auth/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active }),
    }).then((r) => r.data),

  // Venues
  getVenues: () => req('/api/venues').then((r) => r.data || []),
  createVenue: (payload) => req('/api/venues', { method: 'POST', body: JSON.stringify(payload) }).then((r) => r.data),
  updateVenue: (venueId, payload) =>
    req(`/api/venues/${venueId}`, { method: 'PUT', body: JSON.stringify(payload) }).then((r) => r.data),

  // Courses & Rosters
  getHandbookMeta: () => req('/api/courses/handbook-meta').then((r) => r.data),
  getLecturers: () => req('/api/courses/lecturers').then((r) => r.data || []),
  getCourses: () => req('/api/courses').then((r) => r.data || []),
  getCourse: (courseId) => req(`/api/courses/${courseId}`).then((r) => r.data),
  createCourse: (payload) => req('/api/courses', { method: 'POST', body: JSON.stringify(payload) }).then((r) => r.data),
  getCourseRoster: (courseId) => req(`/api/courses/${courseId}/roster`).then((r) => r.data || []),
  getCourseRosterWithMeta: (courseId) => req(`/api/courses/${courseId}/roster`),
  enrolStudent: (courseId, payload) =>
    req(`/api/courses/${courseId}/enrol`, { method: 'POST', body: JSON.stringify(payload) }).then((r) => r.data || []),

  // Sessions & Rounds
  getSessions: (params = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    return req(`/api/sessions${q ? `?${q}` : ''}`).then((r) => r.data || []);
  },
  getSessionsForCourse: (courseId) => req(`/api/sessions/course/${courseId}`).then((r) => r.data || []),
  getSession: (sessionId) => req(`/api/sessions/${sessionId}`).then((r) => r.data),
  createSession: (payload) => req('/api/sessions', { method: 'POST', body: JSON.stringify(payload) }).then((r) => r.data),
  lecturerCheckIn: (sessionId) =>
    req(`/api/sessions/${sessionId}/check-in-lecturer`, { method: 'POST' }).then((r) => r.data),
  activateExceptionSession: (sessionId) =>
    req(`/api/sessions/${sessionId}/exception-activate`, { method: 'POST' }).then((r) => r.data),
  closeSession: (sessionId) => req(`/api/sessions/${sessionId}/close`, { method: 'PUT' }).then((r) => r.data),

  getDynamicToken: (sessionId, { purpose = 'checkin', roundId = '' } = {}) => {
    const q = new URLSearchParams({ purpose, ...(roundId ? { roundId } : {}) }).toString();
    return req(`/api/sessions/${sessionId}/dynamic-token?${q}`).then((r) => r.data);
  },

  openRound: (sessionId, payload) =>
    req(`/api/sessions/${sessionId}/rounds`, { method: 'POST', body: JSON.stringify(payload) }).then((r) => r.data),
  closeRound: (sessionId, roundId) =>
    req(`/api/sessions/${sessionId}/rounds/${roundId}/close`, { method: 'PUT' }).then((r) => r.data),

  getSessionDashboard: (sessionId) => req(`/api/sessions/${sessionId}/dashboard`).then((r) => r.data),

  subscribeSessionStream: (sessionId, onUpdate, onStatus) => {
    const token = localStorage.getItem('token') || '';
    const es = new EventSource(apiUrl(`/api/sessions/${sessionId}/stream?token=${encodeURIComponent(token)}`));
    es.addEventListener('dashboard_update', (ev) => {
      try {
        const data = JSON.parse(ev.data);
        onUpdate(data);
        onStatus?.('connected');
      } catch {
        // ignore parse error
      }
    });
    es.onopen = () => onStatus?.('connected');
    es.onerror = () => onStatus?.('reconnecting');
    return () => es.close();
  },

  // Attendance & Reconciliation
  getSessionAttendance: (sessionId) => req(`/api/attendance/session/${sessionId}`).then((r) => r.data),
  confirmAttendance: (attendanceId, payload) =>
    req(`/api/attendance/${attendanceId}/confirm`, { method: 'PATCH', body: JSON.stringify(payload) }).then((r) => r.data),
  bulkConfirmAttendance: (sessionId, phase = 'initial') =>
    req(`/api/attendance/session/${sessionId}/bulk-confirm`, {
      method: 'POST',
      body: JSON.stringify({ phase }),
    }),
  manualExceptionConfirm: (sessionId, studentId) =>
    req(`/api/attendance/session/${sessionId}/manual-exception`, {
      method: 'POST',
      body: JSON.stringify({ studentId }),
    }).then((r) => r.data),

  // Student Web Check-In + Credential Issuance
  resolvePublicToken: async (token) => {
    const res = await fetch(apiUrl(`/api/sessions/public/resolve-token?token=${encodeURIComponent(token)}`));
    const data = await parseJson(res);
    if (!res.ok) {
      const err = new Error(data.message || 'Invalid or expired lecture link.');
      err.expired = Boolean(data.expired);
      throw err;
    }
    return data.data;
  },

  studentCheckIn: (payload, jwtToken) =>
    req('/api/attendance/check-in', {
      method: 'POST',
      headers: jwtToken ? { Authorization: `Bearer ${jwtToken}` } : {},
      body: JSON.stringify(payload),
    }),

  getMySessionStatus: (sessionId, jwtToken) =>
    req(`/api/attendance/session/${sessionId}/me`, {
      headers: jwtToken ? { Authorization: `Bearer ${jwtToken}` } : {},
    }).then((r) => r.data),

  submitPresenceReport: (sessionId, presence_report, jwtToken) =>
    req(`/api/attendance/session/${sessionId}/presence-report`, {
      method: 'POST',
      headers: jwtToken ? { Authorization: `Bearer ${jwtToken}` } : {},
      body: JSON.stringify({ presence_report }),
    }).then((r) => r.data),

  issueAnonymousCredential: (payload, jwtToken) =>
    req('/api/credentials/issue', {
      method: 'POST',
      headers: jwtToken ? { Authorization: `Bearer ${jwtToken}` } : {},
      body: JSON.stringify(payload),
    }).then((r) => r.data),

  // STRICTLY UNAUTHENTICATED ANONYMOUS SUBMISSION (Act 843 Privacy Boundary)
  redeemAnonymousEvaluation: async (payload) => {
    const res = await fetch(apiUrl('/api/anonymous/evaluations/redeem'), {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, clientSubmittedAt: Date.now() }),
    });
    const data = await parseJson(res);
    if (!res.ok) {
      throw new Error(data.message || 'Failed to submit anonymous evaluation.');
    }
    return data;
  },

  // Analytics & Departmental Monitor
  getTrends: (params = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    return req(`/api/analytics/trends${q ? `?${q}` : ''}`).then((r) => r.data);
  },
  getDepartmentalMonitor: () => req('/api/analytics/departmental-monitor').then((r) => r.data),
  getDeanOverview: (faculty = '') =>
    req(`/api/analytics/dean-overview${faculty ? `?faculty=${encodeURIComponent(faculty)}` : ''}`).then((r) => r.data),
  getHodOverview: (department = '') =>
    req(`/api/analytics/hod-overview${department ? `?department=${encodeURIComponent(department)}` : ''}`).then((r) => r.data),
};

export default platformService;
