import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, ChevronDown, User, Lock, LogOut } from 'lucide-react';
import './Topbar.css';
import authService from '../services/authService';

const ROLE_DISPLAY = {
  admin: 'ICT & Academic Affairs (SRIS)',
  quality_assurance: 'Planning & Quality Assurance',
  dean_faculty: 'Dean of Faculty',
  hod: 'Head of Department',
  lecturer: 'Course Lecturer',
  student: 'Student',
};

const HOME_LABEL_BY_ROLE = {
  admin: 'ICT & SRIS Overview',
  quality_assurance: 'Planning & Quality Assurance',
  dean_faculty: 'Faculty Overview',
  hod: 'Department Overview',
  lecturer: 'Teaching Hub',
};

const getPageLabel = (pathname, role) => {
  if (pathname.includes('/sessions/') && pathname.includes('/live')) return 'Live Lecture Session';
  if (pathname.includes('/sessions')) return 'Lecture Sessions';
  if (pathname.includes('/courses')) return role === 'lecturer' ? 'My Courses & Sessions' : 'Courses & Enrolment';
  if (pathname.includes('/venues')) return 'Lecture Venues';
  if (pathname.includes('/trends')) return role === 'lecturer' ? 'My Feedback Trends' : 'Evaluation Trends';
  if (pathname.includes('/monitor')) return 'Presence Monitor';
  if (pathname.includes('/settings')) return 'Account Settings';
  if (pathname.includes('/help')) return 'Help & Support';
  return HOME_LABEL_BY_ROLE[role] || 'Dashboard';
};

const Topbar = ({ onMobileMenuOpen = () => {}, user = null }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [showProfile, setShowProfile] = useState(false);
  const profileRef = useRef(null);

  const displayName = user?.full_name || user?.name || 'HTU Staff';
  const roleLabel = ROLE_DISPLAY[user?.role] || user?.role || 'Staff';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    const onOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setShowProfile(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setShowProfile(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch {
      // ignore network error on logout
    }
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setShowProfile(false);
    window.location.replace('/login');
  };

  const handleNav = (path) => {
    setShowProfile(false);
    navigate(path);
  };

  return (
    <header className="topbar" role="banner">
      <div className="topbar-inner">
        <div className="topbar-left">
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={onMobileMenuOpen}
            aria-label="Open navigation menu"
          >
            <Menu size={19} />
          </button>
          {/* <div className="topbar-brand-crumb">
            <span className="topbar-kicker">Ho Technical University • Computer Science</span>
            <span className="topbar-subtitle">{getPageLabel(location.pathname, user?.role)}</span>
          </div> */}
        </div>

        <div className="topbar-right">
          <div className="term-pill">2026/2027 – Sem 1</div>

          <div className="profile" ref={profileRef}>
            <button
              className="profile-btn"
              onClick={() => setShowProfile((s) => !s)}
              aria-haspopup="true"
              aria-expanded={showProfile}
            >
              <div className="avatar-circle">{initials}</div>
              <div className="profile-meta">
                <div className="profile-name">{displayName}</div>
                <div className="profile-role">{roleLabel}</div>
              </div>
              <ChevronDown size={14} color="#64748b" />
            </button>

            {showProfile && (
              <div className="dropdown" role="menu" aria-label="Profile menu">
                <div className="profile-head">
                  <div className="avatar-circle">{initials}</div>
                  <div>
                    <div className="profile-name">{displayName}</div>
                    <div className="profile-role">{roleLabel}</div>
                  </div>
                </div>
                <div className="dropdown-list">
                  <button className="dropdown-item" onClick={() => handleNav('/dashboard/settings/profile')}>
                    <User size={15} />
                    <span>My Profile</span>
                  </button>
                  <button className="dropdown-item" onClick={() => handleNav('/dashboard/settings/password')}>
                    <Lock size={15} />
                    <span>Change Password</span>
                  </button>
                  <button className="dropdown-item danger" onClick={handleLogout}>
                    <LogOut size={15} />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Topbar;
