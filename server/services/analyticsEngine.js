const dataStore = require('../db/dataStore');
const sentimentService = require('./sentimentService');
const { HTU_ATTENDANCE_POLICY, getFacultyForDepartment } = require('../config/htuHandbook');

/**
 * Analytics, Threshold Alerts & Lecturer-Presence Corroboration Engine
 * (Objectives 4 & 5, Sections 2.2.2, 2.2.7, 3.4)
 */

function computePresenceCorroboration(session, attendanceList) {
  const confirmed = attendanceList.filter((a) => a.initial_status === 'confirmed');
  const reports = confirmed.filter((a) => a.presence_report);
  const presentVotes = reports.filter((a) => a.presence_report === 'present' || a.presence_report === 'late').length;
  const absentVotes = reports.filter((a) => a.presence_report === 'absent').length;
  const lecturerCheckedIn = Boolean(session.lecturer_check_in);

  let status = 'insufficient';
  let explanation = 'Awaiting enough confirmed student presence reports to corroborate lecturer presence.';
  let flaggedForReview = false;

  if (session.exception_mode && !lecturerCheckedIn && absentVotes >= 2) {
    status = 'discrepant';
    flaggedForReview = true;
    explanation = `Departmental exception session: no lecturer check-in and ${absentVotes} confirmed student(s) reported lecturer absent. Flagged for HOD human review.`;
  } else if (reports.length >= 2) {
    const absentRatio = absentVotes / reports.length;
    const presentRatio = presentVotes / reports.length;

    if (lecturerCheckedIn && presentRatio >= 0.7) {
      status = 'corroborated';
      explanation = `Lecturer check-in corroborated by ${presentVotes}/${reports.length} confirmed student presence reports (${confirmed.length} confirmed attendees).`;
    } else if (lecturerCheckedIn && absentRatio >= 0.4) {
      status = 'discrepant';
      flaggedForReview = true;
      explanation = `Discrepancy detected: lecturer checked in, but ${absentVotes}/${reports.length} confirmed students reported lecturer absent. Requires HOD review.`;
    } else if (!lecturerCheckedIn && presentRatio >= 0.7) {
      status = 'discrepant';
      flaggedForReview = true;
      explanation = `Discrepancy detected: ${presentVotes}/${reports.length} confirmed students reported lecturer present, but no lecturer check-in was recorded.`;
    } else if (!lecturerCheckedIn && absentRatio >= 0.7) {
      status = 'discrepant';
      flaggedForReview = true;
      explanation = `No lecturer check-in and ${absentVotes}/${reports.length} confirmed students reported lecturer absent. Flagged for departmental review.`;
    } else {
      status = 'insufficient';
      explanation = `Mixed student reports (${presentVotes} present, ${absentVotes} absent); requires manual departmental verification.`;
    }
  } else if (lecturerCheckedIn) {
    status = 'insufficient';
    explanation = `Lecturer checked in at ${new Date(session.lecturer_check_in).toLocaleTimeString()}; waiting for at least 2 confirmed student presence reports.`;
  }

  return {
    status, // 'corroborated' | 'discrepant' | 'insufficient'
    flaggedForReview,
    lecturerCheckedIn,
    lecturerCheckInAt: session.lecturer_check_in,
    exceptionMode: Boolean(session.exception_mode),
    confirmedAttendees: confirmed.length,
    totalPresenceReports: reports.length,
    presentVotes,
    absentVotes,
    explanation,
  };
}

async function buildSessionDashboard(sessionId) {
  const session = await dataStore.getSessionById(sessionId);
  if (!session) return null;

  const attendanceList = await dataStore.listAttendanceForSession(sessionId);
  const allEvals = await dataStore.listEvaluationsForSession(sessionId);
  const pulseEvals = allEvals.filter((e) => e.round_type === 'pulse');
  const finalEvals = allEvals.filter((e) => e.round_type === 'final');

  const minThreshold = Number(session.min_response_threshold || 3);
  const confirmedInitial = attendanceList.filter((a) => a.initial_status === 'confirmed').length;
  const confirmedFinal = attendanceList.filter((a) => a.final_status === 'confirmed').length;

  // Count total credentials issued across rounds
  const roundIssuanceCounts = {};
  for (const r of session.rounds || []) {
    roundIssuanceCounts[r.round_id] = await dataStore.countIssuancesForRound(r.round_id);
  }

  // Pulse aggregates (strictly separated from final evaluations per Ch. 1.7)
  const pulseSuppressed = pulseEvals.length > 0 && pulseEvals.length < minThreshold;
  const pulseCounts = { proceed: 0, clarify: 0, too_fast: 0, audio_visual: 0 };
  for (const p of pulseEvals) {
    if (p.pulse_choice && pulseCounts[p.pulse_choice] !== undefined) {
      pulseCounts[p.pulse_choice]++;
    }
  }

  // Final evaluation aggregates
  const finalSuppressed = finalEvals.length > 0 && finalEvals.length < minThreshold;
  const avg = (arr, field) => {
    const vals = arr.map((x) => Number(x[field])).filter((n) => n >= 1 && n <= 5);
    if (!vals.length) return 0;
    return Number((vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2));
  };

  const finalAverages = {
    clarity: avg(finalEvals, 'clarity'),
    engagement: avg(finalEvals, 'engagement'),
    pace: avg(finalEvals, 'pace'),
    overall_quality: avg(finalEvals, 'overall_quality'),
  };

  // Threshold-based instructional alerts (only fire when privacy threshold is met!)
  const alerts = [];
  if (pulseEvals.length >= minThreshold) {
    const difficultyCount = pulseCounts.clarify + pulseCounts.too_fast + pulseCounts.audio_visual;
    const difficultyRatio = difficultyCount / pulseEvals.length;
    if (difficultyRatio >= 0.3) {
      alerts.push({
        id: 'pulse-difficulty',
        severity: difficultyRatio >= 0.5 ? 'high' : 'medium',
        title: 'Instructional Pace / Clarity Alert',
        message: `${Math.round(difficultyRatio * 100)}% of pulse responses (${difficultyCount}/${pulseEvals.length}) indicate students need clarification, slower pace, or audio/visual adjustment.`,
      });
    }
    if (pulseCounts.audio_visual >= 2) {
      alerts.push({
        id: 'pulse-av',
        severity: 'medium',
        title: 'Audibility / Visuals Issue Reported',
        message: `${pulseCounts.audio_visual} confirmed students flagged an audio or screen visibility problem.`,
      });
    }
  }

  if (finalEvals.length >= minThreshold) {
    if (finalAverages.clarity > 0 && finalAverages.clarity < 3.2) {
      alerts.push({
        id: 'final-clarity',
        severity: 'high',
        title: 'Low Lecture Clarity Score',
        message: `Average clarity rating is ${finalAverages.clarity}/5 across ${finalEvals.length} final evaluations.`,
      });
    }
    if (finalAverages.pace > 0 && finalAverages.pace < 3.2) {
      alerts.push({
        id: 'final-pace',
        severity: 'medium',
        title: 'Teaching Pace Concern',
        message: `Average pace rating is ${finalAverages.pace}/5 across ${finalEvals.length} final evaluations.`,
      });
    }
  }

  const finalSummary = sentimentService.summarizeEvaluations(finalEvals);
  const pulseSummary = sentimentService.summarizeEvaluations(pulseEvals);

  // Latency telemetry (non-identifying)
  const latencies = allEvals.map((e) => Number(e.delivery_latency_ms || 0)).filter((n) => n >= 0).sort((a, b) => a - b);
  const medianLatencyMs = latencies.length ? latencies[Math.floor(latencies.length / 2)] : 0;
  const p95LatencyMs = latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))] : 0;

  return {
    session,
    privacyThreshold: minThreshold,
    integrity: {
      totalCheckIns: attendanceList.length,
      confirmedInitial,
      confirmedFinal,
      roundIssuanceCounts,
      pulseResponses: pulseEvals.length,
      finalResponses: finalEvals.length,
    },
    pulse: {
      count: pulseEvals.length,
      suppressed: pulseSuppressed,
      counts: pulseSuppressed ? null : pulseCounts,
      summary: pulseSuppressed ? null : pulseSummary,
      comments: pulseSuppressed
        ? []
        : pulseEvals
            .filter((e) => e.redacted_comment)
            .map((e) => ({
              eval_id: e.eval_id,
              pulse_choice: e.pulse_choice,
              comment: e.redacted_comment,
              sentiment: e.vader_sentiment,
              score: e.vader_score,
              themes: e.themes,
              time_bucket: e.time_bucket,
            })),
    },
    final: {
      count: finalEvals.length,
      suppressed: finalSuppressed,
      averages: finalSuppressed ? null : finalAverages,
      summary: finalSuppressed ? null : finalSummary,
      responses: finalSuppressed
        ? []
        : finalEvals.map((e) => ({
            eval_id: e.eval_id,
            clarity: e.clarity,
            engagement: e.engagement,
            pace: e.pace,
            overall_quality: e.overall_quality,
            comment: e.redacted_comment,
            sentiment: e.vader_sentiment,
            score: e.vader_score,
            themes: e.themes,
            time_bucket: e.time_bucket,
          })),
    },
    alerts,
    presenceCorroboration: computePresenceCorroboration(session, attendanceList),
    telemetry: {
      medianLatencyMs,
      p95LatencyMs,
    },
  };
}

/**
 * Semester Attendance Compliance Engine (HTU Handbook Reg. 9.1–9.3, Reg. 33.3(ii), Reg. 34)
 * Tracks completed held lectures per course and identifies students who have missed
 * 2 weeks (at_risk warning) or >= 3 weeks (threshold_reached — exam eligibility review).
 */
async function computeCourseAttendanceCompliance(courseId) {
  const course = await dataStore.getCourseById(courseId);
  if (!course) return null;

  const roster = await dataStore.getCourseRoster(courseId);
  const sessions = await dataStore.listSessions({ courseId });
  const heldSessions = sessions.filter(
    (s) => s.status === 'closed' && !(s.exception_mode && !s.lecturer_check_in)
  );
  const heldCount = heldSessions.length;

  const attendedMap = new Map();
  for (const stu of roster) {
    attendedMap.set(stu.user_id, 0);
  }

  for (const s of heldSessions) {
    const attList = await dataStore.listAttendanceForSession(s.session_id);
    const presentIds = new Set(
      attList
        .filter((a) => a.initial_status === 'confirmed' || a.final_status === 'confirmed')
        .map((a) => a.student_id)
    );
    for (const sid of presentIds) {
      if (attendedMap.has(sid)) {
        attendedMap.set(sid, attendedMap.get(sid) + 1);
      }
    }
  }

  const maxWeeks = HTU_ATTENDANCE_POLICY.maxAbsenceWeeksThreshold;
  const warnWeeks = HTU_ATTENDANCE_POLICY.warningAbsenceWeeks;
  const teachingWeeks = HTU_ATTENDANCE_POLICY.teachingWeeksPerSemester;

  let goodCount = 0;
  let atRiskCount = 0;
  let thresholdCount = 0;

  const students = roster.map((stu) => {
    const attended = attendedMap.get(stu.user_id) || 0;
    const missed = Math.max(0, heldCount - attended);
    const attendanceRate = heldCount > 0 ? Math.round((attended / heldCount) * 100) : 100;

    let standing = 'good_standing';
    let standing_label = 'Good Standing';
    let exam_eligible = true;

    if (missed >= maxWeeks) {
      standing = 'threshold_reached';
      standing_label = '3-Week Limit Reached';
      exam_eligible = false;
      thresholdCount++;
    } else if (missed >= warnWeeks) {
      standing = 'at_risk';
      standing_label = `Warning (${missed}/${maxWeeks} Weeks)`;
      exam_eligible = true;
      atRiskCount++;
    } else {
      goodCount++;
    }

    return {
      ...stu,
      faculty: getFacultyForDepartment(stu.department),
      held_sessions: heldCount,
      attended_sessions: attended,
      missed_weeks: missed,
      max_missed_weeks: maxWeeks,
      teaching_weeks: teachingWeeks,
      attendance_rate: attendanceRate,
      standing,
      standing_label,
      exam_eligible,
    };
  });

  return {
    course,
    held_sessions: heldCount,
    teaching_weeks: teachingWeeks,
    max_missed_weeks: maxWeeks,
    counts: {
      enrolled: roster.length,
      good_standing: goodCount,
      at_risk: atRiskCount,
      threshold_reached: thresholdCount,
    },
    students,
  };
}

async function computeStudentAttendanceSummary(studentId) {
  const courses = await dataStore.listCourses({ studentId });
  const summary = [];
  for (const c of courses) {
    const comp = await computeCourseAttendanceCompliance(c.course_id);
    if (!comp) continue;
    const me = comp.students.find((s) => s.user_id === studentId);
    if (me) {
      summary.push({
        course_id: c.course_id,
        course_code: c.code,
        course_title: c.title,
        department: c.department,
        faculty: c.faculty || getFacultyForDepartment(c.department),
        stream: c.stream,
        semester: c.semester,
        held_sessions: me.held_sessions,
        attended_sessions: me.attended_sessions,
        missed_weeks: me.missed_weeks,
        max_missed_weeks: me.max_missed_weeks,
        teaching_weeks: me.teaching_weeks,
        attendance_rate: me.attendance_rate,
        standing: me.standing,
        standing_label: me.standing_label,
        exam_eligible: me.exam_eligible,
      });
    }
  }
  return summary;
}

module.exports = {
  computePresenceCorroboration,
  buildSessionDashboard,
  computeCourseAttendanceCompliance,
  computeStudentAttendanceSummary,
};
