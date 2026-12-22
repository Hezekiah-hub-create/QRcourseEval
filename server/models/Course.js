const mongoose = require('mongoose');

/**
 * Course
 *
 * A course a lecturer teaches. Sessions (individual class meetings)
 * are created under a course, and each session gets its own QR code
 * for scoped, anonymous student evaluation.
 */
const courseSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Course code is required'],
      trim: true,
      uppercase: true,
      unique: true,
    },
    title: {
      type: String,
      required: [true, 'Course title is required'],
      trim: true,
    },
    department: {
      type: String,
      default: null,
    },
    classGroup: {
      type: String, // e.g. "BTech CS 300A", "HND CS 200"
      default: '',
    },
    lecturer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Lecturer is required'],
    },
    semester: {
      type: String, // e.g. "2026/2027 Semester 1"
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

courseSchema.index({ lecturer: 1 });
courseSchema.index({ department: 1 });

module.exports = mongoose.model('Course', courseSchema);
