// End-to-End Chapter 3 Verification Script (runs against live server on port 5099)
// Usage:
//   node server/scripts/e2e-verify.js            # offline in-memory mode
//   node server/scripts/e2e-verify.js --postgres # live Supabase PostgreSQL mode
const { spawn } = require('child_process');
const path = require('path');

const USE_POSTGRES = process.argv.includes('--postgres');

if (USE_POSTGRES) {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  if (!process.env.DATABASE_URL && !process.env.SUPABASE_DB_URL) {
    console.error('[E2E] Missing DATABASE_URL (or SUPABASE_DB_URL) in server/.env for --postgres mode.');
    process.exit(1);
  }
}

const childEnv = USE_POSTGRES
  ? { ...process.env, PORT: '5099' }
  : { ...process.env, PORT: '5099', DATABASE_URL: '', SUPABASE_DB_URL: '' };

const S1_ID = '55555555-5555-4555-8555-555555555501';
const R1_ID = '66666666-6666-4666-8666-666666666601';
const STU1_ID = '22222222-2222-4222-8222-222222222201';
const LECT1_ID = '11111111-1111-4111-8111-111111111104';

const ALL_TABLES = [
  'users',
  'venues',
  'courses',
  'course_enrolments',
  'sessions',
  'session_rounds',
  'attendance',
  'round_issuances',
  'system_logs',
  'anonymous_credentials',
  'evaluations',
];

async function createPgPool() {
  if (!USE_POSTGRES) return null;
  const { Pool } = require('pg');
  const dbUrl = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
  return new Pool({
    connectionString: dbUrl,
    ssl: { rejectUnauthorized: false },
  });
}

async function cleanupScratchRows(pool) {
  if (!pool) return;
  await pool.query(
    'DELETE FROM attendance WHERE session_id = $1 AND student_id = $2',
    [S1_ID, STU1_ID]
  );
  await pool.query('DELETE FROM anonymous_credentials WHERE round_id = $1', [R1_ID]);
  await pool.query('DELETE FROM evaluations WHERE round_id = $1', [R1_ID]);
  await pool.query(
    `DELETE FROM system_logs
      WHERE actor_id = $1
        AND action = 'CONFIRM_ATTENDANCE_INITIAL'
        AND target_id NOT IN ($2, $3, $4)`,
    [
      LECT1_ID,
      '77777777-7777-4777-8777-777777777701',
      '77777777-7777-4777-8777-777777777702',
      '77777777-7777-4777-8777-777777777703',
    ]
  );
}

async function verifyPrivacyBoundary(pool, assert) {
  const { rows: rlsRows } = await pool.query(
    `SELECT tablename, rowsecurity
       FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename = ANY($1::text[])`,
    [ALL_TABLES]
  );
  const rlsMap = new Map(rlsRows.map((r) => [r.tablename, r.rowsecurity]));
  const missingRls = ALL_TABLES.filter((t) => rlsMap.get(t) !== true);
  assert(
    missingRls.length === 0,
    `Row-Level Security (RLS) enabled on all ${ALL_TABLES.length} tables` +
      (missingRls.length ? ` (missing: ${missingRls.join(', ')})` : '')
  );

  const { rows: colRows } = await pool.query(
    `SELECT table_name, column_name
       FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name IN ('anonymous_credentials', 'evaluations')`
  );
  const colsByTable = {
    anonymous_credentials: new Set(),
    evaluations: new Set(),
  };
  for (const r of colRows) {
    colsByTable[r.table_name].add(r.column_name);
  }

  const forbiddenShared = ['student_id', 'attendance_id', 'issuance_id'];
  const badCredCols = forbiddenShared.filter((c) => colsByTable.anonymous_credentials.has(c));
  const badEvalCols = [...forbiddenShared, 'cred_id', 'token_hash'].filter((c) =>
    colsByTable.evaluations.has(c)
  );
  assert(
    badCredCols.length === 0 && badEvalCols.length === 0,
    'Privacy boundary verified (no identity columns in anonymous_credentials or evaluations)'
  );
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = 'http://127.0.0.1:5099/api';

async function api(method, url, body, token) {
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

(async () => {
  const pool = await createPgPool();
  if (pool) {
    await cleanupScratchRows(pool);
  }

  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let ready = false;
  srv.stdout.on('data', (d) => {
    const s = d.toString();
    if (s.includes('Server listening')) ready = true;
  });
  srv.stderr.on('data', (d) => process.stderr.write('[SRV ERR] ' + d.toString()));

  const assert = (cond, msg) => {
    if (!cond) throw new Error('ASSERT FAILED: ' + msg);
    console.log('  [PASS]', msg);
  };

  try {
    const maxPolls = USE_POSTGRES ? 75 : 30;
    for (let i = 0; i < maxPolls && !ready; i++) await wait(200);
    if (!ready) throw new Error('Server did not start in time.');

    const expectedDbMode = USE_POSTGRES ? 'postgres' : 'memory';

    // 1. Health check
    const h = await api('GET', '/health');
    assert(
      h.status === 200 && h.data.status === 'ok' && h.data.dbMode === expectedDbMode,
      `Health check ok (dbMode=${h.data.dbMode})`
    );

    // 2. Lecturer login
    const lecLogin = await api('POST', '/auth/login', { identifier: 'lecturer@htu.edu.gh', password: 'Password@123' });
    assert(lecLogin.status === 200 && lecLogin.data.token, 'Lecturer authenticated');
    const lecToken = lecLogin.data.token;

    // 3. Get active session & generate rotating 30s QR token
    const sessRes = await api('GET', '/sessions', null, lecToken);
    const activeInPerson = sessRes.data.data.find((s) => s.delivery_mode === 'in_person' && s.status === 'active');
    assert(Boolean(activeInPerson), `Active in-person session found (${activeInPerson.course.code})`);

    const dynRes = await api('GET', `/sessions/${activeInPerson.session_id}/dynamic-token?purpose=checkin`, null, lecToken);
    assert(dynRes.status === 200 && dynRes.data.data.token && dynRes.data.data.qrDataUrl.startsWith('data:image/png'), 'Dynamic 30s HMAC-SHA256 QR generated');
    const dynToken = dynRes.data.data.token;

    // 4. Enrolled student login + High-Priority GPS Check-In (inside CS-LAB-1 R=20m)
    const stuLogin = await api('POST', '/auth/login', { identifier: '0322080011@htu.edu.gh', password: 'Password@123' });
    const stuToken = stuLogin.data.token;
    assert(stuLogin.status === 200 && stuToken, 'CS Regular student authenticated');

    const checkIn = await api('POST', '/attendance/check-in', {
      token: dynToken,
      location: { latitude: 6.59786, longitude: 0.46483, accuracy: 6.5, timestamp: Date.now() },
      presence_report: 'present',
    }, stuToken);
    assert(checkIn.status === 201 && checkIn.data.data.attendance.proximity_class === 'high', `Enrolled student checked in -> proximity_class=${checkIn.data.data.attendance.proximity_class}`);
    const attId = checkIn.data.data.attendance.attendance_id;

    // 5. Non-enrolled Electrical Engineering student blocked (403)
    const eeLogin = await api('POST', '/auth/login', { identifier: '0322050044@htu.edu.gh', password: 'Password@123' });
    const eeCheck = await api('POST', '/attendance/check-in', {
      token: dynToken,
      location: { latitude: 6.59786, longitude: 0.46483, accuracy: 6.5, timestamp: Date.now() },
    }, eeLogin.data.token);
    assert(eeCheck.status === 403, 'Cross-department / non-enrolled student strictly blocked (403)');

    // 6. Lecturer confirms student initial attendance
    const conf = await api('PATCH', `/attendance/${attId}/confirm`, { phase: 'initial', status: 'confirmed', sessionId: activeInPerson.session_id }, lecToken);
    assert(conf.status === 200 && conf.data.data.initial_status === 'confirmed', 'Verifier confirmed named student attendance');

    // 7. Confirmed student claims single-use anonymous credential for open pulse round
    const cred = await api('POST', '/credentials/issue', { sessionId: activeInPerson.session_id }, stuToken);
    assert(cred.status === 201 && cred.data.data.anonymousToken, 'Single-use anonymous credential issued');
    const rawAnonToken = cred.data.data.anonymousToken;

    // 8. Duplicate credential issuance in same round blocked (409)
    const dupCred = await api('POST', '/credentials/issue', { sessionId: activeInPerson.session_id }, stuToken);
    assert(dupCred.status === 409, 'Duplicate credential issuance in same round blocked (409)');

    // 9. Strictly unauthenticated anonymous redemption (NO Authorization header!) + PII redaction + VADER
    const redeem = await api('POST', '/anonymous/evaluations/redeem', {
      anonymousToken: rawAnonToken,
      pulseChoice: 'clarify',
      comment: 'Great examples but slow down slightly, contact me at 0241234567 or 0322080011',
    });
    assert(redeem.status === 201 && redeem.data.data.sentiment, `Unauthenticated anonymous redemption succeeded (VADER=${redeem.data.data.sentiment})`);

    // 10. Replay of burned credential blocked (403)
    const replay = await api('POST', '/anonymous/evaluations/redeem', {
      anonymousToken: rawAnonToken,
      pulseChoice: 'proceed',
    });
    assert(replay.status === 403, 'Replay of already-burned anonymous credential blocked (403)');

    // 11. Dashboard & Departmental Monitor check
    const dash = await api('GET', `/sessions/${activeInPerson.session_id}/dashboard`, null, lecToken);
    assert(dash.status === 200 && dash.data.data.pulse.count === 1 && dash.data.data.pulse.suppressed === true, 'Privacy suppression enforced (< 3 responses)');

    const hodLogin = await api('POST', '/auth/login', { identifier: 'hod.cs@htu.edu.gh', password: 'Password@123' });
    const mon = await api('GET', '/analytics/departmental-monitor', null, hodLogin.data.token);
    assert(mon.status === 200 && mon.data.data.sessions.length >= 3, 'HOD Departmental Presence Monitor verified');

    // 11a. HTU Academic & Administrative Chain RBAC verification (no Course Rep / session_operator)
    const deanLogin = await api('POST', '/auth/login', { identifier: 'dean.fast@htu.edu.gh', password: 'Password@123' });
    assert(deanLogin.status === 200 && deanLogin.data.user.role === 'dean_faculty', 'Dean of Faculty (FAST) authenticated');

    const deanMon = await api('GET', '/analytics/departmental-monitor', null, deanLogin.data.token);
    const deanWriteCourse = await api('POST', '/courses', {
      code: 'BCSC 407',
      title: 'Unauthorized Dean Course Write',
      semester: '2026/2027 Sem 1',
      stream: 'Regular',
    }, deanLogin.data.token);
    const deanExecQr = await api('GET', `/sessions/${activeInPerson.session_id}/dynamic-token?purpose=checkin`, null, deanLogin.data.token);
    assert(
      deanMon.status === 200 && deanWriteCourse.status === 403 && deanExecQr.status === 403,
      'Dean of Faculty has faculty-scoped read oversight (200) and is strictly read-only on courses & live QR (403)'
    );

    const hodExecQr = await api('GET', `/sessions/${activeInPerson.session_id}/dynamic-token?purpose=checkin`, null, hodLogin.data.token);
    const hodWriteVenue = await api('POST', '/venues', {
      code: 'TEST-HOD',
      name: 'Unauthorized HOD Venue Write',
      building: 'Asogli Block',
      latitude: 6.597,
      longitude: 0.464,
    }, hodLogin.data.token);
    const lecWriteCourse = await api('POST', '/courses', {
      code: 'BCSC 407',
      title: 'Lecturer Cannot Create Departmental Course',
      semester: '2026/2027 Sem 1',
      stream: 'Regular',
    }, lecToken);
    const adminLogin = await api('POST', '/auth/login', { identifier: 'admin@htu.edu.gh', password: 'Password@123' });
    const adminUsers = await api('GET', '/auth/users', null, adminLogin.data.token);
    const adminExecQr = await api('GET', `/sessions/${activeInPerson.session_id}/dynamic-token?purpose=checkin`, null, adminLogin.data.token);
    assert(
      hodExecQr.status === 403 &&
        hodWriteVenue.status === 403 &&
        lecWriteCourse.status === 403 &&
        adminUsers.status === 200 &&
        adminExecQr.status === 403 &&
        !adminUsers.data.data.some((u) => u.role === 'session_operator'),
      'HTU separation of duties verified (ICT Admin: users/venues; HOD: courses; Lecturer: exclusive live sessions/QR; zero Course Rep)'
    );

    // 11a2. Multi-faculty & unassigned staff verification + strict HOD department scoping
    const qaLogin = await api('POST', '/auth/login', { identifier: 'qa@htu.edu.gh', password: 'Password@123' });
    const deanFoeLogin = await api('POST', '/auth/login', { identifier: 'dean.foe@htu.edu.gh', password: 'Password@123' });
    const hodEeeLogin = await api('POST', '/auth/login', { identifier: 'hod.eee@htu.edu.gh', password: 'Password@123' });
    const foeCourses = await api('GET', '/courses', null, deanFoeLogin.data.token);
    const adminCourses = await api('GET', '/courses', null, adminLogin.data.token);
    const hodCsCourses = await api('GET', '/courses', null, hodLogin.data.token);
    const hodCsSessions = await api('GET', '/sessions', null, hodLogin.data.token);
    const hodEeeBlockedCourse = await api('GET', `/courses/${activeInPerson.course_id}`, null, hodEeeLogin.data.token);
    const hodEeeBlockedSession = await api('GET', `/sessions/${activeInPerson.session_id}`, null, hodEeeLogin.data.token);
    const hodEeeBlockedAtt = await api('GET', `/attendance/session/${activeInPerson.session_id}`, null, hodEeeLogin.data.token);
    assert(
      adminLogin.data.user.faculty === null &&
        adminLogin.data.user.department === null &&
        qaLogin.data.user.faculty === null &&
        qaLogin.data.user.department === null &&
        lecLogin.data.user.faculty === null &&
        lecLogin.data.user.department === null &&
        deanLogin.data.user.faculty === 'Faculty of Applied Sciences and Technology' &&
        deanLogin.data.user.department === null &&
        deanFoeLogin.data.user.faculty === 'Faculty of Engineering' &&
        deanFoeLogin.data.user.department === null &&
        foeCourses.data.data.every((c) => c.department === 'Electrical/Electronic Engineering') &&
        hodCsCourses.data.data.every((c) => c.department === 'Computer Science') &&
        hodCsSessions.data.data.every((s) => s.course?.department === 'Computer Science') &&
        hodEeeBlockedCourse.status === 403 &&
        hodEeeBlockedSession.status === 403 &&
        hodEeeBlockedAtt.status === 403 &&
        adminCourses.data.data.length >= 5,
      'Central staff/lecturers have no fixed unit, Deans are faculty-only, and HODs are strictly scoped to their own department (403 on cross-dept access)'
    );

    // 11b. HTU Handbook & 6-faculty alignment checks (Reg. 40 course-code parity, Reg. 9.2 3-week absence watchlist)
    const metaRes = await api('GET', '/courses/handbook-meta', null, lecToken);
    assert(
      metaRes.status === 200 &&
        metaRes.data.data.faculties.length === 6 &&
        metaRes.data.data.buildings.includes('Computer Science Department (Octagon)') &&
        metaRes.data.data.attendancePolicy.maxAbsenceWeeksThreshold === 3,
      'HTU Handbook metadata verified (6 academic divisions, Octagon building, 3-week rule)'
    );

    const badCourse = await api('POST', '/courses', {
      code: 'BCSC 402',
      title: 'Test Semester Parity Validation',
      semester: '2026/2027 Sem 1',
      stream: 'Regular',
    }, hodLogin.data.token);
    assert(
      badCourse.status === 400 && badCourse.data.code === 'INVALID_COURSE_CODE',
      'HOD course creation enforced Reg. 40 semester parity check (rejected BCSC 402 in Sem 1 -> 400)'
    );

    const flagged = mon.data.data.attendanceCompliance?.flaggedStudents || [];
    const selormFlag = flagged.find((f) => f.full_name === 'Selorm Worlanyo' && f.course_code === 'BCSC 401');
    const kofiFlag = flagged.find((f) => f.full_name === 'Kofi Dzakpasu' && f.course_code === 'BCSC 401');
    assert(
      Boolean(selormFlag && selormFlag.standing === 'threshold_reached' && selormFlag.missed_weeks === 3) &&
        Boolean(kofiFlag && kofiFlag.standing === 'at_risk' && kofiFlag.missed_weeks === 2),
      '3-week cumulative absence watchlist flagged Selorm (3/3) and Kofi (2/3)'
    );

    const stuSummary = await api('GET', '/attendance/my-summary', null, stuToken);
    const bcsc401Me = (stuSummary.data.data?.courses || []).find((c) => c.course_code === 'BCSC 401');
    assert(
      stuSummary.status === 200 &&
        Boolean(bcsc401Me && bcsc401Me.standing === 'good_standing' && bcsc401Me.missed_weeks === 0 && bcsc401Me.attended_sessions === 3),
      'Student attendance summary confirmed BCSC 401 Good Standing (3/3 attended, 0 missed)'
    );

    // 12. Schema privacy-boundary & RLS verification (postgres mode only)
    if (pool) {
      await verifyPrivacyBoundary(pool, assert);
    }

    console.log(`\nALL CHAPTER-3 E2E VERIFICATION CHECKS PASSED (${expectedDbMode.toUpperCase()} MODE)!`);
  } finally {
    srv.kill();
    if (pool) {
      await cleanupScratchRows(pool).catch((err) =>
        console.error('[E2E] Cleanup warning:', err.message)
      );
      await pool.end().catch(() => {});
    }
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
