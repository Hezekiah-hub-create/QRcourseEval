/**
 * One-shot enrolment hygiene script for HTU Course Eval (PostgreSQL / Supabase).
 * 1. Removes cross-stream enrolments (e.g. Regular student in Weekend course).
 * 2. Auto-enrols active students into matching courses (same department, stream & class_group / level).
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Pool } = require('pg');

const norm = (v) => String(v || '').trim().toLowerCase();
const extractLevel = (str) => {
  const m = String(str || '').match(/\b([1-6]00)\b/);
  return m ? m[1] : null;
};

async function main() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });

  try {
    // 1. Remove cross-stream enrolments
    const deleted = await pool.query(`
      DELETE FROM course_enrolments ce
      USING courses c, users u
      WHERE ce.course_id = c.course_id
        AND ce.student_id = u.user_id
        AND lower(coalesce(c.stream, '')) <> lower(coalesce(u.stream, ''))
      RETURNING c.code, c.stream AS course_stream, u.index_or_staff_id, u.stream AS student_stream
    `);
    console.log(`Removed ${deleted.rowCount} cross-stream enrolment(s):`);
    for (const r of deleted.rows) {
      console.log(`  - ${r.index_or_staff_id} (${r.student_stream}) removed from ${r.code} (${r.course_stream})`);
    }

    // 2. Auto-enrol matching active students into matching courses
    const { rows: courses } = await pool.query(
      'SELECT course_id, code, department, stream, class_group FROM courses ORDER BY code'
    );
    const { rows: students } = await pool.query(
      "SELECT user_id, index_or_staff_id, full_name, department, stream, class_group FROM users WHERE role = 'student' AND is_active = true"
    );

    let added = 0;
    for (const c of courses) {
      const courseLevel = extractLevel(c.class_group) || extractLevel(c.code);
      for (const s of students) {
        if (norm(s.department) !== norm(c.department)) continue;
        if (norm(s.stream) !== norm(c.stream)) continue;
        const studentLevel = extractLevel(s.class_group);
        const cohortMatch =
          norm(s.class_group) === norm(c.class_group) ||
          Boolean(courseLevel && studentLevel && courseLevel === studentLevel);
        if (!cohortMatch) continue;

        const res = await pool.query(
          `INSERT INTO course_enrolments (course_id, student_id)
           VALUES ($1, $2)
           ON CONFLICT (course_id, student_id) DO NOTHING`,
          [c.course_id, s.user_id]
        );
        if (res.rowCount > 0) {
          added += 1;
          console.log(`  + Enrolled ${s.index_or_staff_id} (${s.full_name}) into ${c.code} (${c.stream})`);
        }
      }
    }
    console.log(`Auto-enrolled ${added} missing student-course link(s).`);

    // 3. Final counts
    const { rows: summary } = await pool.query(`
      SELECT c.code, c.stream, c.class_group, count(ce.student_id)::int AS enrolled
      FROM courses c
      LEFT JOIN course_enrolments ce ON ce.course_id = c.course_id
      GROUP BY c.course_id
      ORDER BY c.code
    `);
    console.log('Current course enrolments:');
    for (const row of summary) {
      console.log(`  ${row.code} | ${row.stream} | ${row.class_group} | ${row.enrolled} students`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('sync-enrolments failed:', err.message);
  process.exit(1);
});
