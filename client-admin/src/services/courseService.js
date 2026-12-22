/**
 * Course Service — Client Admin
 */

const API_BASE = '/api/courses';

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

const courseService = {
  /** @param {object} payload - { code, title, department?, semester? } */
  createCourse: async (payload) => {
    const res = await fetch(API_BASE, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await handleResponse(res);
    return data.data;
  },

  getCourses: async () => {
    const res = await fetch(API_BASE, { headers: authHeaders() });
    const data = await handleResponse(res);
    return data.data || [];
  },

  getCourseById: async (id) => {
    const res = await fetch(`${API_BASE}/${id}`, { headers: authHeaders() });
    const data = await handleResponse(res);
    return data.data;
  },

  updateCourse: async (id, payload) => {
    const res = await fetch(`${API_BASE}/${id}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await handleResponse(res);
    return data.data;
  },

  deleteCourse: async (id) => {
    const res = await fetch(`${API_BASE}/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    return handleResponse(res);
  },
};

export default courseService;
