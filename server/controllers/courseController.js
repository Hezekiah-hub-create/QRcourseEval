/**
 * Course Controller
 *
 * Lecturers create and manage their own courses. HOD/admin can see
 * and manage courses across a department / the whole institution.
 */

const Course = require('../models/Course');

// ── Helper: role-based visibility, mirrors feedbackController's pattern ──
const buildRoleFilter = (user) => {
  switch (user.role) {
    case 'lecturer':
      return { lecturer: user._id };
    case 'hod':
      return { department: user.department || null };
    case 'admin':
      return {};
    default:
      return { lecturer: user._id };
  }
};

// @desc    Create a course
// @route   POST /api/courses
// @access  lecturer, hod, admin
const createCourse = async (req, res, next) => {
  try {
    const { code, title, department, semester, classGroup } = req.body;

    if (!code || !title) {
      return res.status(400).json({ success: false, message: 'Course code and title are required' });
    }

    const course = await Course.create({
      code,
      title,
      department: department || req.user.department || null,
      semester: semester || null,
      classGroup: classGroup || '',
      lecturer: req.user.role === 'lecturer' ? req.user._id : req.body.lecturer || req.user._id,
    });

    res.status(201).json({ success: true, data: course });
  } catch (error) {
    next(error);
  }
};

// @desc    Get courses visible to the current user
// @route   GET /api/courses
// @access  lecturer, hod, admin
const getCourses = async (req, res, next) => {
  try {
    const filter = buildRoleFilter(req.user);
    const courses = await Course.find(filter)
      .populate('lecturer', 'name email')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: courses.length, data: courses });
  } catch (error) {
    next(error);
  }
};

// @desc    Get a single course
// @route   GET /api/courses/:id
// @access  lecturer (own), hod, admin
const getCourseById = async (req, res, next) => {
  try {
    const course = await Course.findById(req.params.id).populate('lecturer', 'name email');

    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    res.json({ success: true, data: course });
  } catch (error) {
    next(error);
  }
};

// @desc    Update a course
// @route   PUT /api/courses/:id
// @access  lecturer (own), hod, admin
const updateCourse = async (req, res, next) => {
  try {
    const course = await Course.findById(req.params.id);

    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    if (req.user.role === 'lecturer' && String(course.lecturer) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'You can only edit your own courses' });
    }

    const { code, title, department, semester, classGroup, isActive } = req.body;
    if (code !== undefined) course.code = code;
    if (title !== undefined) course.title = title;
    if (department !== undefined) course.department = department;
    if (semester !== undefined) course.semester = semester;
    if (classGroup !== undefined) course.classGroup = classGroup;
    if (isActive !== undefined) course.isActive = isActive;

    await course.save();
    res.json({ success: true, data: course });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a course
// @route   DELETE /api/courses/:id
// @access  hod, admin
const deleteCourse = async (req, res, next) => {
  try {
    const course = await Course.findById(req.params.id);

    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    await course.deleteOne();
    res.json({ success: true, message: 'Course deleted' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createCourse,
  getCourses,
  getCourseById,
  updateCourse,
  deleteCourse,
};
