import { FEATURE_FLAGS } from '../config/featureFlags';

// Role-Tailored Navigation Menus — Ho Technical University Academic & Administrative Chain
// (Student -> Course Lecturer -> Head of Department -> Dean of Faculty -> Planning & QA / ICT & SRIS Admin)
const filterByFlags = (items) =>
  items.filter((item) => {
    if (item.id === 'trends' && !FEATURE_FLAGS.ENABLE_TRENDS) return false;
    if (item.id === 'monitor' && !FEATURE_FLAGS.ENABLE_MONITOR) return false;
    return true;
  });

export const getMenuForRole = (userRole) => {
  if (!userRole) return [];
  const role = String(userRole).toLowerCase().trim();

  let items;
  switch (role) {
    case 'lecturer':
      items = [
        { id: 'dashboard', label: 'Teaching Hub', icon: 'LayoutDashboard', path: '/dashboard/home' },
        { id: 'courses', label: 'My Courses', icon: 'BookOpen', path: '/dashboard/courses' },
        { id: 'trends', label: 'Feedback Trends', icon: 'TrendingUp', path: '/dashboard/trends' },
        { id: 'venues', label: 'Lecture Venues', icon: 'MapPin', path: '/dashboard/venues' },
      ];
      break;

    case 'hod':
      items = [
        { id: 'dashboard', label: 'Department Overview', icon: 'LayoutDashboard', path: '/dashboard/home' },
        { id: 'courses', label: 'Courses & Lecturers', icon: 'BookOpen', path: '/dashboard/courses' },
        { id: 'monitor', label: 'Presence Monitor', icon: 'ShieldCheck', path: '/dashboard/monitor' },
        { id: 'trends', label: 'Department Trends', icon: 'TrendingUp', path: '/dashboard/trends' },
        { id: 'venues', label: 'Lecture Venues', icon: 'MapPin', path: '/dashboard/venues' },
      ];
      break;

    case 'dean_faculty':
      items = [
        { id: 'dashboard', label: 'Faculty Overview', icon: 'LayoutDashboard', path: '/dashboard/home' },
        { id: 'monitor', label: 'Presence Monitor', icon: 'ShieldCheck', path: '/dashboard/monitor' },
        { id: 'trends', label: 'Evaluation Trends', icon: 'TrendingUp', path: '/dashboard/trends' },
        { id: 'courses', label: 'Faculty Courses', icon: 'BookOpen', path: '/dashboard/courses' },
        { id: 'venues', label: 'Lecture Venues', icon: 'MapPin', path: '/dashboard/venues' },
      ];
      break;

    case 'quality_assurance':
      items = [
        { id: 'dashboard', label: 'QA Overview', icon: 'BarChart3', path: '/dashboard/home' },
        { id: 'trends', label: 'Evaluation Trends', icon: 'TrendingUp', path: '/dashboard/trends' },
        { id: 'monitor', label: 'Presence Monitor', icon: 'AlertTriangle', path: '/dashboard/monitor' },
        { id: 'courses', label: 'Courses & Rosters', icon: 'BookOpen', path: '/dashboard/courses' },
        { id: 'venues', label: 'Lecture Venues', icon: 'MapPin', path: '/dashboard/venues' },
      ];
      break;

    case 'admin':
    default:
      items = [
        { id: 'dashboard', label: 'Overview', icon: 'LayoutDashboard', path: '/dashboard/home' },
        { id: 'users', label: 'User Accounts', icon: 'Users', path: '/dashboard/users' },
        { id: 'venues', label: 'Lecture Venues', icon: 'MapPin', path: '/dashboard/venues' },
        { id: 'courses', label: 'Courses & Rosters', icon: 'BookOpen', path: '/dashboard/courses' },
        { id: 'monitor', label: 'Audit & Presence', icon: 'ShieldCheck', path: '/dashboard/monitor' },
      ];
      break;
  }

  return filterByFlags(items);
};

export default getMenuForRole;
