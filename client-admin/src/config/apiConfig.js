/**
 * Central API base URL helper.
 * - Local dev: VITE_API_URL is unset -> relative '/api/...' uses the Vite dev proxy.
 * - Production (Vercel -> Render): set VITE_API_URL=https://<service>.onrender.com
 */
export const API_BASE = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export const apiUrl = (path) => {
  if (!path) return API_BASE;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
};
