const express = require('express');
const dataStore = require('../db/dataStore');
const analyticsEngine = require('../services/analyticsEngine');
const {
  HTU_FACULTIES,
  HTU_DEPARTMENTS,
  HTU_CAMPUS_BUILDINGS,
  HTU_STREAMS,
  HTU_SEMESTERS,
  HTU_ATTENDANCE_POLICY,
  HTU_ACADEMIC_CHAIN,
  getFacultyForDepartment,
  validateCourseCode,
} = require('../config/htuHandbook');
const { protect, requireRole, sanitizeUser } = require('../middleware/authMiddleware');

const router = express.Router();

// GET /api/courses/handbook-meta — Official HTU divisions, departments, venues, streams, policy & academic chain
// Note: MUST stay above GET /:courseId so Express does not treat 'handbook-meta' as a courseId.
router.get('/handbook-meta', protect, (_req, res) => {
  res.json({
    success: true,
    data: {
      faculties: HTU_FACULTIES,
      departments: HTU_DEPARTMENTS,
      buildings: HTU_CAMPUS_BUILDINGS,
      streams: HTU_STREAMS,
      semesters: HTU_SEMESTERS,
      attendancePolicy: HTU_ATTENDANCE_POLICY,
      academicChain: HTU_ACADEMIC_CHAIN,
    },
  });
});

// GET /api/courses/lecturers — All active lecturers (lecturers can teach across any HTU department/faculty)
router.get('/lecturers', protect, requireRole('hod', 'dean_faculty', 'quality_assurance', 'admin', 'lecturer'), async (_req, res, next) => {
  try {
    const lecturers = (await dataStore.listUsers({ role: 'lecturer' })).filter((u) => u.is_active);
    res.json({ success: true, data: lecturers.map(sanitizeUser) });
  } catch (err) {
    next(err);
  }
});

// GET /api/courses — Scoped down the HTU Academic Chain
router.get('/', protect, async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === 'lecturer') filter.lecturerId = req.user.user_id;
    if (req.user.role === 'student') filter.studentId = req.user.user_id;
    let courses = await dataStore.listCourses(filter);
    if (req.user.role === 'hod') {
      courses = courses.filter((c) => c.department === req.user.department);
    } else if (req.user.role === 'dean_faculty') {
      courses = courses.filter((c) => (c.faculty || getFacultyForDepartment(c.department)) === req.user.faculty);
    }
    res.json({ success: true, data: courses });
  } catch (err) {
    next(err);
  }
});

// POST /api/courses — Head of Department (HOD) creates departmental courses and assigns a Lecturer
router.post('/', protect, requireRole('hod'), async (req, res, next) => {
  try {
    const { code, title, department, stream, class_group, classGroup, semester, lecturer_id } = req.body;
    if (!code || !title) {
      return res.status(400).json({ success: false, message: 'Course code and title are required.' });
    }
    const chosenStream = stream === 'Weekend' ? 'Weekend' : 'Regular';
    const chosenSemester = semester || '2026/2027 Sem 1';
    const codeCheck = validateCourseCode(code, chosenSemester);
    if (!codeCheck.validFormat || (!codeCheck.matchesSemester && !req.body.allowOverride)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_COURSE_CODE',
        message: codeCheck.message,
        validation: codeCheck,
      });
    }

    // Resolve assigned lecturer (any active lecturer can be assigned to any department's course)
    let assignedLecturerId = lecturer_id;
    if (assignedLecturerId) {
      const lect = await dataStore.findUserById(assignedLecturerId);
      if (!lect || lect.role !== 'lecturer') {
        return res.status(400).json({ success: false, message: 'Assigned user must hold the Lecturer role.' });
      }
    } else {
      const activeLecturers = (await dataStore.listUsers({ role: 'lecturer' })).filter((u) => u.is_active);
      if (!activeLecturers.length) {
        return res.status(400).json({ success: false, message: 'Please select an active Lecturer to assign to this course.' });
      }
      assignedLecturerId = activeLecturers[0].user_id;
    }

    const targetDept = req.user.department || department;
    if (!targetDept) {
      return res.status(400).json({ success: false, message: 'Department is required to create a course.' });
    }
    const course = await dataStore.createCourse({
      code: codeCheck.normalizedCode,
      title,
      department: targetDept,
      stream: chosenStream,
      class_group: class_group || classGroup || `${targetDept} 400 ${chosenStream}`,
      semester: chosenSemester,
      lecturer_id: assignedLecturerId,
    });

    // Automatically enrol matching active students (same department, stream & class group / level)
    const norm = (v) => String(v || '').trim().toLowerCase();
    const extractLevel = (str) => {
      const m = String(str || '').match(/\b([1-6]00)\b/);
      return m ? m[1] : null;
    };
    const courseLevel = extractLevel(course.class_group) || extractLevel(course.code);
    const activeStudents = (await dataStore.listUsers({ role: 'student' })).filter((u) => u.is_active);
    const matchingStudents = activeStudents.filter((s) => {
      if (norm(s.department) !== norm(targetDept)) return false;
      if (norm(s.stream) !== norm(chosenStream)) return false;
      if (norm(s.class_group) === norm(course.class_group)) return true;
      const studentLevel = extractLevel(s.class_group);
      return Boolean(courseLevel && studentLevel && courseLevel === studentLevel);
    });
    await Promise.all(
      matchingStudents.map((s) => dataStore.enrolStudent(course.course_id, s.user_id))
    );

    await dataStore.writeLog({
      actor_id: req.user.user_id,
      actor_role: req.user.role,
      action: 'CREATE_COURSE',
      target_type: 'course',
      target_id: course.course_id,
    });
    res.status(201).json({
      success: true,
      data: { ...course, enrolled_count: matchingStudents.length },
      meta: { auto_enrolled_count: matchingStudents.length },
    });
  } catch (err) {
    next(err);
  }
});

const sameUnit = (a, b) =>
  Boolean(a && b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase());

// GET /api/courses/:courseId
router.get('/:courseId', protect, async (req, res, next) => {
  try {
    const course = await dataStore.getCourseById(req.params.courseId);
    if (!course) return res.status(404).json({ success: false, message: 'Course not found.' });
    if (req.user.role === 'hod' && !sameUnit(course.department, req.user.department)) {
      return res.status(403).json({ success: false, message: 'Access restricted to courses in your department.' });
    }
    if (
      req.user.role === 'dean_faculty' &&
      !sameUnit(course.faculty || getFacultyForDepartment(course.department), req.user.faculty)
    ) {
      return res.status(403).json({ success: false, message: 'Access restricted to courses in your faculty.' });
    }
    res.json({ success: true, data: course });
  } catch (err) {
    next(err);
  }
});

// GET /api/courses/:courseId/roster
router.get('/:courseId/roster', protect, requireRole('admin', 'hod', 'dean_faculty', 'quality_assurance', 'lecturer'), async (req, res, next) => {
  try {
    const course = await dataStore.getCourseById(req.params.courseId);
    if (!course) return res.status(404).json({ success: false, message: 'Course not found.' });
    if (req.user.role === 'hod' && !sameUnit(course.department, req.user.department)) {
      return res.status(403).json({ success: false, message: 'Access restricted to rosters in your department.' });
    }
    if (
      req.user.role === 'dean_faculty' &&
      !sameUnit(course.faculty || getFacultyForDepartment(course.department), req.user.faculty)
    ) {
      return res.status(403).json({ success: false, message: 'Access restricted to rosters in your faculty.' });
    }
    const compliance = await analyticsEngine.computeCourseAttendanceCompliance(req.params.courseId);
    res.json({
      success: true,
      data: compliance.students,
      meta: {
        held_sessions: compliance.held_sessions,
        teaching_weeks: compliance.teaching_weeks,
        max_missed_weeks: compliance.max_missed_weeks,
        counts: compliance.counts,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/courses/:courseId/enrol — Head of Department (HOD) manages departmental course rosters
router.post('/:courseId/enrol', protect, requireRole('hod'), async (req, res, next) => {
  try {
    const course = await dataStore.getCourseById(req.params.courseId);
    if (!course) return res.status(404).json({ success: false, message: 'Course not found.' });
    if (!sameUnit(course.department, req.user.department)) {
      return res.status(403).json({ success: false, message: 'You may only enrol students in courses belonging to your department.' });
    }
    const { studentId, emailOrIndex } = req.body;
    let student = null;
    if (studentId) {
      student = await dataStore.findUserById(studentId);
    } else if (emailOrIndex) {
      student = await dataStore.findUserByEmailOrId(emailOrIndex);
    } else {
      return res.status(400).json({ success: false, message: 'Provide studentId or emailOrIndex.' });
    }
    if (!student || student.role !== 'student') {
      return res.status(404).json({ success: false, message: 'Student account not found.' });
    }
    if (student.stream && course.stream && !sameUnit(student.stream, course.stream)) {
      return res.status(400).json({
        success: false,
        code: 'STREAM_MISMATCH',
        message: `Cannot enrol a ${student.stream} student in a ${course.stream} course (${course.code}).`,
      });
    }
    await dataStore.enrolStudent(req.params.courseId, student.user_id);
    const compliance = await analyticsEngine.computeCourseAttendanceCompliance(req.params.courseId);
    res.json({
      success: true,
      data: compliance ? compliance.students : [],
      meta: compliance
        ? {
            held_sessions: compliance.held_sessions,
            teaching_weeks: compliance.teaching_weeks,
            max_missed_weeks: compliance.max_missed_weeks,
            counts: compliance.counts,
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
