const mongoose = require('mongoose');
const crypto = require('crypto');

/**
 * Session
 *
 * One class meeting under a course. Each session carries a unique
 * qrToken — the thing actually encoded in the QR code a lecturer
 * displays in class. Students scan it to reach a public, no-login
 * evaluation form scoped to exactly that session.
 */
const sessionSchema = new mongoose.Schema(
  {
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
    },
    lecturer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String, // e.g. "Week 4 — Normalization"
      trim: true,
      default: '',
    },
    classGroup: {
      type: String, // e.g. "BTech CS 300A"
      trim: true,
      default: '',
    },
    qrToken: {
      type: String,
      required: true,
      unique: true,
      default: () => crypto.randomBytes(8).toString('hex'),
    },
    scheduledAt: {
      type: Date,
      default: Date.now,
    },
    isOpen: {
      // Lecturer can close a session to stop accepting new evaluations
      type: Boolean,
      default: true,
    },
    closedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

sessionSchema.index({ course: 1, scheduledAt: -1 });
sessionSchema.index({ lecturer: 1 });

module.exports = mongoose.model('Session', sessionSchema);
