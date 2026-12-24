/**
 * Day 5 — Online Session (60s Link) & Lecturer-Absence Exception Verification (O2)
 *
 * Spawns an isolated in-memory Express server on a free port and verifies:
 *   Flow A: Online session (Google Meet), 60s signed link, na_online check-in
 *           (no GPS), stream isolation (403), tampered (400) & expired (410)
 *           tokens, confirmation, anonymous pulse evaluation.
 *   Flow B: Lecturer-absence exception activation, role enforcement (403 for
 *           non-lecturer), exception_mode flag, student 'absent' corroboration,
 *           and audit log entry.
 *
 * Run: node server/scripts/day5-online-exception-verify.js
 */
const { spawn } = require('child_process');
const path = require('path');
process.env.JWT_SECRET = 'day5-verify-secret';
const tokenService = require('../services/tokenService');

const PORT = 5055;
const BASE = `http://localhost:${PORT}`;

let passed = 0;
let failed = 0;

function assert(cond, label, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`  [PASS] ${label}`);
  } else {
    failed += 1;
    console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function req(url, options = {}) {
  const res = await fetch(`${BASE}${url}`, options);
  const text = await res.text();
  let json = {};
  try { json = JSON.parse(text); } catch { /* ignore */ }
  return { status: res.status, json };
}

async function waitForServer(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const { status, json } = await req('/api/health');
      if (status === 200 && json.status === 'ok') return json;
    } catch { /* retrying */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Timed out waiting for isolated API server.');
}

async function login(identifier, password = 'Password@123') {
  const { status, json } = await req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  if (status !== 200 || !json.token) {
    throw new Error(`Login failed for ${identifier}: ${status}`);
  }
  return { token: json.token, user: json.user };
}

async function main() {
  const serverPath = path.join(__dirname, '..', 'server.js');
  const child = spawn(process.execPath, [serverPath], {
    env: {
      ...process.env,
      PORT: String(PORT),
      DATABASE_URL: '', // Force isolated in-memory demo mode
      JWT_SECRET: 'day5-verify-secret',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    const health = await waitForServer();
    assert(health.dbMode === 'memory', 'Isolated server started in memory mode');

    const lect = await login('lecturer@htu.edu.gh');
    const hod = await login('hod.cs@htu.edu.gh');
    const dean = await login('dean.fast@htu.edu.gh');
    const wkdStu = await login('0322080091@htu.edu.gh');
    const regStu = await login('0322080011@htu.edu.gh');

    const auth = (t) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${t}`,
    });

    // Fetch CS courses
    const coursesRes = await req('/api/courses', { headers: auth(lect.token) });
    const bcsc405 = (coursesRes.json.data || []).find((c) => c.code === 'BCSC 405');
    const bcsc401 = (coursesRes.json.data || []).find((c) => c.code === 'BCSC 401');
    assert(Boolean(bcsc405 && bcsc401), 'Found BCSC 405 (Weekend) and BCSC 401 (Regular)');

    // ─── FLOW A: ONLINE SESSION (60s EXPIRING LINK) ─────────────────────────
    console.log('\n--- Flow A: Online Session (60s Link) End-to-End ---');
    const nowIso = new Date().toISOString();
    const endIso = new Date(Date.now() + 2 * 3600_000).toISOString();

    const onlineCreate = await req('/api/sessions', {
      method: 'POST',
      headers: auth(lect.token),
      body: JSON.stringify({
        course_id: bcsc405.course_id,
        title: 'Day 5 Online Verification Lecture',
        delivery_mode: 'online',
        meeting_platform: 'Google Meet',
        meeting_url: 'https://meet.google.com/htu-bcsc-405',
        scheduled_start: nowIso,
        scheduled_end: endIso,
        auto_activate: true,
      }),
    });
    const onlineSession = onlineCreate.json.data;
    assert(onlineCreate.status === 201 && onlineSession.delivery_mode === 'online', 'Online session created (Google Meet)');
    assert(onlineSession.status === 'active', 'Online session auto-activated');

    // Generate 60s signed link token
    const tokRes = await req(`/api/sessions/${onlineSession.session_id}/dynamic-token?purpose=checkin`, {
      headers: auth(lect.token),
    });
    const signed = tokRes.json.data;
    const ttlSec = Math.round((new Date(signed.expiresAt).getTime() - Date.now()) / 1000);
    assert(tokRes.status === 200 && signed.token && ttlSec >= 45 && ttlSec <= 65, `60s online link token issued (ttl≈${ttlSec}s)`);

    // Resolve public token metadata
    const resolveRes = await req(`/api/sessions/public/resolve-token?token=${encodeURIComponent(signed.token)}`);
    assert(
      resolveRes.status === 200 &&
        resolveRes.json.data?.session?.delivery_mode === 'online' &&
        resolveRes.json.data?.session?.meeting_platform === 'Google Meet',
      'Public resolve-token returns online Google Meet metadata'
    );

    // Tampered token -> 400
    const tamperedToken = `${signed.token.slice(0, -3)}xxx`;
    const tamperedRes = await req(`/api/sessions/public/resolve-token?token=${encodeURIComponent(tamperedToken)}`);
    assert(tamperedRes.status === 400, 'Tampered online link token rejected (400)');

    // Expired token -> 410
    const expiredSig = tokenService.signDynamicToken({
      sessionId: onlineSession.session_id,
      signingKeyRef: onlineSession.signing_key_ref,
      purpose: 'checkin',
      intervalSec: -10, // already expired
    });
    const expiredRes = await req(`/api/sessions/public/resolve-token?token=${encodeURIComponent(expiredSig.token)}`);
    assert(expiredRes.status === 410 && expiredRes.json.expired === true, 'Expired 60s online link rejected (410)');

    // Regular student tries to join Weekend online session -> 403
    const crossCheckIn = await req('/api/attendance/check-in', {
      method: 'POST',
      headers: auth(regStu.token),
      body: JSON.stringify({ token: signed.token, location: null, presence_report: 'present' }),
    });
    assert(crossCheckIn.status === 403, 'Regular student blocked from Weekend online session (403)');

    // Weekend student checks in with NO GPS -> na_online
    const okCheckIn = await req('/api/attendance/check-in', {
      method: 'POST',
      headers: auth(wkdStu.token),
      body: JSON.stringify({ token: signed.token, location: null, presence_report: 'present' }),
    });
    const att = okCheckIn.json.data?.attendance;
    assert(
      okCheckIn.status === 201 && att?.proximity_class === 'na_online' && att?.distance_d === null,
      'Online check-in succeeded without GPS (proximity_class=na_online)'
    );

    // Lecturer confirms student attendance
    const confirmRes = await req(`/api/attendance/${att.attendance_id}/confirm`, {
      method: 'PATCH',
      headers: auth(lect.token),
      body: JSON.stringify({ status: 'confirmed', phase: 'initial' }),
    });
    assert(confirmRes.status === 200 && confirmRes.json.data?.initial_status === 'confirmed', 'Lecturer confirmed online attendee');

    // Open pulse round -> issue single-use credential -> redeem anonymously
    const roundRes = await req(`/api/sessions/${onlineSession.session_id}/rounds`, {
      method: 'POST',
      headers: auth(lect.token),
      body: JSON.stringify({ round_type: 'pulse', prompt: 'Is audio clear on Google Meet?' }),
    });
    const roundId = roundRes.json.data?.round_id;
    assert(roundRes.status === 201 && Boolean(roundId), 'Pulse round opened on online session');

    const credRes = await req('/api/credentials/issue', {
      method: 'POST',
      headers: auth(wkdStu.token),
      body: JSON.stringify({ sessionId: onlineSession.session_id, roundId }),
    });
    const anonToken = credRes.json.data?.anonymousToken || credRes.json.data?.token;
    assert(credRes.status === 201 && Boolean(anonToken), 'Single-use anonymous credential issued for online pulse');

    const redeemRes = await req('/api/anonymous/evaluations/redeem', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        anonymousToken: anonToken,
        clarity: 5,
        engagement: 4,
        pace: 4,
        overall_quality: 5,
        comment: 'Google Meet audio and slides were clear.',
      }),
    });
    assert(redeemRes.status === 201, 'Anonymous online pulse evaluation redeemed (no auth header)');

    // ─── FLOW B: LECTURER-ABSENCE EXCEPTION WORKFLOW ────────────────────────
    console.log('\n--- Flow B: Lecturer-Absence Exception Workflow ---');
    const excCreate = await req('/api/sessions', {
      method: 'POST',
      headers: auth(lect.token),
      body: JSON.stringify({
        course_id: bcsc401.course_id,
        title: 'Day 5 Exception Workflow Lecture',
        delivery_mode: 'in_person',
        scheduled_start: nowIso,
        scheduled_end: endIso,
        auto_activate: false,
      }),
    });
    const excSession = excCreate.json.data;
    assert(excCreate.status === 201 && excSession.status === 'scheduled' && !excSession.lecturer_check_in, 'Scheduled session created without lecturer check-in');

    // Non-lecturers cannot trigger exception-activate
    const hodExc = await req(`/api/sessions/${excSession.session_id}/exception-activate`, {
      method: 'POST',
      headers: auth(hod.token),
    });
    const deanExc = await req(`/api/sessions/${excSession.session_id}/exception-activate`, {
      method: 'POST',
      headers: auth(dean.token),
    });
    assert(hodExc.status === 403 && deanExc.status === 403, 'HOD and Dean blocked from exception-activate (403)');

    // Lecturer activates exception mode
    const actExc = await req(`/api/sessions/${excSession.session_id}/exception-activate`, {
      method: 'POST',
      headers: auth(lect.token),
    });
    assert(
      actExc.status === 200 && actExc.json.data?.status === 'active' && actExc.json.data?.exception_mode === true,
      'Exception activation set status=active & exception_mode=true'
    );

    // Student checks in and reports lecturer absent
    const excTokRes = await req(`/api/sessions/${excSession.session_id}/dynamic-token?purpose=checkin`, {
      headers: auth(lect.token),
    });
    const excCheckIn = await req('/api/attendance/check-in', {
      method: 'POST',
      headers: auth(regStu.token),
      body: JSON.stringify({
        token: excTokRes.json.data.token,
        location: null,
        presence_report: 'absent',
      }),
    });
    assert(
      excCheckIn.status === 201 && excCheckIn.json.data?.attendance?.presence_report === 'absent',
      'Student submitted lecturer-absence corroboration (presence_report=absent)'
    );

    // Verify HOD monitor records the exception audit event
    const monitorRes = await req('/api/analytics/departmental-monitor', { headers: auth(hod.token) });
    const hasAudit = (monitorRes.json.data?.recentLogs || []).some(
      (l) => l.action === 'ACTIVATE_EXCEPTION_SESSION' && l.target_id === excSession.session_id
    );
    assert(hasAudit, 'Audit log recorded ACTIVATE_EXCEPTION_SESSION');

    console.log(`\nDay 5 Summary: ${passed} passed, ${failed} failed.`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    child.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('day5-online-exception-verify failed:', err.message);
  process.exit(1);
});
