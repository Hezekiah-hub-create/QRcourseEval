import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import platformService from '../../services/platformService';
import { apiUrl } from '../../config/apiConfig';
import '../../pages/auth/auth.css';
import logoImg from '../../assets/logo.jpg';
import useBrandColors from '../../hooks/useBrandColors';

const Login = () => {
  useBrandColors(logoImg);
  const { login: authLogin } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [demoAccounts, setDemoAccounts] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    platformService.getDemoAccounts().then((list) => {
      setDemoAccounts(list.filter((a) => a.role !== 'student'));
    }).catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!identifier || !password) {
      setError('Please enter your email/ID and password.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password, remember }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.message || 'Invalid credentials');
        setLoading(false);
        return;
      }
      const data = await res.json();
      await authLogin(data);
      navigate('/dashboard');
    } catch {
      setError('Network error. Please confirm the backend server is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-split">
      <div
        className="auth-brand"
        style={{
          backgroundImage: 'url("https://htu.edu.gh/wp-content/uploads/2022/06/HEAD-PHOTOS-06-2048x978.jpg")',
        }}
      >
        <div className="auth-brand-overlay" />
        <div className="auth-brand-content">
          <div className="logo">
            <img
              src={logoImg}
              alt="HTU Logo"
              style={{
                width: 110,
                height: 110,
                borderRadius: 20,
                objectFit: 'contain',
                background: '#fff',
                padding: 8,
                boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
              }}
            />
          </div>
          <h1>HTU Course<br />Evaluation Portal</h1>
          <p>Ho Technical University — Staff &amp; Academic Oversight</p>
          <div className="auth-brand-badge">Staff &amp; Quality Assurance Portal</div>
        </div>
      </div>

      <div className="auth-card-wrap">
        <div className="auth-card" role="main">
          <h2>Staff &amp; Admin Sign In</h2>

          <form onSubmit={handleSubmit}>
            <div className="form-row">
              <label>Staff ID / Email</label>
              <input
                className="text-input"
                placeholder="e.g. lecturer@htu.edu.gh"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoComplete="username"
              />
            </div>

            <div className="form-row">
              <label>Password</label>
              <input
                className="text-input"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>

            {error && (
              <div style={{ color: '#EF4444', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '10px 14px', marginBottom: 14, fontSize: 14 }}>
                {error}
              </div>
            )}

            <div className="controls">
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
                <input type="checkbox" checked={remember} onChange={() => setRemember((v) => !v)} />
                <span className="muted">Remember me</span>
              </label>
              <Link to="/forgot-password" className="muted" style={{ color: '#000066', fontWeight: 700, textDecoration: 'none' }}>
                Forgot Password?
              </Link>
            </div>

            <button type="submit" className="primary-btn" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          {demoAccounts.length > 0 && (
            <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Demo Quick-Fill (Local Preview Mode)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setIdentifier(acc.email);
                      setPassword(acc.password);
                      setError('');
                    }}
                    style={{
                      fontSize: 12,
                      padding: '6px 11px',
                      borderRadius: 9,
                      border: '1px solid #c7d2fe',
                      background: '#eef2ff',
                      color: '#000066',
                      cursor: 'pointer',
                      fontWeight: 600,
                    }}
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Login;
