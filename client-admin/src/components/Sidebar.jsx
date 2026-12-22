import React, { useEffect, useState, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getMenuForRole } from '../data/menu';
import './Sidebar.css';
import * as Icons from 'lucide-react';
import logoImg from '../assets/logo.jpg';

const Sidebar = ({ collapsedProp = null, onToggle = () => {}, onNavigateItem = () => {}, userProp = null }) => {
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => {
    if (collapsedProp !== null) return collapsedProp;
    try {
      return localStorage.getItem('sidebar-collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [user, setUser] = useState(() => {
    if (userProp) return userProp;
    try {
      return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (userProp) setUser(userProp);
  }, [userProp]);

  useEffect(() => {
    if (collapsedProp !== null) setCollapsed(collapsedProp);
  }, [collapsedProp]);

  const userRole = user?.role ? String(user.role).toLowerCase().trim() : null;
  const visibleMenu = useMemo(() => getMenuForRole(userRole), [userRole]);

  const handleCollapse = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem('sidebar-collapsed', next ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
    onToggle(next);
  };

  const activeItemId = useMemo(() => {
    const p = location.pathname;
    if (p.startsWith('/dashboard/sessions/')) return 'courses';
    for (const item of visibleMenu) {
      if (item.path === p) return item.id;
    }
    let best = null;
    let bestLen = 0;
    for (const item of visibleMenu) {
      if (p.startsWith(item.path) && item.path.length > bestLen) {
        best = item;
        bestLen = item.path.length;
      }
    }
    return best ? best.id : null;
  }, [visibleMenu, location.pathname]);

  return (
    <aside className={'sidebar' + (collapsed ? ' collapsed' : '')} aria-label="Main navigation">
      <div className="sidebar-top">
        <div className="brand">
          <img src={logoImg} alt="HTU logo" className="brand-logo" />
          {!collapsed && (
            <div className="brand-text">
              <div className="brand-title">HTU Course Eval</div>
            </div>
          )}
        </div>

        <button
          className="collapse-btn"
          onClick={handleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand' : 'Collapse'}
        >
          {collapsed ? <Icons.ChevronsRight size={16} /> : <Icons.ChevronsLeft size={16} />}
        </button>
      </div>

      <nav className="sidebar-nav">
        {visibleMenu.map((item) => {
          const Icon = Icons[item.icon] || Icons.ChevronRight;
          const active = item.id === activeItemId;
          return (
            <Link
              to={item.path}
              key={item.id}
              onClick={onNavigateItem}
              className={'nav-item' + (active ? ' active' : '')}
              title={collapsed ? item.label : ''}
              aria-current={active ? 'page' : undefined}
            >
              <div className="nav-icon">
                <Icon size={18} />
              </div>
              {!collapsed && (
                <div className="nav-label">
                  {item.label}
                  {item.badge ? <span className="nav-badge">{item.badge}</span> : null}
                </div>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="sidebar-bottom">
        <Link
          to="/dashboard/settings/profile"
          onClick={onNavigateItem}
          className={'nav-item bottom' + (location.pathname.startsWith('/dashboard/settings') ? ' active' : '')}
        >
          <div className="nav-icon">
            <Icons.Settings size={17} />
          </div>
          {!collapsed && <div className="nav-label">Settings</div>}
        </Link>
        <Link
          to="/dashboard/help"
          onClick={onNavigateItem}
          className={'nav-item bottom' + (location.pathname === '/dashboard/help' ? ' active' : '')}
        >
          <div className="nav-icon">
            <Icons.HelpCircle size={17} />
          </div>
          {!collapsed && <div className="nav-label">Help</div>}
        </Link>
        <button
          className="nav-item bottom danger"
          onClick={() => {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.replace('/login');
          }}
        >
          <div className="nav-icon">
            <Icons.LogOut size={17} />
          </div>
          {!collapsed && <div className="nav-label">Logout</div>}
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
