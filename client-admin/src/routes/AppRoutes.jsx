import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FEATURE_FLAGS } from '../config/featureFlags';
import Login from '../pages/auth/Login';
import ForgotPassword from '../pages/auth/ForgotPassword';
import DashboardLayout from '../layouts/DashboardLayout';
import DashboardHome from '../pages/dashboard/DashboardHome';
import Courses from '../pages/courses/Courses';
import Venues from '../pages/venues/Venues';
import Sessions from '../pages/sessions/Sessions';
import LiveSessionConsole from '../pages/sessions/LiveSessionConsole';
import LecturerTrends from '../pages/analytics/LecturerTrends';
import DepartmentalMonitor from '../pages/analytics/DepartmentalMonitor';
import PublicEvaluation from '../pages/evaluate/PublicEvaluation';
import Profile from '../pages/settings/Profile';
import ChangePassword from '../pages/settings/ChangePassword';
import UserAccounts from '../pages/settings/UserAccounts';
import Help from '../pages/settings/Help';

const STAFF_ROLES = ['admin', 'hod', 'dean_faculty', 'quality_assurance', 'lecturer'];

const LoadingSpinner = () => (
  <div className="min-h-screen flex items-center justify-center bg-slate-50">
    <div className="flex flex-col items-center gap-4">
      <div className="w-12 h-12 border-4 border-slate-200 border-t-slate-900 rounded-full animate-spin" />
      <p className="text-slate-600">Loading...</p>
    </div>
  </div>
);

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return <LoadingSpinner />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!user) return <LoadingSpinner />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard/home" replace />;
  }
  return children;
};

const PublicRoute = ({ children }) => {
  const { isAuthenticated, user, loading, token } = useAuth();
  if (loading && token) return <LoadingSpinner />;
  if (isAuthenticated && user) return <Navigate to="/dashboard/home" replace />;
  return children;
};

const MilestonePlaceholder = ({ title, description }) => (
  <div style={{ padding: '48px 20px', maxWidth: 640, margin: '0 auto' }}>
    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 32, textAlign: 'center' }}>
      <div style={{ display: 'inline-block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', background: '#eef2ff', color: '#000066', padding: '4px 10px', borderRadius: 999, marginBottom: 14 }}>
        In Development — Next Milestone
      </div>
      <h2 style={{ margin: '0 0 10px', fontSize: 20, fontWeight: 700, color: '#0f172a' }}>{title}</h2>
      <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.6 }}>{description}</p>
    </div>
  </div>
);

const AppRoutes = () => (
  <Routes>
    <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
    <Route path="/forgot-password" element={<PublicRoute><ForgotPassword /></PublicRoute>} />

    {/* Student Web Check-In & Anonymous Evaluation Portal (QR scan or 60s online link) */}
    <Route path="/evaluate/:qrToken" element={<PublicEvaluation />} />

    {/* Staff / Lecturer / HOD / QA / Admin Portal */}
    <Route
      path="/dashboard"
      element={
        <ProtectedRoute allowedRoles={STAFF_ROLES}>
          <DashboardLayout />
        </ProtectedRoute>
      }
    >
      <Route index element={<Navigate to="/dashboard/home" replace />} />
      <Route path="home" element={<DashboardHome />} />
      <Route path="courses" element={<Courses />} />
      <Route path="courses/:courseId/sessions" element={<Sessions />} />
      <Route path="sessions/:sessionId/live" element={<LiveSessionConsole />} />
      <Route path="venues" element={<Venues />} />
      <Route
        path="users"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <UserAccounts />
          </ProtectedRoute>
        }
      />
      <Route
        path="trends"
        element={
          <ProtectedRoute allowedRoles={['lecturer', 'hod', 'dean_faculty', 'quality_assurance', 'admin']}>
            {FEATURE_FLAGS.ENABLE_TRENDS ? (
              <LecturerTrends />
            ) : (
              <MilestonePlaceholder
                title="Evaluation Trends & Sentiment Analytics"
                description="This module is scheduled for the next development phase after dataset annotation and baseline evaluation are completed."
              />
            )}
          </ProtectedRoute>
        }
      />
      <Route
        path="monitor"
        element={
          <ProtectedRoute allowedRoles={['hod', 'dean_faculty', 'quality_assurance', 'admin']}>
            {FEATURE_FLAGS.ENABLE_MONITOR ? (
              <DepartmentalMonitor />
            ) : (
              <MilestonePlaceholder
                title="Presence & Compliance Monitor"
                description="This module is scheduled for the next development phase following campus GPS field testing and threshold calibration."
              />
            )}
          </ProtectedRoute>
        }
      />
      <Route path="settings" element={<Profile />} />
      <Route path="settings/profile" element={<Profile />} />
      <Route path="settings/password" element={<ChangePassword />} />
      <Route path="help" element={<Help />} />
    </Route>

    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes>
);

export default AppRoutes;
