const express = require('express');
const dataStore = require('../db/dataStore');
const analyticsEngine = require('../services/analyticsEngine');
const sentimentService = require('../services/sentimentService');
const { HTU_ATTENDANCE_POLICY, getFacultyForDepartment } = require('../config/htuHandbook');
const { protect, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

// GET /api/analytics/trends — Course & Lecturer longitudinal trends (batched, no N+1)
router.get('/trends', protect, requireRole('lecturer', 'hod', 'dean_faculty', 'quality_assurance', 'admin'), async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === 'lecturer') filter.lecturerId = req.user.user_id;
    else if (req.query.lecturerId) filter.lecturerId = req.query.lecturerId;
    if (req.query.courseId) filter.courseId = req.query.courseId;

    const [rawSessions, allEvals] = await Promise.all([
      dataStore.listSessions(filter),
      dataStore.listAllEvaluations(filter),
    ]);

    let sessions = rawSessions;
    if (req.user.role === 'hod') {
      sessions = sessions.filter((s) => s.course?.department === req.user.department);
    } else if (req.user.role === 'dean_faculty') {
      sessions = sessions.filter(
        (s) => (s.course?.faculty || getFacultyForDepartment(s.course?.department)) === req.user.faculty
      );
    }

    const evalsBySess = new Map();
    for (const e of allEvals) {
      if (!evalsBySess.has(e.session_id)) evalsBySess.set(e.session_id, []);
      evalsBySess.get(e.session_id).push(e);
    }

    const allowedSessionIds = new Set(sessions.map((s) => s.session_id));
    const sessionTrends = sessions.map((s) => {
      const sEvals = evalsBySess.get(s.session_id) || [];
      const evals = sEvals.filter((x) => x.round_type === 'final');
      const pulse = sEvals.filter((x) => x.round_type === 'pulse');
      const avg = (field) => {
        const vals = evals.map((x) => Number(x[field])).filter((n) => n >= 1 && n <= 5);
        return vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : 0;
      };
      const summary = sentimentService.summarizeEvaluations(evals);

      return {
        session_id: s.session_id,
        title: s.title,
        course_code: s.course?.code || '',
        course_title: s.course?.title || '',
        stream: s.course?.stream || 'Regular',
        delivery_mode: s.delivery_mode,
        lecturer_name: s.lecturer_name,
        scheduled_start: s.scheduled_start,
        status: s.status,
        confirmedAttendees: s.stats.confirmedInitial,
        finalResponses: evals.length,
        pulseResponses: pulse.length,
        averages: {
          clarity: avg('clarity'),
          engagement: avg('engagement'),
          pace: avg('pace'),
          overall_quality: avg('overall_quality'),
        },
        sentimentCounts: summary.sentimentCounts,
        topThemes: summary.topThemes,
      };
    });

    const finalOnly = allEvals.filter((e) => e.round_type === 'final' && allowedSessionIds.has(e.session_id));
    const overallSummary = sentimentService.summarizeEvaluations(finalOnly);

    res.json({
      success: true,
      data: {
        sessions: sessionTrends,
        overallSummary,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/departmental-monitor — Batched presence & 3-week compliance monitor (no N+1)
router.get('/departmental-monitor', protect, requireRole('hod', 'dean_faculty', 'quality_assurance', 'admin'), async (req, res, next) => {
  try {
    const [rawSessions, rawCourses, allRosters, allAttendance, logs] = await Promise.all([
      dataStore.listSessions(),
      dataStore.listCourses(),
      dataStore.listAllCourseRosters(),
      dataStore.listAllAttendance(),
      dataStore.listLogs(30),
    ]);

    let sessions = rawSessions;
    let allCourses = rawCourses;
    if (req.user.role === 'hod') {
      sessions = sessions.filter((s) => s.course?.department === req.user.department);
      allCourses = allCourses.filter((c) => c.department === req.user.department);
    } else if (req.user.role === 'dean_faculty') {
      sessions = sessions.filter(
        (s) => (s.course?.faculty || getFacultyForDepartment(s.course?.department)) === req.user.faculty
      );
      allCourses = allCourses.filter(
        (c) => (c.faculty || getFacultyForDepartment(c.department)) === req.user.faculty
      );
    }

    const attBySession = new Map();
    for (const a of allAttendance) {
      if (!attBySession.has(a.session_id)) attBySession.set(a.session_id, []);
      attBySession.get(a.session_id).push(a);
    }

    const rows = sessions.map((s) => {
      const att = attBySession.get(s.session_id) || [];
      const corroboration = analyticsEngine.computePresenceCorroboration(s, att);
      return {
        session_id: s.session_id,
        title: s.title,
        course_code: s.course?.code,
        course_title: s.course?.title,
        stream: s.course?.stream,
        delivery_mode: s.delivery_mode,
        lecturer_name: s.lecturer_name,
        scheduled_start: s.scheduled_start,
        status: s.status,
        stats: s.stats,
        corroboration,
      };
    });

    const rostersByCourse = new Map();
    for (const r of allRosters) {
      if (!rostersByCourse.has(r.course_id)) rostersByCourse.set(r.course_id, []);
      rostersByCourse.get(r.course_id).push(r);
    }

    const heldSessionsByCourse = new Map();
    for (const s of rawSessions) {
      if (s.status === 'closed' && !(s.exception_mode && !s.lecturer_check_in)) {
        if (!heldSessionsByCourse.has(s.course_id)) heldSessionsByCourse.set(s.course_id, []);
        heldSessionsByCourse.get(s.course_id).push(s);
      }
    }

    const maxWeeks = HTU_ATTENDANCE_POLICY.maxAbsenceWeeksThreshold;
    const warnWeeks = HTU_ATTENDANCE_POLICY.warningAbsenceWeeks;
    const teachingWeeks = HTU_ATTENDANCE_POLICY.teachingWeeksPerSemester;

    const courseBreakdown = [];
    const flaggedStudents = [];

    for (const c of allCourses) {
      const roster = rostersByCourse.get(c.course_id) || [];
      const heldSessions = heldSessionsByCourse.get(c.course_id) || [];
      const heldCount = heldSessions.length;

      const attendedMap = new Map(roster.map((stu) => [stu.user_id, 0]));
      for (const hs of heldSessions) {
        const attList = attBySession.get(hs.session_id) || [];
        const presentIds = new Set(
          attList
            .filter((a) => a.initial_status === 'confirmed' || a.final_status === 'confirmed')
            .map((a) => a.student_id)
        );
        for (const sid of presentIds) {
          if (attendedMap.has(sid)) attendedMap.set(sid, attendedMap.get(sid) + 1);
        }
      }

      let good_standing = 0;
      let at_risk = 0;
      let threshold_reached = 0;

      for (const stu of roster) {
        const attended = attendedMap.get(stu.user_id) || 0;
        const missed = Math.max(0, heldCount - attended);
        const attendance_rate = heldCount > 0 ? Math.round((attended / heldCount) * 100) : 100;

        let standing = 'good_standing';
        let standing_label = 'Good Standing';
        let exam_eligible = true;

        if (missed >= maxWeeks) {
          standing = 'threshold_reached';
          standing_label = '3-Week Limit Reached';
          exam_eligible = false;
          threshold_reached++;
        } else if (missed >= warnWeeks) {
          standing = 'at_risk';
          standing_label = `Warning (${missed}/${maxWeeks} Weeks)`;
          exam_eligible = true;
          at_risk++;
        } else {
          good_standing++;
        }

        if (missed >= warnWeeks) {
          flaggedStudents.push({
            user_id: stu.user_id,
            full_name: stu.full_name,
            index_or_staff_id: stu.index_or_staff_id,
            email: stu.email,
            department: stu.department,
            stream: stu.stream,
            course_id: c.course_id,
            course_code: c.code,
            course_title: c.title,
            held_sessions: heldCount,
            attended_sessions: attended,
            missed_weeks: missed,
            max_missed_weeks: maxWeeks,
            attendance_rate,
            standing,
            standing_label,
            exam_eligible,
          });
        }
      }

      courseBreakdown.push({
        course_id: c.course_id,
        course_code: c.code,
        course_title: c.title,
        department: c.department,
        faculty: c.faculty,
        stream: c.stream,
        held_sessions: heldCount,
        teaching_weeks: teachingWeeks,
        max_missed_weeks: maxWeeks,
        counts: {
          enrolled: roster.length,
          good_standing,
          at_risk,
          threshold_reached,
        },
      });
    }

    flaggedStudents.sort((a, b) => {
      if (b.missed_weeks !== a.missed_weeks) return b.missed_weeks - a.missed_weeks;
      return a.full_name.localeCompare(b.full_name);
    });

    res.json({
      success: true,
      data: {
        dbMode: dataStore.mode,
        sessions: rows,
        flaggedCount: rows.filter((r) => r.corroboration.flaggedForReview).length,
        attendanceCompliance: {
          policy: HTU_ATTENDANCE_POLICY,
          courseBreakdown,
          flaggedStudents,
        },
        recentLogs: logs,
      },
    });
  } catch (err) {
    next(err);
  }
});

const { HTU_FACULTIES } = require('../config/htuHandbook');

const extractLevel = (str) => {
  const m = String(str || '').match(/\b([1-6]00)\b/);
  return m ? m[1] : 'Unassigned';
};

// GET /api/analytics/dean-overview — Faculty structure: departments, HODs, student counts, lecturers & courses per semester
router.get('/dean-overview', protect, requireRole('dean_faculty', 'admin', 'quality_assurance'), async (req, res, next) => {
  try {
    const targetFaculty =
      req.user.role === 'dean_faculty'
        ? req.user.faculty
        : req.query.faculty || HTU_FACULTIES[0].name;

    const facMeta = HTU_FACULTIES.find(
      (f) => f.name.toLowerCase() === String(targetFaculty || '').trim().toLowerCase()
    );
    const deptNames = facMeta ? facMeta.departments : [];

    const [allUsers, allCourses] = await Promise.all([
      dataStore.listUsers(),
      dataStore.listCourses(),
    ]);

    const norm = (v) => String(v || '').trim().toLowerCase();
    const departments = deptNames.map((dept) => {
      const deptKey = norm(dept);
      const hod = allUsers.find((u) => u.role === 'hod' && u.is_active && norm(u.department) === deptKey);
      const studentCount = allUsers.filter(
        (u) => u.role === 'student' && u.is_active && norm(u.department) === deptKey
      ).length;
      const deptCourses = allCourses.filter((c) => norm(c.department) === deptKey);
      const lecturerIds = new Set(deptCourses.map((c) => c.lecturer_id).filter(Boolean));
      const coursesBySemester = {};
      for (const c of deptCourses) {
        const sem = c.semester || '2026/2027 Sem 1';
        if (!coursesBySemester[sem]) coursesBySemester[sem] = [];
        coursesBySemester[sem].push({
          course_id: c.course_id,
          code: c.code,
          title: c.title,
          stream: c.stream,
          level: extractLevel(c.class_group) !== 'Unassigned' ? extractLevel(c.class_group) : extractLevel(c.code),
          class_group: c.class_group,
          lecturer_name: c.lecturer_name || 'Unassigned',
          enrolled_count: c.enrolled_count || 0,
        });
      }
      return {
        department: dept,
        hod_name: hod ? hod.full_name : 'Unassigned',
        hod_email: hod ? hod.email : null,
        student_count: studentCount,
        lecturer_count: lecturerIds.size,
        total_courses: deptCourses.length,
        courses_by_semester: coursesBySemester,
      };
    });

    const totalStudents = departments.reduce((s, d) => s + d.student_count, 0);
    const totalCourses = departments.reduce((s, d) => s + d.total_courses, 0);
    const uniqueFacultyLecturers = new Set(
      allCourses
        .filter((c) => deptNames.some((dn) => norm(dn) === norm(c.department)))
        .map((c) => c.lecturer_id)
        .filter(Boolean)
    );

    res.json({
      success: true,
      data: {
        faculty: targetFaculty,
        department_count: departments.length,
        total_students: totalStudents,
        total_lecturers: uniqueFacultyLecturers.size,
        total_courses: totalCourses,
        departments,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/hod-overview — Department breakdown: students by level & stream, lecturers & courses per semester
router.get('/hod-overview', protect, requireRole('hod', 'dean_faculty', 'admin', 'quality_assurance'), async (req, res, next) => {
  try {
    const targetDept =
      req.user.role === 'hod'
        ? req.user.department
        : req.query.department || 'Computer Science';

    const norm = (v) => String(v || '').trim().toLowerCase();
    const deptKey = norm(targetDept);

    const [allUsers, allCourses] = await Promise.all([
      dataStore.listUsers(),
      dataStore.listCourses(),
    ]);

    const deptStudents = allUsers.filter(
      (u) => u.role === 'student' && u.is_active && norm(u.department) === deptKey
    );

    // Group students by level & stream
    const levelMap = new Map();
    for (const s of deptStudents) {
      const level = extractLevel(s.class_group);
      const stream = s.stream === 'Weekend' ? 'Weekend' : 'Regular';
      if (!levelMap.has(level)) {
        levelMap.set(level, { level, regular: 0, weekend: 0, total: 0 });
      }
      const row = levelMap.get(level);
      if (stream === 'Weekend') row.weekend += 1;
      else row.regular += 1;
      row.total += 1;
    }
    const studentBreakdown = Array.from(levelMap.values()).sort((a, b) =>
      String(a.level).localeCompare(String(b.level))
    );

    const deptCourses = allCourses.filter((c) => norm(c.department) === deptKey);
    const lecturerMap = new Map();
    const coursesBySemester = {};
    for (const c of deptCourses) {
      if (c.lecturer_id && !lecturerMap.has(c.lecturer_id)) {
        const u = allUsers.find((usr) => usr.user_id === c.lecturer_id);
        lecturerMap.set(c.lecturer_id, {
          user_id: c.lecturer_id,
          full_name: c.lecturer_name || u?.full_name || 'Lecturer',
          email: u?.email || '',
        });
      }
      const sem = c.semester || '2026/2027 Sem 1';
      if (!coursesBySemester[sem]) coursesBySemester[sem] = [];
      coursesBySemester[sem].push({
        course_id: c.course_id,
        code: c.code,
        title: c.title,
        stream: c.stream,
        level: extractLevel(c.class_group) !== 'Unassigned' ? extractLevel(c.class_group) : extractLevel(c.code),
        class_group: c.class_group,
        lecturer_name: c.lecturer_name || 'Unassigned',
        enrolled_count: c.enrolled_count || 0,
      });
    }

    res.json({
      success: true,
      data: {
        department: targetDept,
        faculty: getFacultyForDepartment(targetDept),
        total_students: deptStudents.length,
        regular_students: deptStudents.filter((s) => s.stream !== 'Weekend').length,
        weekend_students: deptStudents.filter((s) => s.stream === 'Weekend').length,
        student_breakdown: studentBreakdown,
        lecturer_count: lecturerMap.size,
        lecturers: Array.from(lecturerMap.values()),
        total_courses: deptCourses.length,
        courses_by_semester: coursesBySemester,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
