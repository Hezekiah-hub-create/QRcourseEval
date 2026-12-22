import axios from 'axios';
import { API_BASE_URL, getApiUrl } from './apiConfig';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: { 'Content-Type': 'application/json' },
});

// Separate axios instance with ZERO auth headers for Act 843 anonymous redemption
const anonymousApi = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: { 'Content-Type': 'application/json' },
});

const applyLiveBaseUrl = (config) => {
  config.baseURL = getApiUrl();
  return config;
};
api.interceptors.request.use(applyLiveBaseUrl);
anonymousApi.interceptors.request.use(applyLiveBaseUrl);

const extractErr = (error, fallback) =>
  new Error(error?.response?.data?.message || error?.message || fallback);

const evaluationService = {
  getStudentActiveSessions: async (jwtToken) => {
    try {
      const res = await api.get('/sessions/student/active', {
        headers: { Authorization: `Bearer ${jwtToken}` },
      });
      return res.data?.data || [];
    } catch (err) {
      throw extractErr(err, 'Could not load your active lecture sessions.');
    }
  },

  resolveDynamicToken: async (rawToken) => {
    try {
      const res = await anonymousApi.get('/sessions/public/resolve-token', {
        params: { token: rawToken },
      });
      return res.data?.data;
    } catch (err) {
      throw extractErr(err, 'Invalid or expired lecture QR / online link.');
    }
  },

  checkInAttendance: async (jwtToken, { token, location, presence_report }) => {
    try {
      const res = await api.post(
        '/attendance/check-in',
        { token, location, presence_report },
        { headers: { Authorization: `Bearer ${jwtToken}` } }
      );
      return res.data;
    } catch (err) {
      throw extractErr(err, 'Attendance check-in failed.');
    }
  },

  getMyAttendance: async (jwtToken) => {
    try {
      const res = await api.get('/attendance/my', {
        headers: { Authorization: `Bearer ${jwtToken}` },
      });
      return res.data?.data || [];
    } catch (err) {
      throw extractErr(err, 'Could not load attendance history.');
    }
  },

  getMyAttendanceSummary: async (jwtToken) => {
    try {
      const res = await api.get('/attendance/my-summary', {
        headers: { Authorization: `Bearer ${jwtToken}` },
      });
      return res.data?.data || { policy: null, courses: [] };
    } catch (err) {
      throw extractErr(err, 'Could not load semester attendance standing.');
    }
  },

  getMySessionStatus: async (jwtToken, sessionId) => {
    try {
      const res = await api.get(`/attendance/session/${sessionId}/me`, {
        headers: { Authorization: `Bearer ${jwtToken}` },
      });
      return res.data?.data;
    } catch (err) {
      throw extractErr(err, 'Could not fetch session status.');
    }
  },

  issueAnonymousCredential: async (jwtToken, { sessionId, roundId, roundToken }) => {
    try {
      const res = await api.post(
        '/credentials/issue',
        { sessionId, roundId, roundToken },
        { headers: { Authorization: `Bearer ${jwtToken}` } }
      );
      return res.data?.data;
    } catch (err) {
      throw extractErr(err, 'Could not issue single-use anonymous credential.');
    }
  },

  // STRICTLY UNAUTHENTICATED — Act 843 Privacy Boundary
  redeemAnonymousEvaluation: async (payload) => {
    try {
      const res = await anonymousApi.post('/anonymous/evaluations/redeem', {
        ...payload,
        clientSubmittedAt: Date.now(),
      });
      return res.data;
    } catch (err) {
      throw extractErr(err, 'Could not submit anonymous evaluation.');
    }
  },
};

export default evaluationService;
