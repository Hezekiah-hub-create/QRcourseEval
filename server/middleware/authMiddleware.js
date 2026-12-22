const jwt = require('jsonwebtoken');
const dataStore = require('../db/dataStore');
const { getFacultyForDepartment } = require('../config/htuHandbook');

const JWT_SECRET = process.env.JWT_SECRET || 'htu-bcsc011-jwt-dev-secret-change-in-production';

function signAuthToken(user) {
  return jwt.sign(
    {
      id: user.user_id,
      role: user.role,
      department: user.department || null,
      faculty: user.faculty || getFacultyForDepartment(user.department) || null,
    },
    JWT_SECRET,
    { expiresIn: '12h' }
  );
}

function sanitizeUser(u) {
  if (!u) return null;
  const dept = u.department || null;
  const fac = u.faculty || getFacultyForDepartment(dept) || null;
  return {
    id: u.user_id,
    _id: u.user_id,
    user_id: u.user_id,
    name: u.full_name,
    full_name: u.full_name,
    email: u.email,
    index_or_staff_id: u.index_or_staff_id,
    studentId: u.index_or_staff_id,
    role: u.role,
    department: dept,
    faculty: fac,
    stream: u.stream,
    classGroup: u.class_group,
    class_group: u.class_group,
    is_active: u.is_active,
    created_at: u.created_at,
  };
}

async function protect(req, res, next) {
  try {
    let token = null;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.query && req.query.token) {
      // Allows EventSource SSE connections to authenticate cleanly
      token = String(req.query.token);
    }

    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await dataStore.findUserById(decoded.id);
    if (!user || !user.is_active) {
      return res.status(401).json({ success: false, message: 'Account not found or inactive.' });
    }

    req.user = sanitizeUser(user);
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired authentication token.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required role: ${allowedRoles.join(', ')}.`,
      });
    }
    next();
  };
}

module.exports = { protect, requireRole, signAuthToken, sanitizeUser, JWT_SECRET };
