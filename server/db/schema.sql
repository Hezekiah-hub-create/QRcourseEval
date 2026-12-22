-- ============================================================================
-- Ho Technical University (HTU) — Department of Computer Science (Group BCSC_011)
-- QR-Based Real-Time Student Feedback & Course Evaluation System
-- Supabase (PostgreSQL) Schema — 11 Normalised Tables (Figure 3.5)
-- Compliant with Ghana Data Protection Act, 2012 (Act 843) Privacy Boundary
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- ZONE A: IDENTIFIED OPERATIONAL TABLES (9 Tables)
-- ============================================================================

-- 1. Users (Accounts & Role-Based Access)
CREATE TABLE IF NOT EXISTS users (
  user_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email             TEXT NOT NULL UNIQUE,
  index_or_staff_id TEXT NOT NULL UNIQUE,
  full_name         TEXT NOT NULL,
  password_hash     TEXT NOT NULL,
  role              TEXT NOT NULL CHECK (role IN (
                      'student', 'lecturer', 'hod',
                      'dean_faculty', 'quality_assurance', 'admin'
                    )),
  faculty           TEXT,
  department        TEXT,
  stream            TEXT CHECK (stream IN ('Regular', 'Weekend', NULL)),
  class_group       TEXT,
  push_token        TEXT,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Venues (Surveyed Lecture Halls with Calibrated Geofence Radius R)
CREATE TABLE IF NOT EXISTS venues (
  venue_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code              TEXT NOT NULL UNIQUE,
  name              TEXT NOT NULL,
  building          TEXT NOT NULL,
  latitude          DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude         DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  radius_r          DOUBLE PRECISION NOT NULL DEFAULT 20.0 CHECK (radius_r > 0 AND radius_r <= 250),
  calibrated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Courses
CREATE TABLE IF NOT EXISTS courses (
  course_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code              TEXT NOT NULL,
  title             TEXT NOT NULL,
  department        TEXT NOT NULL,
  stream            TEXT NOT NULL CHECK (stream IN ('Regular', 'Weekend')),
  class_group       TEXT NOT NULL,
  semester          TEXT NOT NULL DEFAULT '2026/2027 Sem 1',
  lecturer_id       UUID NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (code, stream, semester)
);

-- 4. Course Enrolments (Normalised Many-to-Many Roster)
CREATE TABLE IF NOT EXISTS course_enrolments (
  course_id         UUID NOT NULL REFERENCES courses(course_id) ON DELETE CASCADE,
  student_id        UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  enrolled_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (course_id, student_id)
);

-- 5. Sessions (Scheduled Lectures — Exist Independently of Lecturer Check-In)
CREATE TABLE IF NOT EXISTS sessions (
  session_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id         UUID NOT NULL REFERENCES courses(course_id) ON DELETE CASCADE,
  lecturer_id       UUID NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  venue_id          UUID REFERENCES venues(venue_id) ON DELETE SET NULL,
  title             TEXT NOT NULL,
  delivery_mode     TEXT NOT NULL CHECK (delivery_mode IN ('in_person', 'online')),
  meeting_platform  TEXT CHECK (meeting_platform IN ('Zoom', 'Google Meet', 'Microsoft Teams', NULL)),
  meeting_url       TEXT,
  scheduled_start   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  scheduled_end     TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '2 hours'),
  status            TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'active', 'closed')),
  signing_key_ref   TEXT NOT NULL,
  token_interval_sec INTEGER NOT NULL DEFAULT 30 CHECK (token_interval_sec IN (30, 60)),
  min_response_threshold INTEGER NOT NULL DEFAULT 3 CHECK (min_response_threshold >= 1),
  lecturer_check_in TIMESTAMPTZ,
  exception_mode    BOOLEAN NOT NULL DEFAULT FALSE,
  exception_by      UUID REFERENCES users(user_id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Session Rounds (In-Lecture Pulse Rounds & Final Evaluation Round)
CREATE TABLE IF NOT EXISTS session_rounds (
  round_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id        UUID NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
  round_type        TEXT NOT NULL CHECK (round_type IN ('pulse', 'final')),
  prompt            TEXT NOT NULL DEFAULT 'How is the lecture going right now?',
  status            TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  opened_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at         TIMESTAMPTZ
);

-- 7. Attendance (Identified Check-In, Proximity Evidence & Verifier Confirmation)
CREATE TABLE IF NOT EXISTS attendance (
  attendance_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id        UUID NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
  student_id        UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  check_in_method   TEXT NOT NULL CHECK (check_in_method IN ('qr_geofence', 'online_link', 'manual_exception')),
  distance_d        DOUBLE PRECISION,
  accuracy_u        DOUBLE PRECISION,
  proximity_class   TEXT NOT NULL CHECK (proximity_class IN ('high', 'uncertain', 'low', 'na_online')),
  initial_status    TEXT NOT NULL DEFAULT 'pending' CHECK (initial_status IN ('pending', 'confirmed', 'rejected')),
  final_status      TEXT NOT NULL DEFAULT 'pending' CHECK (final_status IN ('pending', 'confirmed', 'rejected')),
  presence_report   TEXT CHECK (presence_report IN ('present', 'absent', 'late', NULL)),
  checked_in_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_by      UUID REFERENCES users(user_id) ON DELETE SET NULL,
  UNIQUE (session_id, student_id)
);

-- 8. Round Issuances (Enforces <= 1 Credential Per Confirmed Attendee Per Round; NO Token Stored)
CREATE TABLE IF NOT EXISTS round_issuances (
  issuance_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id     UUID NOT NULL REFERENCES attendance(attendance_id) ON DELETE CASCADE,
  round_id          UUID NOT NULL REFERENCES session_rounds(round_id) ON DELETE CASCADE,
  issued_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (attendance_id, round_id)
);

-- 9. System Logs (Restricted Administrative & Verification Audit — NO Anonymous Payloads)
CREATE TABLE IF NOT EXISTS system_logs (
  log_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id          UUID REFERENCES users(user_id) ON DELETE SET NULL,
  actor_role        TEXT NOT NULL,
  action            TEXT NOT NULL,
  target_type       TEXT NOT NULL,
  target_id         TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ZONE B: ACT 843 PRIVACY BOUNDARY — ANONYMOUS TABLES (2 Tables)
-- STRICT INVARIANT: NO student_id, attendance_id, or issuance_id stored here.
-- ============================================================================

-- 10. Anonymous Credentials (Single-Use SHA-256 Token Hashes Only)
CREATE TABLE IF NOT EXISTS anonymous_credentials (
  cred_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash        TEXT NOT NULL UNIQUE,
  session_id        UUID NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
  round_id          UUID NOT NULL REFERENCES session_rounds(round_id) ON DELETE CASCADE,
  round_type        TEXT NOT NULL CHECK (round_type IN ('pulse', 'final')),
  expires_at        TIMESTAMPTZ NOT NULL,
  redeemed          BOOLEAN NOT NULL DEFAULT FALSE
);

-- 11. Evaluations (Strictly Anonymous Feedback Records — NO cred_id or token_hash)
CREATE TABLE IF NOT EXISTS evaluations (
  eval_id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id          UUID NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
  round_id            UUID NOT NULL REFERENCES session_rounds(round_id) ON DELETE CASCADE,
  course_id           UUID NOT NULL REFERENCES courses(course_id) ON DELETE CASCADE,
  lecturer_id         UUID NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  delivery_mode       TEXT NOT NULL CHECK (delivery_mode IN ('in_person', 'online')),
  round_type          TEXT NOT NULL CHECK (round_type IN ('pulse', 'final')),
  pulse_choice        TEXT CHECK (pulse_choice IN ('proceed', 'clarify', 'too_fast', 'audio_visual', NULL)),
  clarity             SMALLINT CHECK (clarity BETWEEN 1 AND 5),
  engagement          SMALLINT CHECK (engagement BETWEEN 1 AND 5),
  pace                SMALLINT CHECK (pace BETWEEN 1 AND 5),
  overall_quality     SMALLINT CHECK (overall_quality BETWEEN 1 AND 5),
  redacted_comment    TEXT,
  vader_score         DOUBLE PRECISION DEFAULT 0,
  vader_sentiment     TEXT NOT NULL DEFAULT 'neutral' CHECK (vader_sentiment IN ('positive', 'neutral', 'negative')),
  themes              TEXT[] NOT NULL DEFAULT '{}',
  time_bucket         TIMESTAMPTZ NOT NULL,
  delivery_latency_ms INTEGER NOT NULL DEFAULT 0
);

-- Helpful Indexes for Fast Queries & Dashboard Streaming
CREATE INDEX IF NOT EXISTS idx_sessions_course ON sessions(course_id);
CREATE INDEX IF NOT EXISTS idx_attendance_session ON attendance(session_id);
CREATE INDEX IF NOT EXISTS idx_rounds_session ON session_rounds(session_id);
CREATE INDEX IF NOT EXISTS idx_anon_cred_expires ON anonymous_credentials(expires_at) WHERE redeemed = FALSE;
CREATE INDEX IF NOT EXISTS idx_evaluations_session ON evaluations(session_id, round_type);
CREATE INDEX IF NOT EXISTS idx_evaluations_lecturer ON evaluations(lecturer_id, course_id);

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS) — Default-Deny for Direct Public Supabase Clients
-- All application traffic passes through the Node.js/Express backend service.
-- ============================================================================
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_enrolments ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE round_issuances ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE anonymous_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE evaluations ENABLE ROW LEVEL SECURITY;

-- Note: With RLS enabled and no permissive policies for anon/authenticated roles,
-- Supabase PostgREST direct client access is denied by default, while the backend
-- connecting via the server-side PostgreSQL role executes parameterised SQL queries.

-- Optional scheduled cleanup (enable pg_cron extension in Supabase Dashboard):
-- SELECT cron.schedule('cleanup-expired-anon-creds', '*/10 * * * *',
--   $$DELETE FROM anonymous_credentials WHERE expires_at < NOW() - INTERVAL '1 hour'$$);
