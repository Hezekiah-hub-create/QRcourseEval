const mongoose = require('mongoose');

const SENTIMENT_LABELS = ['positive', 'neutral', 'negative'];

/**
 * Evaluation
 *
 * One student's anonymous evaluation of a single session, submitted
 * via the QR-code-scoped public form (no auth — nothing identifies
 * the student). `course` and `lecturer` are denormalized from the
 * session at submission time purely so trend queries (by course, by
 * lecturer, over time) don't need a populate() join on every read.
 */
const evaluationSchema = new mongoose.Schema(
  {
    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Session',
      required: true,
    },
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
    classGroup: {
      type: String,
      default: '',
    },

    ratings: {
      clarity: { type: Number, min: 1, max: 5, required: true },
      engagement: { type: Number, min: 1, max: 5, required: true },
      pace: { type: Number, min: 1, max: 5, required: true },
      overall: { type: Number, min: 1, max: 5, required: true },
    },

    comment: {
      type: String,
      trim: true,
      maxlength: [1000, 'Comment cannot exceed 1000 characters'],
      default: '',
    },

    sentiment: {
      // compound score from VADER, roughly -1 (very negative) to 1 (very positive)
      score: { type: Number, default: 0 },
      label: { type: String, enum: SENTIMENT_LABELS, default: 'neutral' },
    },
  },
  { timestamps: true }
);

evaluationSchema.index({ session: 1 });
evaluationSchema.index({ course: 1, createdAt: -1 });
evaluationSchema.index({ lecturer: 1, createdAt: -1 });

evaluationSchema.statics.SENTIMENT_LABELS = SENTIMENT_LABELS;

module.exports = mongoose.model('Evaluation', evaluationSchema);
