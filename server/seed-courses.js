/**
 * Seed Script for Courses, Sessions, and Evaluations
 * Run: node server/seed-courses.js
 */
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '.env') });

const connectDB = require('./config/db');
const User = require('./models/User');
const Course = require('./models/Course');
const Session = require('./models/Session');
const Evaluation = require('./models/Evaluation');
const sentimentService = require('./services/sentimentService');

const seedCoursesAndSessions = async () => {
  try {
    await connectDB();
    console.log('Connected to MongoDB for Course/Session seeding...');

    // Find a lecturer or admin
    let lecturer = await User.findOne({ role: 'lecturer' });
    if (!lecturer) {
      lecturer = await User.findOne({ role: 'admin' });
    }

    if (!lecturer) {
      console.error('No lecturer or admin user found to assign courses to. Please run node server/seed.js first.');
      process.exit(1);
    }

    console.log(`Assigning courses to: ${lecturer.name} (${lecturer.email})`);

    // Clean existing courses, sessions, evaluations
    await Course.deleteMany({});
    await Session.deleteMany({});
    await Evaluation.deleteMany({});

    // Create 3 courses with their handled class cohorts (Regular & Weekend)
    const courses = await Course.insertMany([
      {
        code: 'BCSC 307',
        title: 'Software Engineering & System Design',
        department: 'Computer Science',
        classGroup: 'BTech CS 300 Regular',
        lecturer: lecturer._id,
        semester: '2026/2027 Semester 1',
        isActive: true,
      },
      {
        code: 'BCSC 401',
        title: 'Artificial Intelligence & Machine Learning',
        department: 'Computer Science',
        classGroup: 'BTech CS 400 Regular',
        lecturer: lecturer._id,
        semester: '2026/2027 Semester 1',
        isActive: true,
      },
      {
        code: 'BCSC 205',
        title: 'Database Management Systems',
        department: 'Computer Science',
        classGroup: 'HND CS 200 Regular',
        lecturer: lecturer._id,
        semester: '2026/2027 Semester 1',
        isActive: true,
      },
    ]);

    console.log(`Created ${courses.length} courses with cohorts.`);

    // Sample comments with sentiment labels
    const sampleFeedbacks = [
      { comment: 'Excellent lecture! The explanation of architectural patterns was very clear.', ratings: { clarity: 5, engagement: 5, pace: 4, overall: 5 } },
      { comment: 'Great practical examples shown during class. Really helped me understand.', ratings: { clarity: 4, engagement: 5, pace: 4, overall: 5 } },
      { comment: 'The session was okay, but the slides could have more code samples.', ratings: { clarity: 3, engagement: 3, pace: 3, overall: 3 } },
      { comment: 'He was moving way too fast through the database normalization slides. Hard to follow.', ratings: { clarity: 2, engagement: 2, pace: 1, overall: 2 } },
      { comment: 'Audio was not very audible at the back, but the topic was interesting.', ratings: { clarity: 3, engagement: 4, pace: 3, overall: 3 } },
    ];

    // For each course, create sessions tailored to their handled cohorts (Regular & Weekend)
    for (const course of courses) {
      const cohortA = course.classGroup || 'Regular Program';
      const cohortB = course.code === 'BCSC 307' 
        ? 'BTech CS 300 Weekend' 
        : (course.code === 'BCSC 205' ? 'HND CS 200 Weekend' : 'BTech CS 400 Weekend');

      const s1 = await Session.create({
        course: course._id,
        lecturer: lecturer._id,
        title: 'Week 1 — Course Introduction & Syllabus',
        classGroup: cohortA,
        scheduledAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
        isOpen: false,
        closedAt: new Date(Date.now() - 13 * 24 * 60 * 60 * 1000),
      });

      const s2 = await Session.create({
        course: course._id,
        lecturer: lecturer._id,
        title: 'Week 2 — Core Concepts & Architecture',
        classGroup: cohortA,
        scheduledAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        isOpen: true,
      });

      const s3 = await Session.create({
        course: course._id,
        lecturer: lecturer._id,
        title: 'Week 3 — Hands-on Case Studies & Lab',
        classGroup: cohortB,
        scheduledAt: new Date(),
        isOpen: true,
      });

      // Add evaluations for s1 and s2
      for (const item of sampleFeedbacks) {
        const sentiment = sentimentService.analyze(item.comment);
        await Evaluation.create({
          session: s1._id,
          course: course._id,
          lecturer: lecturer._id,
          classGroup: s1.classGroup,
          ratings: item.ratings,
          comment: item.comment,
          sentiment,
        });

        await Evaluation.create({
          session: s2._id,
          course: course._id,
          lecturer: lecturer._id,
          classGroup: s2.classGroup,
          ratings: item.ratings,
          comment: item.comment,
          sentiment,
        });
      }

      console.log(`Created sessions for ${course.code} (${cohortA} and ${cohortB}).`);
    }

    console.log('✅ Course, Session, and Evaluation seed completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Seeding failed:', error);
    process.exit(1);
  }
};

seedCoursesAndSessions();
