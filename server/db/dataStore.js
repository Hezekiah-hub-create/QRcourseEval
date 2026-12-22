const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { getFacultyForDepartment } = require('../config/htuHandbook');

/**
 * Unified Data Store — Supabase (PostgreSQL via node-postgres `pg`)
 * with automatic In-Memory HTU Demo Mode when DATABASE_URL is not yet configured.
 *
 * Implements all 11 normalised tables from Figure 3.5 and enforces the Act 843
 * privacy boundary between identified operational tables and anonymous feedback tables.
 */

const uuid = () => crypto.randomUUID();

class DataStore {
  constructor() {
    this.mode = 'memory';
    this.pool = null;
    this.mem = null;
  }

  async init() {
    const dbUrl = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
    if (dbUrl) {
      try {
        const { Pool } = require('pg');
        this.pool = new Pool({
          connectionString: dbUrl,
          ssl: { rejectUnauthorized: false },
        });
        await this.pool.query('SELECT 1');
        this.mode = 'postgres';
        console.log('[DB] Connected to Supabase (PostgreSQL) via SSL/TLS.');
        return;
      } catch (err) {
        console.warn(`[DB] Supabase PostgreSQL unavailable (${err.message}). Falling back to HTU In-Memory Demo Mode.`);
        this.pool = null;
      }
    }

    this.mode = 'memory';
    this._seedMemory();
    console.log('[DB] Running in HTU In-Memory Demo Mode (set DATABASE_URL in server/.env to switch to Supabase PostgreSQL).');
  }

  _seedMemory() {
    const pwHash = bcrypt.hashSync('Password@123', 10);

    // Users (HTU Department of Computer Science — Regular & Weekend)
    const adminId = '11111111-1111-4111-8111-111111111101';
    const hodId = '11111111-1111-4111-8111-111111111102';
    const qaId = '11111111-1111-4111-8111-111111111103';
    const lect1Id = '11111111-1111-4111-8111-111111111104';
    const lect2Id = '11111111-1111-4111-8111-111111111105';
    const deanFastId = '11111111-1111-4111-8111-111111111106';
    const deanFoeId = '11111111-1111-4111-8111-111111111107';
    const hodEeeId = '11111111-1111-4111-8111-111111111108';

    const stu1Id = '22222222-2222-4222-8222-222222222201';
    const stu2Id = '22222222-2222-4222-8222-222222222202';
    const stu3Id = '22222222-2222-4222-8222-222222222203';
    const stu4Id = '22222222-2222-4222-8222-222222222204';
    const stu5Id = '22222222-2222-4222-8222-222222222205';
    const stu6Id = '22222222-2222-4222-8222-222222222206';
    const stu7Id = '22222222-2222-4222-8222-222222222207';
    const stu8Id = '22222222-2222-4222-8222-222222222208';

    const users = [
      // Central Staff: NO faculty and NO department assigned
      { user_id: adminId, email: 'admin@htu.edu.gh', index_or_staff_id: 'HTU-ADM-001', full_name: 'ICT & Academic Affairs Admin (SRIS)', password_hash: pwHash, role: 'admin', faculty: null, department: null, stream: null, class_group: null, is_active: true, created_at: new Date().toISOString() },
      { user_id: qaId, email: 'qa@htu.edu.gh', index_or_staff_id: 'HTU-QA-001', full_name: 'Mrs. Akosua Boateng (Planning & Quality Assurance)', password_hash: pwHash, role: 'quality_assurance', faculty: null, department: null, stream: null, class_group: null, is_active: true, created_at: new Date().toISOString() },
      // Deans of Faculty: assigned to Faculty ONLY (department = null)
      { user_id: deanFastId, email: 'dean.fast@htu.edu.gh', index_or_staff_id: 'HTU-DEAN-001', full_name: 'Prof. David K. Mensah (Dean, FAST)', password_hash: pwHash, role: 'dean_faculty', faculty: 'Faculty of Applied Sciences and Technology', department: null, stream: null, class_group: null, is_active: true, created_at: new Date().toISOString() },
      { user_id: deanFoeId, email: 'dean.foe@htu.edu.gh', index_or_staff_id: 'HTU-DEAN-002', full_name: 'Prof. George T. Kofi (Dean, Faculty of Engineering)', password_hash: pwHash, role: 'dean_faculty', faculty: 'Faculty of Engineering', department: null, stream: null, class_group: null, is_active: true, created_at: new Date().toISOString() },
      // Heads of Department: assigned to their Department (and its parent Faculty)
      { user_id: hodId, email: 'hod.cs@htu.edu.gh', index_or_staff_id: 'HTU-HOD-001', full_name: 'Dr. Emmanuel Mensah (HOD, Computer Science)', password_hash: pwHash, role: 'hod', faculty: 'Faculty of Applied Sciences and Technology', department: 'Computer Science', stream: null, class_group: null, is_active: true, created_at: new Date().toISOString() },
      { user_id: hodEeeId, email: 'hod.eee@htu.edu.gh', index_or_staff_id: 'HTU-HOD-002', full_name: 'Dr. Isaac Boateng (HOD, Electrical/Electronic Engineering)', password_hash: pwHash, role: 'hod', faculty: 'Faculty of Engineering', department: 'Electrical/Electronic Engineering', stream: null, class_group: null, is_active: true, created_at: new Date().toISOString() },
      // Lecturers: no fixed faculty/department (can be assigned to courses across any department)
      { user_id: lect1Id, email: 'lecturer@htu.edu.gh', index_or_staff_id: 'HTU-LEC-014', full_name: 'Dr. Kwame Asante', password_hash: pwHash, role: 'lecturer', faculty: null, department: null, stream: null, class_group: null, is_active: true, created_at: new Date().toISOString() },
      { user_id: lect2Id, email: 'lecturer2@htu.edu.gh', index_or_staff_id: 'HTU-LEC-022', full_name: 'Mr. Samuel Agbeko', password_hash: pwHash, role: 'lecturer', faculty: null, department: null, stream: null, class_group: null, is_active: true, created_at: new Date().toISOString() },
      // Students across multiple HTU faculties
      { user_id: stu1Id, email: '0322080011@htu.edu.gh', index_or_staff_id: '0322080011', full_name: 'Hezekiah Tounou', password_hash: pwHash, role: 'student', faculty: 'Faculty of Applied Sciences and Technology', department: 'Computer Science', stream: 'Regular', class_group: 'BTech CS 400 Regular', is_active: true, created_at: new Date().toISOString() },
      { user_id: stu2Id, email: '0322080012@htu.edu.gh', index_or_staff_id: '0322080012', full_name: 'Ama Koranteng', password_hash: pwHash, role: 'student', faculty: 'Faculty of Applied Sciences and Technology', department: 'Computer Science', stream: 'Regular', class_group: 'BTech CS 400 Regular', is_active: true, created_at: new Date().toISOString() },
      { user_id: stu3Id, email: '0322080013@htu.edu.gh', index_or_staff_id: '0322080013', full_name: 'Kofi Dzakpasu', password_hash: pwHash, role: 'student', faculty: 'Faculty of Applied Sciences and Technology', department: 'Computer Science', stream: 'Regular', class_group: 'BTech CS 400 Regular', is_active: true, created_at: new Date().toISOString() },
      { user_id: stu4Id, email: '0322080014@htu.edu.gh', index_or_staff_id: '0322080014', full_name: 'Selorm Worlanyo', password_hash: pwHash, role: 'student', faculty: 'Faculty of Applied Sciences and Technology', department: 'Computer Science', stream: 'Regular', class_group: 'BTech CS 400 Regular', is_active: true, created_at: new Date().toISOString() },
      { user_id: stu5Id, email: '0322080091@htu.edu.gh', index_or_staff_id: '0322080091', full_name: 'Doris Adjei', password_hash: pwHash, role: 'student', faculty: 'Faculty of Applied Sciences and Technology', department: 'Computer Science', stream: 'Weekend', class_group: 'BTech CS 400 Weekend', is_active: true, created_at: new Date().toISOString() },
      { user_id: stu6Id, email: '0322050044@htu.edu.gh', index_or_staff_id: '0322050044', full_name: 'Yaw Mensah', password_hash: pwHash, role: 'student', faculty: 'Faculty of Engineering', department: 'Electrical/Electronic Engineering', stream: 'Regular', class_group: 'BTech EEE 400 Regular', is_active: true, created_at: new Date().toISOString() },
      { user_id: stu7Id, email: '0322080015@htu.edu.gh', index_or_staff_id: '0322080015', full_name: 'Abena Osei', password_hash: pwHash, role: 'student', faculty: 'Faculty of Applied Sciences and Technology', department: 'Computer Science', stream: 'Regular', class_group: 'BTech CS 400 Regular', is_active: true, created_at: new Date().toISOString() },
      { user_id: stu8Id, email: '0322060021@htu.edu.gh', index_or_staff_id: '0322060021', full_name: 'Efua Arthur', password_hash: pwHash, role: 'student', faculty: 'HTU Business School', department: 'Management Sciences', stream: 'Regular', class_group: 'BTech Management 400 Regular', is_active: true, created_at: new Date().toISOString() },
    ];

    // HTU Official Campus Venues (Handbook p. 3)
    const v1Id = '33333333-3333-4333-8333-333333333301';
    const v2Id = '33333333-3333-4333-8333-333333333302';
    const v3Id = '33333333-3333-4333-8333-333333333303';
    const v4Id = '33333333-3333-4333-8333-333333333304';
    const v5Id = '33333333-3333-4333-8333-333333333305';
    const venues = [
      { venue_id: v1Id, code: 'CS-LAB-1', name: 'Octagon Computer Science Lab 1', building: 'Computer Science Department (Octagon)', latitude: 6.59785, longitude: 0.46482, radius_r: 20, calibrated_at: new Date().toISOString() },
      { venue_id: v2Id, code: 'OCT-A', name: 'Octagon Lecture Hall A', building: 'Computer Science Department (Octagon)', latitude: 6.59840, longitude: 0.46515, radius_r: 25, calibrated_at: new Date().toISOString() },
      { venue_id: v3Id, code: 'ASO-LH-2', name: 'Asogli Block Lecture Hall 2', building: 'Asogli Block', latitude: 6.59730, longitude: 0.46410, radius_r: 20, calibrated_at: new Date().toISOString() },
      { venue_id: v4Id, code: 'AFETI-AUD', name: 'G.M. Afeti Auditorium', building: 'G.M. Afeti Auditorium', latitude: 6.59690, longitude: 0.46560, radius_r: 35, calibrated_at: new Date().toISOString() },
      { venue_id: v5Id, code: 'AFAD-LH-1', name: 'Afadjato Block Lecture Hall 1', building: 'Afadjato Block', latitude: 6.59760, longitude: 0.46445, radius_r: 25, calibrated_at: new Date().toISOString() },
    ];

    // Courses across multiple HTU faculties (odd third digit = First Semester per HTU Handbook Reg. 40)
    const c1Id = '44444444-4444-4444-8444-444444444401';
    const c2Id = '44444444-4444-4444-8444-444444444402';
    const c3Id = '44444444-4444-4444-8444-444444444403';
    const c4Id = '44444444-4444-4444-8444-444444444404';
    const c5Id = '44444444-4444-4444-8444-444444444405';
    const courses = [
      { course_id: c1Id, code: 'BCSC 401', title: 'Software Engineering & System Design', department: 'Computer Science', stream: 'Regular', class_group: 'BTech CS 400 Regular', semester: '2026/2027 Sem 1', lecturer_id: lect1Id, created_at: new Date().toISOString() },
      { course_id: c2Id, code: 'BCSC 405', title: 'Database Systems & Cloud Architecture', department: 'Computer Science', stream: 'Weekend', class_group: 'BTech CS 400 Weekend', semester: '2026/2027 Sem 1', lecturer_id: lect1Id, created_at: new Date().toISOString() },
      { course_id: c3Id, code: 'BCSC 403', title: 'Human-Computer Interaction', department: 'Computer Science', stream: 'Regular', class_group: 'BTech CS 400 Regular', semester: '2026/2027 Sem 1', lecturer_id: lect2Id, created_at: new Date().toISOString() },
      { course_id: c4Id, code: 'BEEE 401', title: 'Power Systems & Microgrid Protection', department: 'Electrical/Electronic Engineering', stream: 'Regular', class_group: 'BTech EEE 400 Regular', semester: '2026/2027 Sem 1', lecturer_id: lect1Id, created_at: new Date().toISOString() },
      { course_id: c5Id, code: 'BBAS 401', title: 'Strategic Management & Governance', department: 'Management Sciences', stream: 'Regular', class_group: 'BTech Management 400 Regular', semester: '2026/2027 Sem 1', lecturer_id: lect2Id, created_at: new Date().toISOString() },
    ];

    // Course Enrolments
    const course_enrolments = [
      { course_id: c1Id, student_id: stu1Id, enrolled_at: new Date().toISOString() },
      { course_id: c1Id, student_id: stu2Id, enrolled_at: new Date().toISOString() },
      { course_id: c1Id, student_id: stu3Id, enrolled_at: new Date().toISOString() },
      { course_id: c1Id, student_id: stu4Id, enrolled_at: new Date().toISOString() },
      { course_id: c1Id, student_id: stu7Id, enrolled_at: new Date().toISOString() },
      { course_id: c2Id, student_id: stu5Id, enrolled_at: new Date().toISOString() },
      { course_id: c2Id, student_id: stu1Id, enrolled_at: new Date().toISOString() },
      { course_id: c3Id, student_id: stu1Id, enrolled_at: new Date().toISOString() },
      { course_id: c3Id, student_id: stu2Id, enrolled_at: new Date().toISOString() },
      { course_id: c3Id, student_id: stu7Id, enrolled_at: new Date().toISOString() },
      { course_id: c4Id, student_id: stu6Id, enrolled_at: new Date().toISOString() },
      { course_id: c5Id, student_id: stu8Id, enrolled_at: new Date().toISOString() },
    ];

    // Seed realistic sessions: 1 Active In-Person + 1 Active Online + 3 Completed weekly sessions for BCSC 401
    const now = Date.now();
    const s1Id = '55555555-5555-4555-8555-555555555501';
    const s2Id = '55555555-5555-4555-8555-555555555502';
    const s3Id = '55555555-5555-4555-8555-555555555503';
    const s4Id = '55555555-5555-4555-8555-555555555504';
    const s5Id = '55555555-5555-4555-8555-555555555505';
    const sessions = [
      {
        session_id: s1Id,
        course_id: c1Id,
        lecturer_id: lect1Id,
        venue_id: v1Id,
        title: 'Week 4: System Architecture & Database Normalisation',
        delivery_mode: 'in_person',
        meeting_platform: null,
        meeting_url: null,
        scheduled_start: new Date(now - 20 * 60_000).toISOString(),
        scheduled_end: new Date(now + 100 * 60_000).toISOString(),
        status: 'active',
        signing_key_ref: 'key-bcsc401-w4',
        token_interval_sec: 30,
        min_response_threshold: 3,
        lecturer_check_in: new Date(now - 18 * 60_000).toISOString(),
        exception_mode: false,
        exception_by: null,
        created_at: new Date(now - 25 * 60_000).toISOString(),
      },
      {
        session_id: s2Id,
        course_id: c2Id,
        lecturer_id: lect1Id,
        venue_id: null,
        title: 'Week 4 (Weekend Online): PostgreSQL Row-Level Security',
        delivery_mode: 'online',
        meeting_platform: 'Google Meet',
        meeting_url: 'https://meet.google.com/htu-bcsc-405',
        scheduled_start: new Date(now - 10 * 60_000).toISOString(),
        scheduled_end: new Date(now + 110 * 60_000).toISOString(),
        status: 'active',
        signing_key_ref: 'key-bcsc405-w4',
        token_interval_sec: 60,
        min_response_threshold: 3,
        lecturer_check_in: new Date(now - 8 * 60_000).toISOString(),
        exception_mode: false,
        exception_by: null,
        created_at: new Date(now - 15 * 60_000).toISOString(),
      },
      {
        session_id: s3Id,
        course_id: c1Id,
        lecturer_id: lect1Id,
        venue_id: v1Id,
        title: 'Week 3: Requirements Gathering & Use Case Modelling',
        delivery_mode: 'in_person',
        meeting_platform: null,
        meeting_url: null,
        scheduled_start: new Date(now - 7 * 86400_000).toISOString(),
        scheduled_end: new Date(now - 7 * 86400_000 + 7200_000).toISOString(),
        status: 'closed',
        signing_key_ref: 'key-bcsc401-w3',
        token_interval_sec: 30,
        min_response_threshold: 3,
        lecturer_check_in: new Date(now - 7 * 86400_000 + 60_000).toISOString(),
        exception_mode: false,
        exception_by: null,
        created_at: new Date(now - 7 * 86400_000).toISOString(),
      },
      {
        session_id: s5Id,
        course_id: c1Id,
        lecturer_id: lect1Id,
        venue_id: v1Id,
        title: 'Week 2: Agile Methods & Architectural Styles',
        delivery_mode: 'in_person',
        meeting_platform: null,
        meeting_url: null,
        scheduled_start: new Date(now - 14 * 86400_000).toISOString(),
        scheduled_end: new Date(now - 14 * 86400_000 + 7200_000).toISOString(),
        status: 'closed',
        signing_key_ref: 'key-bcsc401-w2',
        token_interval_sec: 30,
        min_response_threshold: 3,
        lecturer_check_in: new Date(now - 14 * 86400_000 + 60_000).toISOString(),
        exception_mode: false,
        exception_by: null,
        created_at: new Date(now - 14 * 86400_000).toISOString(),
      },
      {
        session_id: s4Id,
        course_id: c1Id,
        lecturer_id: lect1Id,
        venue_id: v1Id,
        title: 'Week 1: Software Process Models & Requirements Engineering',
        delivery_mode: 'in_person',
        meeting_platform: null,
        meeting_url: null,
        scheduled_start: new Date(now - 21 * 86400_000).toISOString(),
        scheduled_end: new Date(now - 21 * 86400_000 + 7200_000).toISOString(),
        status: 'closed',
        signing_key_ref: 'key-bcsc401-w1',
        token_interval_sec: 30,
        min_response_threshold: 3,
        lecturer_check_in: new Date(now - 21 * 86400_000 + 60_000).toISOString(),
        exception_mode: false,
        exception_by: null,
        created_at: new Date(now - 21 * 86400_000).toISOString(),
      },
    ];

    const r1Id = '66666666-6666-4666-8666-666666666601';
    const r3Id = '66666666-6666-4666-8666-666666666603';
    const session_rounds = [
      {
        round_id: r1Id,
        session_id: s1Id,
        round_type: 'pulse',
        prompt: 'Mid-lecture check: How well are you following the normalisation examples?',
        status: 'open',
        opened_at: new Date(now - 5 * 60_000).toISOString(),
        closed_at: null,
      },
      {
        round_id: r3Id,
        session_id: s3Id,
        round_type: 'final',
        prompt: 'End-of-lecture evaluation',
        status: 'closed',
        opened_at: new Date(now - 7 * 86400_000 + 5400_000).toISOString(),
        closed_at: new Date(now - 7 * 86400_000 + 7200_000).toISOString(),
      },
    ];

    // Pre-seed attendance on Active Session 1 (showing High / Uncertain / Low priority tiers!)
    const a1Id = '77777777-7777-4777-8777-777777777701';
    const a2Id = '77777777-7777-4777-8777-777777777702';
    const a3Id = '77777777-7777-4777-8777-777777777703';
    const attendance = [
      {
        attendance_id: a1Id,
        session_id: s1Id,
        student_id: stu2Id,
        check_in_method: 'qr_geofence',
        distance_d: 6.4,
        accuracy_u: 8.0,
        proximity_class: 'high',
        initial_status: 'confirmed',
        final_status: 'pending',
        presence_report: 'present',
        checked_in_at: new Date(now - 15 * 60_000).toISOString(),
        confirmed_by: lect1Id,
      },
      {
        attendance_id: a2Id,
        session_id: s1Id,
        student_id: stu3Id,
        check_in_method: 'qr_geofence',
        distance_d: 14.2,
        accuracy_u: 12.5,
        proximity_class: 'uncertain',
        initial_status: 'confirmed',
        final_status: 'pending',
        presence_report: 'present',
        checked_in_at: new Date(now - 14 * 60_000).toISOString(),
        confirmed_by: lect1Id,
      },
      {
        attendance_id: a3Id,
        session_id: s1Id,
        student_id: stu4Id,
        check_in_method: 'qr_geofence',
        distance_d: 68.5,
        accuracy_u: 10.0,
        proximity_class: 'low',
        initial_status: 'pending',
        final_status: 'pending',
        presence_report: null,
        checked_in_at: new Date(now - 12 * 60_000).toISOString(),
        confirmed_by: null,
      },
      // Historical confirmed attendance for BCSC 401 completed weeks (Weeks 1, 2, 3)
      // stu1 (Hezekiah), stu2 (Ama), stu7 (Abena): 3/3 attended (0 missed - Good Standing)
      // stu3 (Kofi): 1/3 attended (2 missed - Warning 2/3 Weeks)
      // stu4 (Selorm): 0/3 attended (3 missed - 3-Week Limit Reached)
      { attendance_id: '77777777-7777-4777-8777-777777777704', session_id: s4Id, student_id: stu1Id, check_in_method: 'qr_geofence', distance_d: 5.2, accuracy_u: 6.0, proximity_class: 'high', initial_status: 'confirmed', final_status: 'confirmed', presence_report: 'present', checked_in_at: new Date(now - 21 * 86400_000 + 180_000).toISOString(), confirmed_by: lect1Id },
      { attendance_id: '77777777-7777-4777-8777-777777777705', session_id: s4Id, student_id: stu2Id, check_in_method: 'qr_geofence', distance_d: 7.4, accuracy_u: 5.5, proximity_class: 'high', initial_status: 'confirmed', final_status: 'confirmed', presence_report: 'present', checked_in_at: new Date(now - 21 * 86400_000 + 240_000).toISOString(), confirmed_by: lect1Id },
      { attendance_id: '77777777-7777-4777-8777-777777777706', session_id: s4Id, student_id: stu7Id, check_in_method: 'qr_geofence', distance_d: 6.8, accuracy_u: 6.2, proximity_class: 'high', initial_status: 'confirmed', final_status: 'confirmed', presence_report: 'present', checked_in_at: new Date(now - 21 * 86400_000 + 300_000).toISOString(), confirmed_by: lect1Id },
      { attendance_id: '77777777-7777-4777-8777-777777777707', session_id: s4Id, student_id: stu3Id, check_in_method: 'qr_geofence', distance_d: 8.1, accuracy_u: 7.0, proximity_class: 'high', initial_status: 'confirmed', final_status: 'confirmed', presence_report: 'present', checked_in_at: new Date(now - 21 * 86400_000 + 360_000).toISOString(), confirmed_by: lect1Id },
      { attendance_id: '77777777-7777-4777-8777-777777777708', session_id: s5Id, student_id: stu1Id, check_in_method: 'qr_geofence', distance_d: 4.9, accuracy_u: 5.8, proximity_class: 'high', initial_status: 'confirmed', final_status: 'confirmed', presence_report: 'present', checked_in_at: new Date(now - 14 * 86400_000 + 180_000).toISOString(), confirmed_by: lect1Id },
      { attendance_id: '77777777-7777-4777-8777-777777777709', session_id: s5Id, student_id: stu2Id, check_in_method: 'qr_geofence', distance_d: 6.3, accuracy_u: 6.0, proximity_class: 'high', initial_status: 'confirmed', final_status: 'confirmed', presence_report: 'present', checked_in_at: new Date(now - 14 * 86400_000 + 240_000).toISOString(), confirmed_by: lect1Id },
      { attendance_id: '77777777-7777-4777-8777-777777777710', session_id: s5Id, student_id: stu7Id, check_in_method: 'qr_geofence', distance_d: 7.0, accuracy_u: 6.5, proximity_class: 'high', initial_status: 'confirmed', final_status: 'confirmed', presence_report: 'present', checked_in_at: new Date(now - 14 * 86400_000 + 300_000).toISOString(), confirmed_by: lect1Id },
      { attendance_id: '77777777-7777-4777-8777-777777777711', session_id: s3Id, student_id: stu1Id, check_in_method: 'qr_geofence', distance_d: 5.6, accuracy_u: 5.4, proximity_class: 'high', initial_status: 'confirmed', final_status: 'confirmed', presence_report: 'present', checked_in_at: new Date(now - 7 * 86400_000 + 180_000).toISOString(), confirmed_by: lect1Id },
      { attendance_id: '77777777-7777-4777-8777-777777777712', session_id: s3Id, student_id: stu2Id, check_in_method: 'qr_geofence', distance_d: 6.1, accuracy_u: 6.0, proximity_class: 'high', initial_status: 'confirmed', final_status: 'confirmed', presence_report: 'present', checked_in_at: new Date(now - 7 * 86400_000 + 240_000).toISOString(), confirmed_by: lect1Id },
      { attendance_id: '77777777-7777-4777-8777-777777777713', session_id: s3Id, student_id: stu7Id, check_in_method: 'qr_geofence', distance_d: 7.8, accuracy_u: 6.1, proximity_class: 'high', initial_status: 'confirmed', final_status: 'confirmed', presence_report: 'present', checked_in_at: new Date(now - 7 * 86400_000 + 300_000).toISOString(), confirmed_by: lect1Id },
    ];

    // Pre-seed 3 historical evaluations on closed Week 3 session so Trends & Analytics shine immediately
    const bucketW3 = new Date(now - 7 * 86400_000 + 6000_000).toISOString();
    const evaluations = [
      {
        eval_id: uuid(),
        session_id: s3Id,
        round_id: r3Id,
        course_id: c1Id,
        lecturer_id: lect1Id,
        delivery_mode: 'in_person',
        round_type: 'final',
        pulse_choice: null,
        clarity: 5,
        engagement: 4,
        pace: 4,
        overall_quality: 5,
        redacted_comment: 'Very clear explanation of use case actors and boundaries. More practical examples would help.',
        vader_score: 0.7269,
        vader_sentiment: 'positive',
        themes: ['Clarity & Understanding', 'Examples & Practicals'],
        time_bucket: bucketW3,
        delivery_latency_ms: 142,
      },
      {
        eval_id: uuid(),
        session_id: s3Id,
        round_id: r3Id,
        course_id: c1Id,
        lecturer_id: lect1Id,
        delivery_mode: 'in_person',
        round_type: 'final',
        pulse_choice: null,
        clarity: 4,
        engagement: 4,
        pace: 3,
        overall_quality: 4,
        redacted_comment: 'Good lecture overall, though the pace towards the end was a bit fast.',
        vader_score: 0.4404,
        vader_sentiment: 'positive',
        themes: ['Teaching Pace'],
        time_bucket: bucketW3,
        delivery_latency_ms: 168,
      },
      {
        eval_id: uuid(),
        session_id: s3Id,
        round_id: r3Id,
        course_id: c1Id,
        lecturer_id: lect1Id,
        delivery_mode: 'in_person',
        round_type: 'final',
        pulse_choice: null,
        clarity: 3,
        engagement: 3,
        pace: 2,
        overall_quality: 3,
        redacted_comment: 'Hard to hear clearly from the back of the lab when the projector fan is running.',
        vader_score: -0.1027,
        vader_sentiment: 'negative',
        themes: ['Clarity & Understanding', 'Audibility & Visuals'],
        time_bucket: bucketW3,
        delivery_latency_ms: 195,
      },
    ];

    this.mem = {
      users,
      venues,
      courses,
      course_enrolments,
      sessions,
      session_rounds,
      attendance,
      round_issuances: [],
      system_logs: [
        {
          log_id: uuid(),
          actor_id: lect1Id,
          actor_role: 'lecturer',
          action: 'LECTURER_CHECK_IN',
          target_type: 'session',
          target_id: s1Id,
          created_at: new Date(now - 18 * 60_000).toISOString(),
        },
      ],
      anonymous_credentials: [],
      evaluations,
    };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // USERS
  // ──────────────────────────────────────────────────────────────────────────
  async findUserByEmailOrId(identifier) {
    const clean = String(identifier || '').trim().toLowerCase();
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        'SELECT * FROM users WHERE LOWER(email) = $1 OR LOWER(index_or_staff_id) = $1 LIMIT 1',
        [clean]
      );
      return rows[0] || null;
    }
    return (
      this.mem.users.find(
        (u) => u.email.toLowerCase() === clean || u.index_or_staff_id.toLowerCase() === clean
      ) || null
    );
  }

  async findUserById(userId) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query('SELECT * FROM users WHERE user_id = $1', [userId]);
      return rows[0] || null;
    }
    return this.mem.users.find((u) => u.user_id === userId) || null;
  }

  async listUsers({ role } = {}) {
    if (this.mode === 'postgres') {
      const { rows } = role
        ? await this.pool.query('SELECT * FROM users WHERE role = $1 ORDER BY full_name', [role])
        : await this.pool.query('SELECT * FROM users ORDER BY role, full_name');
      return rows;
    }
    return this.mem.users.filter((u) => (!role ? true : u.role === role));
  }

  async createUser({ email, index_or_staff_id, full_name, password_hash, role, faculty = null, department = null, stream = null, class_group = null }) {
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanId = String(index_or_staff_id).trim();
    const cleanName = String(full_name).trim();
    const cleanDept = department && String(department).trim() ? String(department).trim() : null;
    const cleanFac =
      faculty && String(faculty).trim()
        ? String(faculty).trim()
        : cleanDept
        ? getFacultyForDepartment(cleanDept)
        : null;

    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        `INSERT INTO users (email, index_or_staff_id, full_name, password_hash, role, faculty, department, stream, class_group, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE) RETURNING *`,
        [cleanEmail, cleanId, cleanName, password_hash, role, cleanFac, cleanDept, stream || null, class_group || null]
      );
      return rows[0];
    }

    const dup = this.mem.users.find(
      (u) => u.email.toLowerCase() === cleanEmail || u.index_or_staff_id.toLowerCase() === cleanId.toLowerCase()
    );
    if (dup) {
      const err = new Error('A user with this email or Staff/Index ID already exists.');
      err.statusCode = 409;
      throw err;
    }

    const created = {
      user_id: uuid(),
      email: cleanEmail,
      index_or_staff_id: cleanId,
      full_name: cleanName,
      password_hash,
      role,
      faculty: cleanFac,
      department: cleanDept,
      stream: stream || null,
      class_group: class_group || null,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    this.mem.users.push(created);
    return created;
  }

  async updateUser(userId, patch) {
    if (this.mode === 'postgres') {
      const allowed = ['full_name', 'stream', 'class_group', 'push_token', 'password_hash', 'is_active'];
      const sets = [];
      const vals = [];
      let idx = 1;
      for (const k of allowed) {
        if (patch[k] !== undefined) {
          sets.push(`${k} = $${idx++}`);
          vals.push(patch[k]);
        }
      }
      if (!sets.length) return this.findUserById(userId);
      vals.push(userId);
      const { rows } = await this.pool.query(
        `UPDATE users SET ${sets.join(', ')} WHERE user_id = $${idx} RETURNING *`,
        vals
      );
      return rows[0] || null;
    }
    const u = this.mem.users.find((x) => x.user_id === userId);
    if (!u) return null;
    for (const k of ['full_name', 'stream', 'class_group', 'push_token', 'password_hash', 'is_active']) {
      if (patch[k] !== undefined) u[k] = patch[k];
    }
    return u;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // VENUES
  // ──────────────────────────────────────────────────────────────────────────
  async listVenues() {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query('SELECT * FROM venues ORDER BY code');
      return rows;
    }
    return [...this.mem.venues].sort((a, b) => a.code.localeCompare(b.code));
  }

  async getVenueById(venueId) {
    if (!venueId) return null;
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query('SELECT * FROM venues WHERE venue_id = $1', [venueId]);
      return rows[0] || null;
    }
    return this.mem.venues.find((v) => v.venue_id === venueId) || null;
  }

  async createVenue({ code, name, building, latitude, longitude, radius_r = 20 }) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        `INSERT INTO venues (code, name, building, latitude, longitude, radius_r)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [code.trim().toUpperCase(), name.trim(), building.trim(), Number(latitude), Number(longitude), Number(radius_r)]
      );
      return rows[0];
    }
    const v = {
      venue_id: uuid(),
      code: code.trim().toUpperCase(),
      name: name.trim(),
      building: building.trim(),
      latitude: Number(latitude),
      longitude: Number(longitude),
      radius_r: Number(radius_r),
      calibrated_at: new Date().toISOString(),
    };
    this.mem.venues.push(v);
    return v;
  }

  async updateVenue(venueId, patch) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        `UPDATE venues
         SET name = COALESCE($1, name),
             building = COALESCE($2, building),
             latitude = COALESCE($3, latitude),
             longitude = COALESCE($4, longitude),
             radius_r = COALESCE($5, radius_r),
             calibrated_at = NOW()
         WHERE venue_id = $6 RETURNING *`,
        [patch.name, patch.building, patch.latitude, patch.longitude, patch.radius_r, venueId]
      );
      return rows[0] || null;
    }
    const v = this.mem.venues.find((x) => x.venue_id === venueId);
    if (!v) return null;
    if (patch.name !== undefined) v.name = patch.name;
    if (patch.building !== undefined) v.building = patch.building;
    if (patch.latitude !== undefined) v.latitude = Number(patch.latitude);
    if (patch.longitude !== undefined) v.longitude = Number(patch.longitude);
    if (patch.radius_r !== undefined) v.radius_r = Number(patch.radius_r);
    v.calibrated_at = new Date().toISOString();
    return v;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // COURSES & ENROLMENTS
  // ──────────────────────────────────────────────────────────────────────────
  async listCourses({ lecturerId, studentId } = {}) {
    if (this.mode === 'postgres') {
      if (studentId) {
        const { rows } = await this.pool.query(
          `SELECT c.*, u.full_name AS lecturer_name, u.email AS lecturer_email,
                  (SELECT COUNT(*)::int FROM course_enrolments ce2 WHERE ce2.course_id = c.course_id) AS enrolled_count
           FROM courses c
           JOIN course_enrolments ce ON ce.course_id = c.course_id
           JOIN users u ON u.user_id = c.lecturer_id
           WHERE ce.student_id = $1 ORDER BY c.code`,
          [studentId]
        );
        return rows.map((c) => ({ ...c, faculty: getFacultyForDepartment(c.department) }));
      }
      const { rows } = lecturerId
        ? await this.pool.query(
            `SELECT c.*, u.full_name AS lecturer_name, u.email AS lecturer_email,
                    (SELECT COUNT(*)::int FROM course_enrolments ce WHERE ce.course_id = c.course_id) AS enrolled_count
             FROM courses c JOIN users u ON u.user_id = c.lecturer_id
             WHERE c.lecturer_id = $1 ORDER BY c.code`,
            [lecturerId]
          )
        : await this.pool.query(
            `SELECT c.*, u.full_name AS lecturer_name, u.email AS lecturer_email,
                    (SELECT COUNT(*)::int FROM course_enrolments ce WHERE ce.course_id = c.course_id) AS enrolled_count
             FROM courses c JOIN users u ON u.user_id = c.lecturer_id
             ORDER BY c.code`
          );
      return rows.map((c) => ({ ...c, faculty: getFacultyForDepartment(c.department) }));
    }

    let list = [...this.mem.courses];
    if (lecturerId) list = list.filter((c) => c.lecturer_id === lecturerId);
    if (studentId) {
      const enrolledIds = new Set(
        this.mem.course_enrolments.filter((e) => e.student_id === studentId).map((e) => e.course_id)
      );
      list = list.filter((c) => enrolledIds.has(c.course_id));
    }
    return list.map((c) => {
      const lect = this.mem.users.find((u) => u.user_id === c.lecturer_id);
      const enrolled_count = this.mem.course_enrolments.filter((e) => e.course_id === c.course_id).length;
      return {
        ...c,
        faculty: getFacultyForDepartment(c.department),
        lecturer_name: lect?.full_name || 'Assigned Lecturer',
        lecturer_email: lect?.email || '',
        enrolled_count,
      };
    });
  }

  async getCourseById(courseId) {
    const list = await this.listCourses();
    return list.find((c) => c.course_id === courseId) || null;
  }

  async createCourse({ code, title, department = 'Computer Science', stream = 'Regular', class_group, semester = '2026/2027 Sem 1', lecturer_id }) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        `INSERT INTO courses (code, title, department, stream, class_group, semester, lecturer_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [code.trim().toUpperCase(), title.trim(), department, stream, class_group, semester, lecturer_id]
      );
      return this.getCourseById(rows[0].course_id);
    }
    const c = {
      course_id: uuid(),
      code: code.trim().toUpperCase(),
      title: title.trim(),
      department,
      stream,
      class_group: class_group || `BTech CS 400 ${stream}`,
      semester,
      lecturer_id,
      created_at: new Date().toISOString(),
    };
    this.mem.courses.push(c);
    // Auto-enrol matching-stream CS students in demo mode for effortless testing
    for (const u of this.mem.users) {
      if (u.role === 'student' && u.department === department && u.stream === stream) {
        this.mem.course_enrolments.push({ course_id: c.course_id, student_id: u.user_id, enrolled_at: new Date().toISOString() });
      }
    }
    return this.getCourseById(c.course_id);
  }

  async getCourseRoster(courseId) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        `SELECT u.user_id, u.full_name, u.email, u.index_or_staff_id, u.department, u.stream, u.class_group, ce.enrolled_at
         FROM course_enrolments ce
         JOIN users u ON u.user_id = ce.student_id
         WHERE ce.course_id = $1 ORDER BY u.full_name`,
        [courseId]
      );
      return rows;
    }
    return this.mem.course_enrolments
      .filter((e) => e.course_id === courseId)
      .map((e) => {
        const u = this.mem.users.find((x) => x.user_id === e.student_id);
        return u
          ? {
              user_id: u.user_id,
              full_name: u.full_name,
              email: u.email,
              index_or_staff_id: u.index_or_staff_id,
              department: u.department,
              stream: u.stream,
              class_group: u.class_group,
              enrolled_at: e.enrolled_at,
            }
          : null;
      })
      .filter(Boolean);
  }

  async isStudentEnrolled(courseId, studentId) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        'SELECT 1 FROM course_enrolments WHERE course_id = $1 AND student_id = $2',
        [courseId, studentId]
      );
      return rows.length > 0;
    }
    return this.mem.course_enrolments.some((e) => e.course_id === courseId && e.student_id === studentId);
  }

  async enrolStudent(courseId, studentId) {
    if (this.mode === 'postgres') {
      await this.pool.query(
        'INSERT INTO course_enrolments (course_id, student_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [courseId, studentId]
      );
      return true;
    }
    if (!this.mem.course_enrolments.some((e) => e.course_id === courseId && e.student_id === studentId)) {
      this.mem.course_enrolments.push({ course_id: courseId, student_id: studentId, enrolled_at: new Date().toISOString() });
    }
    return true;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SESSIONS & ROUNDS (Batched hydration — eliminates N+1 remote round-trips)
  // ──────────────────────────────────────────────────────────────────────────
  async listAllRounds() {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query('SELECT * FROM session_rounds ORDER BY opened_at DESC');
      return rows;
    }
    return [...this.mem.session_rounds].sort((a, b) => new Date(b.opened_at) - new Date(a.opened_at));
  }

  async listAllAttendance() {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query('SELECT * FROM attendance');
      return rows;
    }
    return [...this.mem.attendance];
  }

  async listAllCourseRosters() {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        `SELECT ce.course_id, u.user_id, u.full_name, u.email, u.index_or_staff_id,
                u.department, u.stream, u.class_group, ce.enrolled_at
           FROM course_enrolments ce
           JOIN users u ON u.user_id = ce.student_id
          ORDER BY u.full_name`
      );
      return rows;
    }
    return this.mem.course_enrolments
      .map((e) => {
        const u = this.mem.users.find((x) => x.user_id === e.student_id);
        return u
          ? {
              course_id: e.course_id,
              user_id: u.user_id,
              full_name: u.full_name,
              email: u.email,
              index_or_staff_id: u.index_or_staff_id,
              department: u.department,
              stream: u.stream,
              class_group: u.class_group,
              enrolled_at: e.enrolled_at,
            }
          : null;
      })
      .filter(Boolean);
  }

  async _hydrateSession(s) {
    if (!s) return null;
    const [course, venue, lecturer, rounds, att, evals] = await Promise.all([
      this.getCourseById(s.course_id),
      s.venue_id ? this.getVenueById(s.venue_id) : Promise.resolve(null),
      this.findUserById(s.lecturer_id),
      this.listRoundsForSession(s.session_id),
      this.listAttendanceForSession(s.session_id),
      this.listEvaluationsForSession(s.session_id),
    ]);
    return {
      ...s,
      course,
      venue,
      lecturer_name: lecturer?.full_name || 'Lecturer',
      rounds,
      stats: {
        totalCheckIns: att.length,
        confirmedInitial: att.filter((a) => a.initial_status === 'confirmed').length,
        confirmedFinal: att.filter((a) => a.final_status === 'confirmed').length,
        pulseCount: evals.filter((e) => e.round_type === 'pulse').length,
        finalCount: evals.filter((e) => e.round_type === 'final').length,
      },
    };
  }

  async listSessions({ courseId, lecturerId, status } = {}) {
    let raw;
    if (this.mode === 'postgres') {
      const conds = [];
      const vals = [];
      let i = 1;
      if (courseId) { conds.push(`course_id = $${i++}`); vals.push(courseId); }
      if (lecturerId) { conds.push(`lecturer_id = $${i++}`); vals.push(lecturerId); }
      if (status) { conds.push(`status = $${i++}`); vals.push(status); }
      const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
      const [sessRes, courses, venues, users, allRounds, allAtt, allEvals] = await Promise.all([
        this.pool.query(`SELECT * FROM sessions ${where} ORDER BY scheduled_start DESC`, vals),
        this.listCourses(),
        this.listVenues(),
        this.pool.query('SELECT user_id, full_name FROM users'),
        this.listAllRounds(),
        this.listAllAttendance(),
        this.listAllEvaluations(),
      ]);
      raw = sessRes.rows;
      const courseMap = new Map(courses.map((c) => [c.course_id, c]));
      const venueMap = new Map(venues.map((v) => [v.venue_id, v]));
      const userMap = new Map(users.rows.map((u) => [u.user_id, u.full_name]));
      const roundsBySess = new Map();
      const attBySess = new Map();
      const evalsBySess = new Map();
      for (const r of allRounds) {
        if (!roundsBySess.has(r.session_id)) roundsBySess.set(r.session_id, []);
        roundsBySess.get(r.session_id).push(r);
      }
      for (const a of allAtt) {
        if (!attBySess.has(a.session_id)) attBySess.set(a.session_id, []);
        attBySess.get(a.session_id).push(a);
      }
      for (const e of allEvals) {
        if (!evalsBySess.has(e.session_id)) evalsBySess.set(e.session_id, []);
        evalsBySess.get(e.session_id).push(e);
      }
      return raw.map((s) => {
        const rounds = roundsBySess.get(s.session_id) || [];
        const att = attBySess.get(s.session_id) || [];
        const evals = evalsBySess.get(s.session_id) || [];
        return {
          ...s,
          course: courseMap.get(s.course_id) || null,
          venue: s.venue_id ? venueMap.get(s.venue_id) || null : null,
          lecturer_name: userMap.get(s.lecturer_id) || 'Lecturer',
          rounds,
          stats: {
            totalCheckIns: att.length,
            confirmedInitial: att.filter((a) => a.initial_status === 'confirmed').length,
            confirmedFinal: att.filter((a) => a.final_status === 'confirmed').length,
            pulseCount: evals.filter((e) => e.round_type === 'pulse').length,
            finalCount: evals.filter((e) => e.round_type === 'final').length,
          },
        };
      });
    } else {
      raw = this.mem.sessions
        .filter((s) => (!courseId || s.course_id === courseId))
        .filter((s) => (!lecturerId || s.lecturer_id === lecturerId))
        .filter((s) => (!status || s.status === status))
        .sort((a, b) => new Date(b.scheduled_start) - new Date(a.scheduled_start));
      return Promise.all(raw.map((s) => this._hydrateSession(s)));
    }
  }

  async getSessionById(sessionId) {
    let raw;
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query('SELECT * FROM sessions WHERE session_id = $1', [sessionId]);
      raw = rows[0] || null;
    } else {
      raw = this.mem.sessions.find((s) => s.session_id === sessionId) || null;
    }
    return this._hydrateSession(raw);
  }

  async createSession({
    course_id,
    lecturer_id,
    venue_id = null,
    title,
    delivery_mode = 'in_person',
    meeting_platform = null,
    meeting_url = null,
    scheduled_start,
    scheduled_end,
    min_response_threshold = 3,
    auto_activate = false,
  }) {
    const interval = delivery_mode === 'online' ? 60 : 30;
    const keyRef = `key-${crypto.randomBytes(6).toString('hex')}`;
    const startIso = scheduled_start || new Date().toISOString();
    const endIso = scheduled_end || new Date(Date.now() + 2 * 3600_000).toISOString();
    const status = auto_activate ? 'active' : 'scheduled';
    const checkIn = auto_activate ? new Date().toISOString() : null;

    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        `INSERT INTO sessions (
          course_id, lecturer_id, venue_id, title, delivery_mode, meeting_platform, meeting_url,
          scheduled_start, scheduled_end, status, signing_key_ref, token_interval_sec,
          min_response_threshold, lecturer_check_in
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
        [
          course_id, lecturer_id, delivery_mode === 'online' ? null : venue_id, title, delivery_mode,
          delivery_mode === 'online' ? meeting_platform : null,
          delivery_mode === 'online' ? meeting_url : null,
          startIso, endIso, status, keyRef, interval, Number(min_response_threshold) || 3, checkIn,
        ]
      );
      return this._hydrateSession(rows[0]);
    }

    const s = {
      session_id: uuid(),
      course_id,
      lecturer_id,
      venue_id: delivery_mode === 'online' ? null : venue_id,
      title,
      delivery_mode,
      meeting_platform: delivery_mode === 'online' ? meeting_platform : null,
      meeting_url: delivery_mode === 'online' ? meeting_url : null,
      scheduled_start: startIso,
      scheduled_end: endIso,
      status,
      signing_key_ref: keyRef,
      token_interval_sec: interval,
      min_response_threshold: Number(min_response_threshold) || 3,
      lecturer_check_in: checkIn,
      exception_mode: false,
      exception_by: null,
      created_at: new Date().toISOString(),
    };
    this.mem.sessions.push(s);
    return this._hydrateSession(s);
  }

  async updateSession(sessionId, patch) {
    if (this.mode === 'postgres') {
      const allowed = ['status', 'lecturer_check_in', 'exception_mode', 'exception_by', 'min_response_threshold'];
      const sets = [];
      const vals = [];
      let i = 1;
      for (const k of allowed) {
        if (patch[k] !== undefined) {
          sets.push(`${k} = $${i++}`);
          vals.push(patch[k]);
        }
      }
      if (!sets.length) return this.getSessionById(sessionId);
      vals.push(sessionId);
      await this.pool.query(`UPDATE sessions SET ${sets.join(', ')} WHERE session_id = $${i}`, vals);
      return this.getSessionById(sessionId);
    }
    const s = this.mem.sessions.find((x) => x.session_id === sessionId);
    if (!s) return null;
    for (const k of ['status', 'lecturer_check_in', 'exception_mode', 'exception_by', 'min_response_threshold']) {
      if (patch[k] !== undefined) s[k] = patch[k];
    }
    return this._hydrateSession(s);
  }

  async listRoundsForSession(sessionId) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        'SELECT * FROM session_rounds WHERE session_id = $1 ORDER BY opened_at DESC',
        [sessionId]
      );
      return rows;
    }
    return this.mem.session_rounds
      .filter((r) => r.session_id === sessionId)
      .sort((a, b) => new Date(b.opened_at) - new Date(a.opened_at));
  }

  async getRoundById(roundId) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query('SELECT * FROM session_rounds WHERE round_id = $1', [roundId]);
      return rows[0] || null;
    }
    return this.mem.session_rounds.find((r) => r.round_id === roundId) || null;
  }

  async createRound({ session_id, round_type, prompt }) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        `INSERT INTO session_rounds (session_id, round_type, prompt, status)
         VALUES ($1, $2, $3, 'open') RETURNING *`,
        [session_id, round_type, prompt || (round_type === 'final' ? 'End-of-lecture evaluation' : 'In-lecture understanding pulse')]
      );
      return rows[0];
    }
    const r = {
      round_id: uuid(),
      session_id,
      round_type,
      prompt: prompt || (round_type === 'final' ? 'End-of-lecture evaluation' : 'In-lecture understanding pulse'),
      status: 'open',
      opened_at: new Date().toISOString(),
      closed_at: null,
    };
    this.mem.session_rounds.push(r);
    return r;
  }

  async closeRound(roundId) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        `UPDATE session_rounds SET status = 'closed', closed_at = NOW() WHERE round_id = $1 RETURNING *`,
        [roundId]
      );
      return rows[0] || null;
    }
    const r = this.mem.session_rounds.find((x) => x.round_id === roundId);
    if (!r) return null;
    r.status = 'closed';
    r.closed_at = new Date().toISOString();
    return r;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // ATTENDANCE (Identified Zone A)
  // ──────────────────────────────────────────────────────────────────────────
  async listAttendanceForSession(sessionId) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        `SELECT a.*, u.full_name AS student_name, u.index_or_staff_id, u.email AS student_email, u.stream, u.class_group
         FROM attendance a
         JOIN users u ON u.user_id = a.student_id
         WHERE a.session_id = $1 ORDER BY a.checked_in_at ASC`,
        [sessionId]
      );
      return rows;
    }
    return this.mem.attendance
      .filter((a) => a.session_id === sessionId)
      .map((a) => {
        const u = this.mem.users.find((x) => x.user_id === a.student_id);
        return {
          ...a,
          student_name: u?.full_name || 'Student',
          index_or_staff_id: u?.index_or_staff_id || '',
          student_email: u?.email || '',
          stream: u?.stream || '',
          class_group: u?.class_group || '',
        };
      });
  }

  async listAttendanceForStudent(studentId) {
    let rows;
    if (this.mode === 'postgres') {
      const res = await this.pool.query(
        `SELECT a.*, s.title AS session_title, s.delivery_mode, s.status AS session_status,
                s.scheduled_start, c.code AS course_code, c.title AS course_title
         FROM attendance a
         JOIN sessions s ON s.session_id = a.session_id
         JOIN courses c ON c.course_id = s.course_id
         WHERE a.student_id = $1 ORDER BY a.checked_in_at DESC`,
        [studentId]
      );
      rows = res.rows;
    } else {
      rows = this.mem.attendance
        .filter((a) => a.student_id === studentId)
        .map((a) => {
          const s = this.mem.sessions.find((x) => x.session_id === a.session_id);
          const c = s ? this.mem.courses.find((x) => x.course_id === s.course_id) : null;
          return {
            ...a,
            session_title: s?.title || 'Lecture Session',
            delivery_mode: s?.delivery_mode || 'in_person',
            session_status: s?.status || 'active',
            scheduled_start: s?.scheduled_start,
            course_code: c?.code || '',
            course_title: c?.title || '',
          };
        })
        .sort((a, b) => new Date(b.checked_in_at) - new Date(a.checked_in_at));
    }
    return rows;
  }

  async findAttendance(sessionId, studentId) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        'SELECT * FROM attendance WHERE session_id = $1 AND student_id = $2',
        [sessionId, studentId]
      );
      return rows[0] || null;
    }
    return this.mem.attendance.find((a) => a.session_id === sessionId && a.student_id === studentId) || null;
  }

  async createOrRetryAttendance({
    session_id,
    student_id,
    check_in_method,
    distance_d,
    accuracy_u,
    proximity_class,
    presence_report = null,
    initial_status = 'pending',
    confirmed_by = null,
  }) {
    if (this.mode === 'postgres') {
      const existing = await this.findAttendance(session_id, student_id);
      if (existing) {
        // Allow retry if still pending and refreshing location; block if already confirmed
        if (existing.initial_status === 'confirmed') {
          const err = new Error('Duplicate attendance check-in blocked: you are already confirmed for this session.');
          err.statusCode = 409;
          throw err;
        }
        const { rows } = await this.pool.query(
          `UPDATE attendance
           SET distance_d = $1, accuracy_u = $2, proximity_class = $3,
               presence_report = COALESCE($4, presence_report), checked_in_at = NOW()
           WHERE attendance_id = $5 RETURNING *`,
          [distance_d, accuracy_u, proximity_class, presence_report, existing.attendance_id]
        );
        return rows[0];
      }
      const { rows } = await this.pool.query(
        `INSERT INTO attendance (
          session_id, student_id, check_in_method, distance_d, accuracy_u,
          proximity_class, initial_status, presence_report, confirmed_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [session_id, student_id, check_in_method, distance_d, accuracy_u, proximity_class, initial_status, presence_report, confirmed_by]
      );
      return rows[0];
    }

    const existing = this.mem.attendance.find((a) => a.session_id === session_id && a.student_id === student_id);
    if (existing) {
      if (existing.initial_status === 'confirmed') {
        const err = new Error('Duplicate attendance check-in blocked: you are already confirmed for this session.');
        err.statusCode = 409;
        throw err;
      }
      existing.distance_d = distance_d;
      existing.accuracy_u = accuracy_u;
      existing.proximity_class = proximity_class;
      if (presence_report) existing.presence_report = presence_report;
      existing.checked_in_at = new Date().toISOString();
      return existing;
    }

    const rec = {
      attendance_id: uuid(),
      session_id,
      student_id,
      check_in_method,
      distance_d,
      accuracy_u,
      proximity_class,
      initial_status,
      final_status: 'pending',
      presence_report,
      checked_in_at: new Date().toISOString(),
      confirmed_by,
    };
    this.mem.attendance.push(rec);
    return rec;
  }

  async updateAttendanceStatus(attendanceId, { initial_status, final_status, presence_report, confirmed_by }) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        `UPDATE attendance
         SET initial_status = COALESCE($1, initial_status),
             final_status = COALESCE($2, final_status),
             presence_report = COALESCE($3, presence_report),
             confirmed_by = COALESCE($4, confirmed_by)
         WHERE attendance_id = $5 RETURNING *`,
        [initial_status, final_status, presence_report, confirmed_by, attendanceId]
      );
      return rows[0] || null;
    }
    const rec = this.mem.attendance.find((a) => a.attendance_id === attendanceId);
    if (!rec) return null;
    if (initial_status !== undefined) rec.initial_status = initial_status;
    if (final_status !== undefined) rec.final_status = final_status;
    if (presence_report !== undefined) rec.presence_report = presence_report;
    if (confirmed_by !== undefined) rec.confirmed_by = confirmed_by;
    return rec;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // ATOMIC CREDENTIAL ISSUANCE & REDEMPTION (ACT 843 PRIVACY BOUNDARY)
  // ──────────────────────────────────────────────────────────────────────────

  /**
   * Atomically mark round_issuances (identified) AND insert SHA-256 token hash
   * into anonymous_credentials (unidentified — ZERO student_id / attendance_id / issuance_id).
   */
  async issueCredentialTx({ attendance_id, session_id, round_id, round_type, token_hash, expires_at }) {
    if (this.mode === 'postgres') {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        // Enforces UNIQUE (attendance_id, round_id) — prevents double issuance under concurrency
        await client.query(
          'INSERT INTO round_issuances (attendance_id, round_id) VALUES ($1, $2)',
          [attendance_id, round_id]
        );
        // Inserts ONLY hash & scope into isolated anonymous_credentials table
        await client.query(
          `INSERT INTO anonymous_credentials (token_hash, session_id, round_id, round_type, expires_at, redeemed)
           VALUES ($1, $2, $3, $4, $5, FALSE)`,
          [token_hash, session_id, round_id, round_type, expires_at]
        );
        await client.query('COMMIT');
        return true;
      } catch (err) {
        await client.query('ROLLBACK');
        if (err.code === '23505') {
          const dup = new Error('A feedback credential has already been issued to you for this round.');
          dup.statusCode = 409;
          throw dup;
        }
        throw err;
      } finally {
        client.release();
      }
    }

    // Memory atomic equivalent
    const already = this.mem.round_issuances.some(
      (ri) => ri.attendance_id === attendance_id && ri.round_id === round_id
    );
    if (already) {
      const dup = new Error('A feedback credential has already been issued to you for this round.');
      dup.statusCode = 409;
      throw dup;
    }
    this.mem.round_issuances.push({
      issuance_id: uuid(),
      attendance_id,
      round_id,
      issued_at: new Date().toISOString(),
    });
    // Strict privacy boundary: NO student_id, attendance_id, or issuance_id stored here
    this.mem.anonymous_credentials.push({
      cred_id: uuid(),
      token_hash,
      session_id,
      round_id,
      round_type,
      expires_at,
      redeemed: false,
    });
    return true;
  }

  async countIssuancesForRound(roundId) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query(
        'SELECT COUNT(*)::int AS cnt FROM round_issuances WHERE round_id = $1',
        [roundId]
      );
      return rows[0]?.cnt || 0;
    }
    return this.mem.round_issuances.filter((ri) => ri.round_id === roundId).length;
  }

  /**
   * Atomically burn a single-use anonymous credential via conditional UPDATE ... RETURNING
   * and insert the evaluation with ZERO student_id, attendance_id, issuance_id, cred_id, or token_hash.
   */
  async redeemCredentialAndSaveEvaluationTx({
    token_hash,
    pulse_choice = null,
    clarity = null,
    engagement = null,
    pace = null,
    overall_quality = null,
    redacted_comment = '',
    vader_score = 0,
    vader_sentiment = 'neutral',
    themes = [],
    time_bucket,
    delivery_latency_ms = 0,
  }) {
    if (this.mode === 'postgres') {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const burn = await client.query(
          `UPDATE anonymous_credentials
           SET redeemed = TRUE
           WHERE token_hash = $1 AND redeemed = FALSE AND expires_at > NOW()
           RETURNING session_id, round_id, round_type`,
          [token_hash]
        );
        if (burn.rowCount === 0) {
          await client.query('ROLLBACK');
          const err = new Error('Anonymous credential is invalid, expired, or has already been redeemed.');
          err.statusCode = 403;
          throw err;
        }
        const { session_id, round_id, round_type } = burn.rows[0];
        const sessRes = await client.query(
          'SELECT course_id, lecturer_id, delivery_mode FROM sessions WHERE session_id = $1',
          [session_id]
        );
        const sess = sessRes.rows[0];
        const evalRes = await client.query(
          `INSERT INTO evaluations (
            session_id, round_id, course_id, lecturer_id, delivery_mode, round_type,
            pulse_choice, clarity, engagement, pace, overall_quality,
            redacted_comment, vader_score, vader_sentiment, themes, time_bucket, delivery_latency_ms
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
           RETURNING *`,
          [
            session_id, round_id, sess.course_id, sess.lecturer_id, sess.delivery_mode, round_type,
            pulse_choice, clarity, engagement, pace, overall_quality,
            redacted_comment, vader_score, vader_sentiment, themes, time_bucket, delivery_latency_ms,
          ]
        );
        await client.query('COMMIT');
        return evalRes.rows[0];
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }

    // Memory atomic equivalent
    const cred = this.mem.anonymous_credentials.find((c) => c.token_hash === token_hash);
    if (!cred || cred.redeemed || new Date(cred.expires_at).getTime() <= Date.now()) {
      const err = new Error('Anonymous credential is invalid, expired, or has already been redeemed.');
      err.statusCode = 403;
      throw err;
    }
    cred.redeemed = true;

    const sess = this.mem.sessions.find((s) => s.session_id === cred.session_id);
    const ev = {
      eval_id: uuid(),
      session_id: cred.session_id,
      round_id: cred.round_id,
      course_id: sess.course_id,
      lecturer_id: sess.lecturer_id,
      delivery_mode: sess.delivery_mode,
      round_type: cred.round_type,
      pulse_choice,
      clarity,
      engagement,
      pace,
      overall_quality,
      redacted_comment,
      vader_score,
      vader_sentiment,
      themes,
      time_bucket,
      delivery_latency_ms,
    };
    this.mem.evaluations.push(ev);
    return ev;
  }

  async listEvaluationsForSession(sessionId, { roundType } = {}) {
    if (this.mode === 'postgres') {
      const { rows } = roundType
        ? await this.pool.query(
            'SELECT * FROM evaluations WHERE session_id = $1 AND round_type = $2 ORDER BY time_bucket DESC',
            [sessionId, roundType]
          )
        : await this.pool.query(
            'SELECT * FROM evaluations WHERE session_id = $1 ORDER BY time_bucket DESC',
            [sessionId]
          );
      return rows;
    }
    return this.mem.evaluations.filter(
      (e) => e.session_id === sessionId && (!roundType || e.round_type === roundType)
    );
  }

  async listAllEvaluations({ lecturerId, courseId } = {}) {
    if (this.mode === 'postgres') {
      const conds = [];
      const vals = [];
      let i = 1;
      if (lecturerId) { conds.push(`lecturer_id = $${i++}`); vals.push(lecturerId); }
      if (courseId) { conds.push(`course_id = $${i++}`); vals.push(courseId); }
      const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
      const { rows } = await this.pool.query(`SELECT * FROM evaluations ${where} ORDER BY time_bucket DESC`, vals);
      return rows;
    }
    return this.mem.evaluations.filter(
      (e) => (!lecturerId || e.lecturer_id === lecturerId) && (!courseId || e.course_id === courseId)
    );
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SYSTEM LOGS (Identified Admin/Verification Audit — Never Anonymous Payloads)
  // ──────────────────────────────────────────────────────────────────────────
  async writeLog({ actor_id = null, actor_role, action, target_type, target_id = null }) {
    if (this.mode === 'postgres') {
      await this.pool.query(
        'INSERT INTO system_logs (actor_id, actor_role, action, target_type, target_id) VALUES ($1,$2,$3,$4,$5)',
        [actor_id, actor_role, action, target_type, target_id]
      );
      return;
    }
    this.mem.system_logs.unshift({
      log_id: uuid(),
      actor_id,
      actor_role,
      action,
      target_type,
      target_id,
      created_at: new Date().toISOString(),
    });
  }

  async listLogs(limit = 50) {
    if (this.mode === 'postgres') {
      const { rows } = await this.pool.query('SELECT * FROM system_logs ORDER BY created_at DESC LIMIT $1', [limit]);
      return rows;
    }
    return this.mem.system_logs.slice(0, limit);
  }
}

module.exports = new DataStore();
