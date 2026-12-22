/**
 * Guarantees unique full names for every seeded student account in Supabase
 * (preserving user_id, index_or_staff_id, email, and all course enrolments).
 * Uses 100 Ghanaian/West African first names x 100 surnames = 10,000 unique combos.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Pool } = require('pg');

const FIRST_NAMES = [
  'Kwame', 'Ama', 'Kofi', 'Akosua', 'Yaw', 'Yaa', 'Kwabena', 'Abena',
  'Kwadwo', 'Adwoa', 'Kwaku', 'Afia', 'Kojo', 'Esi', 'Selorm', 'Dela',
  'Mawuli', 'Sena', 'Edem', 'Kafui', 'Torgbui', 'Dzifa', 'Yayra', 'Elorm',
  'Nana', 'Maame', 'Sampson', 'Grace', 'Daniel', 'Esther', 'Samuel', 'Hannah',
  'Joseph', 'Abigail', 'Emmanuel', 'Ruth', 'Michael', 'Rebecca', 'Isaac', 'Lydia',
  'Francis', 'Priscilla', 'Bright', 'Beatrice', 'Prince', 'Naomi', 'Gideon', 'Sarah',
  'Kelvin', 'Miriam', 'Richard', 'Comfort', 'Joshua', 'Joyce', 'Caleb', 'Dorcas',
  'Evans', 'Patience', 'Prosper', 'Vida', 'Elikem', 'Abla', 'Sefakor', 'Kokui',
  'Kobby', 'Efua', 'Ekow', 'Araba', 'Ato', 'Ekua', 'Fifi', 'Aba',
  'Elvis', 'Bernice', 'Felix', 'Cynthia', 'Godfred', 'Dora', 'Henry', 'Eunice',
  'Ibrahim', 'Fatima', 'Jacob', 'Gifty', 'Kenneth', 'Helena', 'Lawrence', 'Irene',
  'Martin', 'Janet', 'Nicholas', 'Linda', 'Oscar', 'Mabel', 'Patrick', 'Nora',
  'Raymond', 'Olivia', 'Stephen', 'Regina',
];

const LAST_NAMES = [
  'Mensah', 'Asante', 'Osei', 'Boateng', 'Owusu', 'Appiah', 'Adjei', 'Agyemang',
  'Tetteh', 'Quaye', 'Nartey', 'Laryea', 'Kudjoe', 'Dzakpasu', 'Agbeko', 'Worlanyo',
  'Tounou', 'Koranteng', 'Darko', 'Sarpong', 'Frimpong', 'Adomako', 'Bonsu', 'Ofori',
  'Antwi', 'Amoah', 'Adu', 'Gyasi', 'Kpodo', 'Dogbey', 'Amuzu', 'Gbadamosi',
  'Attoh', 'Klutse', 'Ahiable', 'Avorgbedor', 'Nyarko', 'Annan', 'Agyei', 'Baah',
  'Donkor', 'Kusi', 'Fosu', 'Twum', 'Asiedu', 'Sackey', 'Odartey', 'Lamptey',
  'Dodzi', 'Senyo', 'Ganyo', 'Bediako', 'Takyi', 'Yeboah', 'Danso', 'Arthur',
  'Ackah', 'Afful', 'Agyapong', 'Akoto', 'Alhassan', 'Amankwah', 'Amissah', 'Ampadu',
  'Anokye', 'Ansah', 'Aryee', 'Asamoah', 'Asare', 'Asomaning', 'Awuah', 'Ayeh',
  'Baffour', 'Bempong', 'Boadu', 'Boakye', 'Buabeng', 'Dadzie', 'Danku', 'Dapaah',
  'Debrah', 'Dede', 'Djokoto', 'Duah', 'Essel', 'Gaisie', 'Gyamfi', 'Hagan',
  'Hammond', 'Inkoom', 'Koomson', 'Kumi', 'Kwarteng', 'Mensa', 'Mintah', 'Nkansah',
  'Nkrumah', 'Nsiah', 'Ntiamoah', 'Nuamah',
];

const BATCH_SIZE = 500;

async function main() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });

  try {
    const { rows: students } = await pool.query(
      "SELECT user_id, index_or_staff_id, full_name FROM users WHERE role = 'student' ORDER BY index_or_staff_id"
    );
    console.log(`Loaded ${students.length} students.`);

    // Keep hand-crafted/demo students' existing names first
    const used = new Set();
    const updates = [];
    const seededPattern = /^03(21|22|23|24|25)(0[1-9]|1[0-9]|2[0-7])[1-5][12](0[1-9]|[1-3][0-9]|40)$/;

    for (const s of students) {
      if (!seededPattern.test(String(s.index_or_staff_id))) {
        used.add(s.full_name.trim().toLowerCase());
      }
    }

    // Build shuffled unique pool of 10,000 combinations using deterministic coprime stride
    const totalCombos = FIRST_NAMES.length * LAST_NAMES.length;
    const stride = 7919; // prime coprime to 10000
    let cursor = 137;
    const nextUniqueName = () => {
      while (true) {
        const idx = cursor % totalCombos;
        cursor += stride;
        const fi = Math.floor(idx / LAST_NAMES.length);
        const li = idx % LAST_NAMES.length;
        const candidate = `${FIRST_NAMES[fi]} ${LAST_NAMES[li]}`;
        const key = candidate.toLowerCase();
        if (!used.has(key)) {
          used.add(key);
          return candidate;
        }
      }
    };

    for (const s of students) {
      if (seededPattern.test(String(s.index_or_staff_id))) {
        const newName = nextUniqueName();
        if (newName !== s.full_name) {
          updates.push([s.user_id, newName]);
        }
      }
    }

    console.log(`Updating ${updates.length} student names for 100% uniqueness...`);
    for (let i = 0; i < updates.length; i += BATCH_SIZE) {
      const chunk = updates.slice(i, i + BATCH_SIZE);
      const params = [];
      const valuesSql = chunk
        .map(([id, name], idx) => {
          params.push(id, name);
          return `($${idx * 2 + 1}::uuid, $${idx * 2 + 2}::text)`;
        })
        .join(', ');
      await pool.query(
        `UPDATE users u SET full_name = v.full_name
         FROM (VALUES ${valuesSql}) AS v(user_id, full_name)
         WHERE u.user_id = v.user_id`,
        params
      );
      process.stdout.write(`  Updated batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(updates.length / BATCH_SIZE)}\n`);
    }

    const { rows: dupes } = await pool.query(`
      SELECT count(*)::int AS dup_groups
      FROM (
        SELECT lower(full_name) FROM users WHERE role = 'student'
        GROUP BY lower(full_name) HAVING count(*) > 1
      ) t
    `);
    const { rows: distinct } = await pool.query(
      "SELECT count(*)::int AS total, count(DISTINCT lower(full_name))::int AS unique_names FROM users WHERE role = 'student'"
    );
    console.log('Verification:', distinct[0], '| Duplicate name groups:', dupes[0].dup_groups);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('dedupe-student-names failed:', err.message);
  process.exit(1);
});
