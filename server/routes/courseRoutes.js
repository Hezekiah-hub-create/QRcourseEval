const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const {
  createCourse,
  getCourses,
  getCourseById,
  updateCourse,
  deleteCourse,
} = require('../controllers/courseController');

const CAN_MANAGE = ['lecturer', 'hod', 'admin'];

// @route   POST /api/courses
router.post('/', protect, authorize(...CAN_MANAGE), createCourse);

// @route   GET /api/courses
router.get('/', protect, authorize(...CAN_MANAGE), getCourses);

// @route   GET /api/courses/:id
router.get('/:id', protect, authorize(...CAN_MANAGE), getCourseById);

// @route   PUT /api/courses/:id
router.put('/:id', protect, authorize(...CAN_MANAGE), updateCourse);

// @route   DELETE /api/courses/:id
router.delete('/:id', protect, authorize('hod', 'admin'), deleteCourse);

module.exports = router;
