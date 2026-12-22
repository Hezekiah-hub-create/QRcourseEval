/**
 * Seed Supabase (PostgreSQL) with the HTU demo dataset from DataStore._seedMemory().
 *
 * Usage:
 *   node db/seedSupabase.js            # insert seed rows (idempotent: ON CONFLICT DO NOTHING)
 *   node db/seedSupabase.js --schema   # execute schema.sql first, then insert seed rows
 *   node db/seedSupabase.js --sync     # update aligned HTU Handbook rows by PK, then insert missing seed rows
 */
const fs = require('fs');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const dbUrl = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
if (!dbUrl) {
  console.error(
    '[SEED] Missing DATABASE_URL (or SUPABASE_DB_URL) in server/.env.\n' +
      '       Add your Supabase PostgreSQL connection string to server/.env and re-run:\n' +
      '         npm run db:seed\n' +
      '       or, to create tables first:\n' +
      '         node db/seedSupabase.js --schema'
  );
  process.exit(1);
}

const { Pool } = require('pg');
const dataStore = require('./dataStore');

// Foreign-key insertion order matching server/db/schema.sql
const TABLE_ORDER = [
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

async function getTableColumns(client, tableName) {
  const { rows } = await client.query(
    `SELECT column_name, data_type
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1`,
    [tableName]
  );
  const map = new Map();
  for (const r of rows) {
    map.set(r.column_name, r.data_type);
  }
  return map;
}

function normalizeValue(val, dataType) {
  if (val === undefined) return null;
  if (val === null) return null;
  if (dataType === 'ARRAY') {
    return Array.isArray(val) ? val : [val];
  }
  if (dataType === 'json' || dataType === 'jsonb') {
    return JSON.stringify(val);
  }
  if (typeof val === 'object' && !(val instanceof Date)) {
    return JSON.stringify(val);
  }
  return val;
}

async function main() {
  const applySchema = process.argv.includes('--schema');
  const syncHandbook = process.argv.includes('--sync');

  // Build the in-memory demo dataset using the existing DataStore seed method
  dataStore._seedMemory();
  const mem = dataStore.mem;

  const pool = new Pool({
    connectionString: dbUrl,
    ssl: { rejectUnauthorized: false },
  });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    if (applySchema) {
      const schemaPath = path.join(__dirname, 'schema.sql');
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      console.log('[SEED] Applying schema.sql...');
      await client.query(schemaSql);
      console.log('[SEED] Schema applied.');
    }

    if (syncHandbook) {
      console.log('[SEED] Syncing aligned HTU Handbook & Multi-Faculty records...');
      // Ensure faculty column exists & department is nullable for central staff, Deans, and cross-faculty lecturers
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS faculty TEXT`);
      await client.query(`ALTER TABLE users ALTER COLUMN department DROP NOT NULL`);
      await client.query(`ALTER TABLE users ALTER COLUMN department DROP DEFAULT`);
      await client.query(`ALTER TABLE courses ALTER COLUMN department DROP DEFAULT`);
      // Migrate role CHECK constraint to include dean_faculty and remove session_operator
      await client.query(`ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check`);

      for (const u of mem.users) {
        const res = await client.query(
          `UPDATE users
              SET email = $1,
                  index_or_staff_id = $2,
                  full_name = $3,
                  role = $4,
                  faculty = $5,
                  department = $6,
                  stream = $7,
                  class_group = $8
            WHERE user_id = $9`,
          [u.email, u.index_or_staff_id, u.full_name, u.role, u.faculty || null, u.department || null, u.stream, u.class_group, u.user_id]
        );
        console.log(`[SYNC] users (${u.index_or_staff_id} -> ${u.role}, fac=${u.faculty || 'none'}, dept=${u.department || 'none'}): updated ${res.rowCount}`);
      }

      await client.query(`DELETE FROM users WHERE role = 'session_operator'`);
      await client.query(
        `ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('student', 'lecturer', 'hod', 'dean_faculty', 'quality_assurance', 'admin'))`
      );

      for (const vid of [
        '33333333-3333-4333-8333-333333333301',
        '33333333-3333-4333-8333-333333333302',
        '33333333-3333-4333-8333-333333333303',
      ]) {
        const v = mem.venues.find((x) => x.venue_id === vid);
        if (v) {
          const res = await client.query(
            `UPDATE venues SET code = $1, name = $2, building = $3, latitude = $4, longitude = $5, radius_r = $6 WHERE venue_id = $7`,
            [v.code, v.name, v.building, v.latitude, v.longitude, v.radius_r, v.venue_id]
          );
          console.log(`[SYNC] venues (${v.code}): updated ${res.rowCount}`);
        }
      }

      const c3 = mem.courses.find((c) => c.course_id === '44444444-4444-4444-8444-444444444403');
      if (c3) {
        const res = await client.query(
          `UPDATE courses SET code = $1, title = $2, semester = $3 WHERE course_id = $4`,
          [c3.code, c3.title, c3.semester, c3.course_id]
        );
        console.log(`[SYNC] courses (${c3.code}): updated ${res.rowCount}`);
      }
    }

    const memKeys = Object.keys(mem);
    const knownSet = new Set(TABLE_ORDER);
    for (const key of memKeys) {
      if (!knownSet.has(key)) {
        console.log(`[SEED] Skipping unmapped in-memory key: ${key}`);
      }
    }

    for (const table of TABLE_ORDER) {
      const records = mem[table];
      if (!Array.isArray(records) || records.length === 0) {
        console.log(`[SEED] ${table}: 0 seed rows (skipped)`);
        continue;
      }

      const colMap = await getTableColumns(client, table);
      if (colMap.size === 0) {
        console.log(`[SEED] ${table}: table not found in public schema (skipped)`);
        continue;
      }

      let inserted = 0;
      const existingBefore = (await client.query(`SELECT COUNT(*)::int AS cnt FROM "${table}"`)).rows[0].cnt;

      // DataStore._seedMemory() uses random UUIDs for system_logs and evaluations;
      // skip re-seeding those two tables when they already contain rows so db:seed is idempotent.
      if ((table === 'system_logs' || table === 'evaluations') && existingBefore > 0) {
        console.log(`[SEED] ${table}: inserted 0 / ${records.length} seed rows (table already populated; total: ${existingBefore})`);
        continue;
      }

      for (const rec of records) {
        const cols = Object.keys(rec).filter((k) => colMap.has(k));
        if (cols.length === 0) continue;

        const values = cols.map((c) => normalizeValue(rec[c], colMap.get(c)));
        const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
        const colList = cols.map((c) => `"${c}"`).join(', ');

        const res = await client.query(
          `INSERT INTO "${table}" (${colList}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`,
          values
        );
        inserted += res.rowCount || 0;
      }

      const totalRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM "${table}"`);
      console.log(`[SEED] ${table}: inserted ${inserted} / ${records.length} seed rows (table total: ${totalRes.rows[0].cnt})`);
    }

    await client.query('COMMIT');
    console.log('[SEED] Completed successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[SEED] Failed, transaction rolled back:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
