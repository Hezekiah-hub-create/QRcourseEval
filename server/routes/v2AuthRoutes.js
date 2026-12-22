const express = require('express');
const bcrypt = require('bcryptjs');
const dataStore = require('../db/dataStore');
const { getFacultyForDepartment } = require('../config/htuHandbook');
const { protect, requireRole, signAuthToken, sanitizeUser } = require('../middleware/authMiddleware');

const router = express.Router();

const ALLOWED_ROLES = ['student', 'lecturer', 'hod', 'dean_faculty', 'quality_assurance', 'admin'];

// POST /api/auth/login (accepts email or index_or_staff_id + password)
router.post('/login', async (req, res, next) => {
  try {
    const identifier = req.body.email || req.body.identifier || req.body.studentId || '';
    const password = req.body.password || '';

    if (!identifier || !password) {
      return res.status(400).json({ success: false, message: 'Email/ID and password are required.' });
    }

    const user = await dataStore.findUserByEmailOrId(identifier);
    if (!user || !user.is_active) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    const token = signAuthToken(user);
    await dataStore.writeLog({
      actor_id: user.user_id,
      actor_role: user.role,
      action: 'LOGIN',
      target_type: 'auth',
      target_id: user.user_id,
    });

    const safeUser = sanitizeUser(user);
    res.json({
      success: true,
      token,
      user: safeUser,
      data: { token, user: safeUser },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/profile
router.get('/profile', protect, async (req, res) => {
  res.json(req.user);
});

// PUT /api/auth/profile (students CANNOT change department or role!)
router.put('/profile', protect, async (req, res, next) => {
  try {
    const patch = {};
    if (req.body.name || req.body.full_name) patch.full_name = String(req.body.name || req.body.full_name).trim();
    if (req.body.pushToken !== undefined) patch.push_token = req.body.pushToken;
    // Allow stream/class_group update only for admins (students' department/stream remain institutional)
    if (req.user.role === 'admin') {
      if (req.body.stream) patch.stream = req.body.stream;
      if (req.body.classGroup || req.body.class_group) patch.class_group = req.body.classGroup || req.body.class_group;
    }
    const updated = await dataStore.updateUser(req.user.user_id, patch);
    res.json({ success: true, user: sanitizeUser(updated), data: sanitizeUser(updated) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/auth/push-token (compat for Expo push registration — quick 200 so mobile never times out)
router.put('/push-token', protect, async (req, res, next) => {
  try {
    await dataStore.updateUser(req.user.user_id, { push_token: req.body.pushToken || null });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/change-password
router.post('/change-password', protect, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ success: false, message: 'Provide current password and a new password (min 6 chars).' });
    }
    const full = await dataStore.findUserById(req.user.user_id);
    const match = await bcrypt.compare(currentPassword, full.password_hash);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
    }
    const password_hash = await bcrypt.hash(newPassword, 10);
    await dataStore.updateUser(req.user.user_id, { password_hash });
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/logout
router.post('/logout', (_req, res) => {
  res.json({ success: true, message: 'Logged out.' });
});

// GET /api/auth/users — Scoped user directory (ICT/DAA Admin, Planning & QA, Dean of Faculty, HOD)
router.get('/users', protect, requireRole('admin', 'quality_assurance', 'dean_faculty', 'hod'), async (req, res, next) => {
  try {
    const roleFilter = req.query.role || undefined;
    let list = await dataStore.listUsers({ role: roleFilter });

    if (req.user.role === 'hod') {
      list = list.filter((u) => u.department === req.user.department || u.role === 'lecturer');
    } else if (req.user.role === 'dean_faculty') {
      list = list.filter((u) => (u.faculty || getFacultyForDepartment(u.department)) === req.user.faculty || u.role === 'lecturer');
    }

    res.json({
      success: true,
      data: list.map(sanitizeUser),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/users — ICT & Academic Affairs (SRIS) Admin provisions staff or student accounts
router.post('/users', protect, requireRole('admin'), async (req, res, next) => {
  try {
    const {
      full_name,
      index_or_staff_id,
      email,
      password,
      role = 'student',
      faculty = null,
      department = null,
      stream = 'Regular',
      class_group,
    } = req.body;

    if (!full_name || !index_or_staff_id) {
      return res.status(400).json({ success: false, message: 'Full name and Staff/Index ID are required.' });
    }
    if (!ALLOWED_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        message: `Role must be one of: ${ALLOWED_ROLES.join(', ')}.`,
      });
    }

    const cleanId = String(index_or_staff_id).trim();
    const resolvedEmail =
      email && String(email).trim()
        ? String(email).trim().toLowerCase()
        : `${cleanId.toLowerCase()}@htu.edu.gh`;

    const rawPw = password && String(password).length >= 6 ? String(password) : 'Password@123';
    const password_hash = await bcrypt.hash(rawPw, 10);

    const isStudent = role === 'student';
    const isCentralOrLecturer = ['admin', 'quality_assurance', 'lecturer'].includes(role);
    const isDean = role === 'dean_faculty';

    let resolvedFaculty = null;
    let resolvedDept = null;
    if (isDean) {
      if (!faculty || !String(faculty).trim()) {
        return res.status(400).json({ success: false, message: 'Please select a Faculty for the Dean account.' });
      }
      resolvedFaculty = String(faculty).trim();
      resolvedDept = null;
    } else if (!isCentralOrLecturer) {
      if (!department || !String(department).trim()) {
        return res.status(400).json({ success: false, message: 'Please select a Department for this account.' });
      }
      resolvedDept = String(department).trim();
      resolvedFaculty = faculty && String(faculty).trim() ? String(faculty).trim() : getFacultyForDepartment(resolvedDept);
    }

    const chosenStream = isStudent ? (stream === 'Weekend' ? 'Weekend' : 'Regular') : null;
    const chosenGroup = isStudent ? (class_group || `${resolvedDept} 400 ${chosenStream}`) : null;

    const created = await dataStore.createUser({
      email: resolvedEmail,
      index_or_staff_id: cleanId,
      full_name,
      password_hash,
      role,
      faculty: resolvedFaculty,
      department: resolvedDept,
      stream: chosenStream,
      class_group: chosenGroup,
    });

    // Automatically enrol new students in matching courses for their department, stream & cohort
    let autoEnrolled = [];
    if (isStudent) {
      const norm = (v) => String(v || '').trim().toLowerCase();
      const extractLevel = (str) => {
        const m = String(str || '').match(/\b([1-6]00)\b/);
        return m ? m[1] : null;
      };
      const studentLevel = extractLevel(chosenGroup);
      const allCourses = await dataStore.listCourses();
      const matchingCourses = allCourses.filter((c) => {
        if (norm(c.department) !== norm(resolvedDept)) return false;
        if (norm(c.stream) !== norm(chosenStream)) return false;
        if (norm(c.class_group) === norm(chosenGroup)) return true;
        const courseLevel = extractLevel(c.class_group) || extractLevel(c.code);
        return Boolean(studentLevel && courseLevel && studentLevel === courseLevel);
      });
      await Promise.all(
        matchingCourses.map((c) => dataStore.enrolStudent(c.course_id, created.user_id))
      );
      autoEnrolled = matchingCourses.map((c) => c.code);
    }

    await dataStore.writeLog({
      actor_id: req.user.user_id,
      actor_role: req.user.role,
      action: `CREATE_USER_${role.toUpperCase()}`,
      target_type: 'user',
      target_id: created.user_id,
    });

    res.status(201).json({
      success: true,
      data: sanitizeUser(created),
      meta: isStudent
        ? { auto_enrolled_count: autoEnrolled.length, auto_enrolled_courses: autoEnrolled }
        : undefined,
    });
  } catch (err) {
    if (err.code === '23505' || err.statusCode === 409) {
      return res.status(409).json({ success: false, message: 'A user with that Email or Staff/Index ID already exists.' });
    }
    next(err);
  }
});

// PATCH /api/auth/users/:userId/status — ICT/DAA Admin activates or deactivates an account
router.patch('/users/:userId/status', protect, requireRole('admin'), async (req, res, next) => {
  try {
    if (req.params.userId === req.user.user_id) {
      return res.status(400).json({ success: false, message: 'You cannot deactivate your own administrator account.' });
    }
    const existing = await dataStore.findUserById(req.params.userId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }
    const nextStatus = req.body.is_active !== undefined ? Boolean(req.body.is_active) : !existing.is_active;
    const updated = await dataStore.updateUser(req.params.userId, { is_active: nextStatus });

    await dataStore.writeLog({
      actor_id: req.user.user_id,
      actor_role: req.user.role,
      action: nextStatus ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
      target_type: 'user',
      target_id: updated.user_id,
    });

    res.json({ success: true, data: sanitizeUser(updated) });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/demo-accounts (only exposed in non-production memory demo mode to speed up supervisor demos)
router.get('/demo-accounts', (_req, res) => {
  if (dataStore.mode !== 'memory') {
    return res.json({ success: true, data: [] });
  }
  res.json({
    success: true,
    data: [
      { label: 'Course Lecturer (Dr. Kwame Asante)', email: 'lecturer@htu.edu.gh', password: 'Password@123', role: 'lecturer' },
      { label: 'HOD Computer Science', email: 'hod.cs@htu.edu.gh', password: 'Password@123', role: 'hod' },
      { label: 'Dean of FAST', email: 'dean.fast@htu.edu.gh', password: 'Password@123', role: 'dean_faculty' },
      { label: 'Planning & Quality Assurance', email: 'qa@htu.edu.gh', password: 'Password@123', role: 'quality_assurance' },
      { label: 'ICT & DAA Admin (SRIS)', email: 'admin@htu.edu.gh', password: 'Password@123', role: 'admin' },
      { label: 'Student (Regular CS 400)', email: '0322080011@htu.edu.gh', password: 'Password@123', role: 'student' },
      { label: 'Student (Weekend CS 400)', email: '0322080091@htu.edu.gh', password: 'Password@123', role: 'student' },
    ],
  });
});

module.exports = router;
