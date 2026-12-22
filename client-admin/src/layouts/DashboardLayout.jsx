import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth } from '../context/AuthContext';

const DashboardLayout = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();

  return (
    <div style={{ height: '100vh', overflow: 'hidden', background: '#f4f7fc', display: 'flex' }}>
      {/* Desktop Sidebar */}
      <div className="hidden lg:block" style={{ flexShrink: 0 }}>
        <Sidebar collapsedProp={collapsed} onToggle={(next) => setCollapsed(next)} userProp={user} />
      </div>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div
          className="lg:hidden"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1300,
            display: 'flex',
          }}
        >
          <div
            onClick={() => setMobileOpen(false)}
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0, 0, 44, 0.5)',
              backdropFilter: 'blur(3px)',
            }}
          />
          <div style={{ position: 'relative', zIndex: 1 }}>
            <Sidebar
              collapsedProp={false}
              onToggle={() => setMobileOpen(false)}
              onNavigateItem={() => setMobileOpen(false)}
              userProp={user}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', minWidth: 0 }}>
        <Topbar onMobileMenuOpen={() => setMobileOpen(true)} user={user} />
        <main style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
          <div style={{ width: '100%' }}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
