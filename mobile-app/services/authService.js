import axios from 'axios'
import API_BASE_URL, { getApiUrl } from './apiConfig'

console.log('[AuthService] API URL in use:', API_BASE_URL);

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Add token to requests
api.interceptors.request.use((config) => {
  // Always resolve the live backend URL (handles Wi-Fi / hotspot changes)
  config.baseURL = getApiUrl()
  return config
}, (error) => {
  return Promise.reject(error)
})

const authService = {
  login: async (identifier, password) => {
    try {
      // identifier can be email or student ID
      const response = await api.post('/auth/login', { identifier, password })
      return response.data
    } catch (error) {
      throw error
    }
  },

  register: async (fullName, email, password) => {
    try {
      // Generate username from email (part before @)
      const username = email.split('@')[0]
      // Use 'student' as the default role for mobile app users
      const response = await api.post('/auth/register', { 
        fullName, 
        email, 
        password, 
        username,
        role: 'student'
      })
      return response.data
    } catch (error) {
      throw error
    }
  },

  logout: async () => {
    try {
      await api.post('/auth/logout')
    } catch (error) {
      // Logout endpoint may not exist, that's ok
    }
  },

  getProfile: async (token) => {
    try {
      const response = await api.get('/auth/profile', {
        headers: { Authorization: `Bearer ${token}` },
      })
      return response.data
    } catch (error) {
      throw error
    }
  },

  updateProfile: async (token, data) => {
    try {
      const response = await api.put('/auth/profile', data, {
        headers: { Authorization: `Bearer ${token}` },
      })
      return response.data
    } catch (error) {
      throw error
    }
  },

  updatePushToken: async (token, pushToken) => {
    try {
      const response = await api.put('/auth/push-token', { pushToken }, {
        headers: { Authorization: `Bearer ${token}` },
      })
      return response.data
    } catch (error) {
      return null
    }
  },

  changePassword: async (token, currentPassword, newPassword) => {
    try {
      const response = await api.post('/auth/change-password', {
        currentPassword,
        newPassword
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },
}

export default authService
