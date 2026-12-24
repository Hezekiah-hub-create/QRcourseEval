/**
 * Day 4 — Attendance Verification & Geofence Field Test Harness (O2)
 *
 * Tests the live Haversine distance & Table 3.1 conservative uncertainty-interval
 * proximity screening rules in server/services/geofenceService.js against:
 *   1. 12 deterministic reference & boundary scenarios across calibrated HTU venues
 *   2. Priority sorting order for the lecturer's named attendance register
 *   3. Optional real-device GPS readings loaded from docs/progress/day4_gps_readings.csv
 *
 * Generates:
 *   docs/progress/Day4_Geofence_Field_Test.md
 *
 * Run: node server/scripts/geofence-field-test.js
 */
const fs = require('fs');
const path = require('path');
const {
  evaluateProximity,
  sortAttendanceByProximity,
} = require('../services/geofenceService');

const VENUES = {
  'CS-LAB-1': { code: 'CS-LAB-1', name: 'Octagon Computer Science Lab 1', latitude: 6.59785, longitude: 0.46482, radius_r: 20 },
  'OCT-A': { code: 'OCT-A', name: 'Octagon Lecture Hall A', latitude: 6.59840, longitude: 0.46515, radius_r: 25 },
  'ASO-LH-2': { code: 'ASO-LH-2', name: 'Asogli Block Lecture Hall 2', latitude: 6.59730, longitude: 0.46410, radius_r: 20 },
  'AFETI-AUD': { code: 'AFETI-AUD', name: 'G.M. Afeti Auditorium', latitude: 6.59690, longitude: 0.46560, radius_r: 35 },
  'AFAD-LH-1': { code: 'AFAD-LH-1', name: 'Afadjato Block Lecture Hall 1', latitude: 6.59760, longitude: 0.46445, radius_r: 25 },
};

// Offset helper: 1 degree latitude ~= 111,195 m
const latOffset = (metres) => metres / 111195;

const now = Date.now();
const SYNTHETIC_CASES = [
  {
    id: 'FT-01',
    label: 'Seated centre of CS-LAB-1 (good GPS fix)',
    deliveryMode: 'in_person',
    venue: VENUES['CS-LAB-1'],
    location: { latitude: 6.59785, longitude: 0.46482, accuracy: 6, timestamp: now },
    expected: 'high',
    fallback: 'Auto-ranked first; lecturer confirms name',
  },
  {
    id: 'FT-02',
    label: 'Back row CS-LAB-1 (d≈10m, u=8m, d+u=18≤20)',
    deliveryMode: 'in_person',
    venue: VENUES['CS-LAB-1'],
    location: { latitude: 6.59785 + latOffset(10), longitude: 0.46482, accuracy: 8, timestamp: now },
    expected: 'high',
    fallback: 'Auto-ranked first; lecturer confirms name',
  },
  {
    id: 'FT-03',
    label: 'Exact upper boundary (d≈12m, u=8m, d+u=20≤20)',
    deliveryMode: 'in_person',
    venue: VENUES['CS-LAB-1'],
    location: { latitude: 6.59785 + latOffset(12), longitude: 0.46482, accuracy: 8, timestamp: now },
    expected: 'high',
    fallback: 'Boundary pass; confirm on register',
  },
  {
    id: 'FT-04',
    label: 'Indoor GPS drift inside CS-LAB-1 (d≈5m, u=25m)',
    deliveryMode: 'in_person',
    venue: VENUES['CS-LAB-1'],
    location: { latitude: 6.59785 + latOffset(5), longitude: 0.46482, accuracy: 25, timestamp: now },
    expected: 'uncertain',
    fallback: 'Retry fresh GPS reading or supervised check',
  },
  {
    id: 'FT-05',
    label: 'Corridor just outside CS-LAB-1 (d≈22m, u=6m)',
    deliveryMode: 'in_person',
    venue: VENUES['CS-LAB-1'],
    location: { latitude: 6.59785 + latOffset(22), longitude: 0.46482, accuracy: 6, timestamp: now },
    expected: 'uncertain',
    fallback: 'Straddles R=20m; request fresh fix / visual check',
  },
  {
    id: 'FT-06',
    label: 'Nearby car park / outside radius (d≈45m, u=10m)',
    deliveryMode: 'in_person',
    venue: VENUES['CS-LAB-1'],
    location: { latitude: 6.59785 + latOffset(45), longitude: 0.46482, accuracy: 10, timestamp: now },
    expected: 'low',
    fallback: 'Hold for review / retry check-in',
  },
  {
    id: 'FT-07',
    label: 'Off-campus spoof / distant fix (d≈350m, u=15m)',
    deliveryMode: 'in_person',
    venue: VENUES['AFETI-AUD'],
    location: { latitude: 6.59690 + latOffset(350), longitude: 0.46560, accuracy: 15, timestamp: now },
    expected: 'low',
    fallback: 'Held at bottom of register; blocked unless lecturer overrides',
  },
  {
    id: 'FT-08',
    label: 'GPS permission denied (location = null)',
    deliveryMode: 'in_person',
    venue: VENUES['OCT-A'],
    location: null,
    expected: 'uncertain',
    fallback: 'Supervised fallback — lecturer confirms verbally/ID',
  },
  {
    id: 'FT-09',
    label: 'Missing horizontal accuracy u (accuracy = null)',
    deliveryMode: 'in_person',
    venue: VENUES['ASO-LH-2'],
    location: { latitude: 6.59730, longitude: 0.46410, accuracy: null, timestamp: now },
    expected: 'uncertain',
    fallback: 'Conservative downgrade; supervised check',
  },
  {
    id: 'FT-10',
    label: 'Stale cached GPS reading (180s old > 120s limit)',
    deliveryMode: 'in_person',
    venue: VENUES['AFAD-LH-1'],
    location: { latitude: 6.59760, longitude: 0.46445, accuracy: 5, timestamp: now - 180_000 },
    expected: 'uncertain',
    fallback: 'Reject stale cache; ask for fresh GPS reading',
  },
  {
    id: 'FT-11',
    label: 'Inside large auditorium AFETI-AUD (d≈20m, u=10m, R=35m)',
    deliveryMode: 'in_person',
    venue: VENUES['AFETI-AUD'],
    location: { latitude: 6.59690 + latOffset(20), longitude: 0.46560, accuracy: 10, timestamp: now },
    expected: 'high',
    fallback: 'Fits inside R=35m; review first',
  },
  {
    id: 'FT-12',
    label: 'Online Google Meet lecture (60s expiring link)',
    deliveryMode: 'online',
    venue: null,
    location: null,
    expected: 'na_online',
    fallback: 'Confirm via meeting participant list',
  },
];

function parseRealCsv(csvPath) {
  if (!fs.existsSync(csvPath)) return [];
  const raw = fs.readFileSync(csvPath, 'utf8').trim();
  const lines = raw.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#'));
  if (lines.length <= 1) return [];
  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    const parts = lines[i].split(',').map((v) => v.trim());
    const obj = {};
    header.forEach((h, idx) => { obj[h] = parts[idx] ?? ''; });
    if (!obj.latitude || !obj.longitude || !obj.venue_code) continue;
    const venue = VENUES[obj.venue_code];
    if (!venue) continue;
    rows.push({
      id: obj.reading_id || `REAL-${String(rows.length + 1).padStart(2, '0')}`,
      label: obj.location_note || `Real reading at ${obj.venue_code}`,
      deliveryMode: 'in_person',
      venue,
      location: {
        latitude: Number(obj.latitude),
        longitude: Number(obj.longitude),
        accuracy: obj.accuracy_m !== '' ? Number(obj.accuracy_m) : null,
        timestamp: Date.now(),
      },
      expected: obj.expected_band || '',
      device: obj.device || 'Smartphone',
    });
  }
  return rows;
}

function main() {
  let passed = 0;
  const results = [];

  for (const tc of SYNTHETIC_CASES) {
    const res = evaluateProximity({
      deliveryMode: tc.deliveryMode,
      venue: tc.venue,
      location: tc.location,
    });
    const ok = res.proximity_class === tc.expected;
    if (ok) passed += 1;
    results.push({ ...tc, result: res, ok });
  }

  // Test sorting order: high/na_online -> uncertain -> low
  const shuffled = [
    { id: 'L', proximity_class: 'low', distance_d: 45, checked_in_at: '2026-12-23T09:00:01Z' },
    { id: 'U', proximity_class: 'uncertain', distance_d: 5, checked_in_at: '2026-12-23T09:00:02Z' },
    { id: 'H', proximity_class: 'high', distance_d: 10, checked_in_at: '2026-12-23T09:00:03Z' },
    { id: 'O', proximity_class: 'na_online', distance_d: null, checked_in_at: '2026-12-23T09:00:04Z' },
  ];
  const sorted = sortAttendanceByProximity(shuffled).map((r) => r.proximity_class);
  const sortOk = sorted[0] === 'high' && sorted[1] === 'na_online' && sorted[2] === 'uncertain' && sorted[3] === 'low';

  const csvPath = path.join(__dirname, '..', '..', 'docs', 'progress', 'day4_gps_readings.csv');
  const realReadings = parseRealCsv(csvPath);
  const realResults = realReadings.map((tc) => ({
    ...tc,
    result: evaluateProximity({ deliveryMode: tc.deliveryMode, venue: tc.venue, location: tc.location }),
  }));

  // Write Markdown field-test record
  const mdLines = [
    '# Day 4 — Attendance Verification & Geofence Field Test Record (2026-12-23)',
    '',
    '**Objective:** O2 — Dynamic QR, accuracy-aware geofencing (Table 3.1), named reconciliation & supervised fallback.',
    '',
    '## 1. Automated Screening & Boundary Test Matrix',
    '',
    `Result: **${passed}/${SYNTHETIC_CASES.length}** screening cases passed | Priority sort check: **${sortOk ? 'PASS' : 'FAIL'}**`,
    '',
    '| ID | Scenario | Venue (R) | d (m) | u (m) | Interval [max(0,d-u), d+u] | Expected | Actual | Pass | Supervised Fallback |',
    '| --- | --- | --- | ---: | ---: | --- | --- | --- | :---: | --- |',
  ];

  for (const r of results) {
    const res = r.result;
    const vText = r.venue ? `${r.venue.code} (${r.venue.radius_r}m)` : 'Online';
    const dText = res.distance_d !== null ? res.distance_d.toFixed(1) : '—';
    const uText = res.accuracy_u !== null ? res.accuracy_u.toFixed(1) : '—';
    const intText = res.interval ? `[${res.interval[0]}, ${res.interval[1]}]` : '—';
    mdLines.push(
      `| ${r.id} | ${r.label} | ${vText} | ${dText} | ${uText} | ${intText} | \`${r.expected}\` | \`${res.proximity_class}\` | ${r.ok ? 'PASS' : 'FAIL'} | ${r.fallback} |`
    );
  }

  mdLines.push('');
  mdLines.push('## 2. Calibrated HTU Campus Venues');
  mdLines.push('');
  mdLines.push('| Code | Venue Name | Latitude | Longitude | Radius R (m) |');
  mdLines.push('| --- | --- | ---: | ---: | ---: |');
  for (const v of Object.values(VENUES)) {
    mdLines.push(`| ${v.code} | ${v.name} | ${v.latitude} | ${v.longitude} | ${v.radius_r} |`);
  }

  mdLines.push('');
  mdLines.push('## 3. Real-Device Campus GPS Readings');
  mdLines.push('');
  if (realResults.length === 0) {
    mdLines.push('No live campus readings recorded yet. Capture phone readings into `docs/progress/day4_gps_readings.csv` and re-run:');
    mdLines.push('');
    mdLines.push('```powershell');
    mdLines.push('node server/scripts/geofence-field-test.js');
    mdLines.push('```');
  } else {
    mdLines.push('| Reading | Device | Spot | Venue (R) | d (m) | u (m) | Interval | Band |');
    mdLines.push('| --- | --- | --- | --- | ---: | ---: | --- | --- |');
    for (const r of realResults) {
      const res = r.result;
      const intText = res.interval ? `[${res.interval[0]}, ${res.interval[1]}]` : '—';
      mdLines.push(
        `| ${r.id} | ${r.device} | ${r.label} | ${r.venue.code} (${r.venue.radius_r}m) | ${res.distance_d ?? '—'} | ${res.accuracy_u ?? '—'} | ${intText} | \`${res.proximity_class}\` |`
      );
    }
  }

  mdLines.push('');
  const outPath = path.join(__dirname, '..', '..', 'docs', 'progress', 'Day4_Geofence_Field_Test.md');
  fs.writeFileSync(outPath, mdLines.join('\n'), 'utf8');

  console.log(`Geofence screening tests: ${passed}/${SYNTHETIC_CASES.length} passed | Priority sort: ${sortOk ? 'PASS' : 'FAIL'}`);
  console.log(`Real-device readings loaded: ${realResults.length}`);
  console.log(`Report written: ${outPath}`);

  if (passed !== SYNTHETIC_CASES.length || !sortOk) {
    process.exit(1);
  }
}

main();
