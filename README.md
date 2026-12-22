# HTU QR-Based Real-Time Student Feedback & Course Evaluation System

[![React](https://img.shields.io/badge/React-Vite-000066?logo=react)](https://react.dev)
[![Node.js](https://img.shields.io/badge/Node.js-Express-16a34a?logo=node.js)](https://nodejs.org)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e?logo=supabase)](https://supabase.com)
[![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo)](https://expo.dev)

Full-stack **Ho Technical University (HTU)** platform (`Group BCSC_011`) for verified lecture attendance, lecturer-presence corroboration, and **privacy-preserving anonymous real-time course evaluations** across in-person and online classes.

---

## Core Features

| Module | Capabilities |
| --- | --- |
| **Attendance & Presence** | Dynamic **30s rotating HMAC-SHA256 QR** codes for in-person lectures and **60s expiring links** for online sessions (Zoom, Google Meet, Microsoft Teams), Haversine GPS geofencing with accuracy screening, and named attendance confirmation. |
| **Anonymous Evaluations** | Single-use SHA-256 anonymous credentials issued only to confirmed attendees and redeemed without authentication headers, cookies, or identity linkage. Privacy suppression enforces a minimum response threshold before summaries display. |
| **Live Session Console** | Real-time **Server-Sent Events (SSE)** dashboard with Pulse and Final evaluation rounds, projector QR view, attendance reconciliation, and lecturer check-in / exception activation. |
| **HTU Academic Chain** | Strict role-based separation of duties across `admin` (ICT & SRIS), `quality_assurance`, `dean_faculty`, `hod`, `lecturer`, and `student` (exclusive classroom read/write/execute for Lecturers; read-only oversight for Deans/QA/Admin). |
| **Course Catalog & Enrolment** | Official HTU Handbook catalog covering **27 programmes and 1,154 courses** with cascading **Programme → Stream → Level → Semester → Course** dropdowns, Reg. 40 semester parity checks, automatic student/course enrolment, and strict `Regular` vs `Weekend` stream isolation. |
| **Analytics & Compliance** | **Dean Overview** (departments, HODs, student/lecturer counts, courses per semester), **HOD Overview** (students by level & stream, assigned lecturers, courses per semester), **3-week cumulative absence watchlist**, VADER sentiment baseline with PII redaction, and longitudinal course trends. |
| **User Provisioning** | Paginated **Institutional User Accounts** page with search and **Role / Faculty / Department** filters, account creation, and activation/deactivation. |
| **Student Mobile App** | React Native (Expo SDK 58) app with QR/link scanning, GPS check-in, stream-scoped active lectures, semester attendance standing, and anonymous Pulse/Final evaluation flow. |

---

## Tech Stack

- **Backend (`server/`):** Node.js, Express, Supabase PostgreSQL (`pg`, 11 normalised tables with Row-Level Security) + offline in-memory demo mode, JWT, bcryptjs, SSE, HMAC-SHA256 tokens, VADER sentiment baseline.
- **Web Portal (`client-admin/`):** React, Vite, React Router, Lucide Icons, Recharts, custom HTU Navy institutional UI (`#000066`).
- **Mobile App (`mobile-app/`):** React Native, Expo SDK 58, Expo Router, TypeScript, Expo Camera & Location, auto-detected dev API host.

---

## Quick Setup

```bash
git clone https://github.com/Hezekiah-hub-create/QRcourseEval.git
cd QRcourseEval
```

### 1. Backend API (`server/`)
```bash
cd server
npm install
# Create server/.env with DATABASE_URL (and optional JWT_SECRET / EVALUATION_BASE_URL)
node db/seedSupabase.js --schema   # Applies schema.sql and seeds initial HTU data
npm run dev                        # Runs on http://0.0.0.0:5000
```
*(Without `DATABASE_URL`, the server automatically starts in offline in-memory demo mode.)*

### 2. Web Portal (`client-admin/`)
```bash
cd client-admin
npm install
npm run dev                        # Runs on http://localhost:5173
```

### 3. Student Mobile App (`mobile-app/`)
```bash
cd mobile-app
npm install
# Optional: set EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:5000/api in mobile-app/.env
npx expo start
```

---

## Test Accounts

All seeded accounts use password **`Password@123`**:

| Role | Email | Scope |
| --- | --- | --- |
| **ICT & SRIS Admin** | `admin@htu.edu.gh` | Users, venues & audit logs (university-wide) |
| **Planning & Quality Assurance** | `qa@htu.edu.gh` | Read-only benchmarks (university-wide) |
| **Dean of Faculty (FAST)** | `dean.fast@htu.edu.gh` | Read-only faculty oversight (FAST) |
| **Dean of Faculty (FOE)** | `dean.foe@htu.edu.gh` | Read-only faculty oversight (Engineering) |
| **HOD (Computer Science)** | `hod.cs@htu.edu.gh` | CS courses, rosters & departmental monitor |
| **HOD (EEE)** | `hod.eee@htu.edu.gh` | EEE courses, rosters & departmental monitor |
| **Course Lecturer** | `lecturer@htu.edu.gh` | Assigned courses, live sessions, QR & rounds |
| **Course Lecturer** | `lecturer2@htu.edu.gh` | Assigned courses, live sessions, QR & rounds |
| **Student (CS 400 Regular)** | `0322080011@htu.edu.gh` | Enrolled Regular courses & mobile check-in |
| **Student (CS 400 Weekend)** | `0322080091@htu.edu.gh` | Enrolled Weekend courses & mobile check-in |

---

## Useful Scripts

```bash
# End-to-end verification (offline memory mode)
node server/scripts/e2e-verify.js

# End-to-end verification against live Supabase PostgreSQL (includes RLS & privacy checks)
node server/scripts/e2e-verify.js --postgres

# Seed 40 unique students per HTU programme, level & stream (idempotent)
node server/scripts/seed-full-cohorts.js

# Ensure unique full names for all seeded students
node server/scripts/dedupe-student-names.js

# Clean cross-stream enrolments and backfill matching student-course links
node server/scripts/sync-enrolments.js
```

---

## Core End-to-End Flow

1. **HOD** registers a course from the HTU Handbook catalog dropdown and assigns a lecturer — matching students in that department, stream, and class group are **auto-enrolled**.
2. **Lecturer** launches a session (in-person 30s rotating QR or online 60s link) inside the **Live Session Console**.
3. **Student** logs in on the mobile app (using `<IndexNumber>@htu.edu.gh` or index number), scans the QR / pastes the link, and checks in.
4. **Lecturer** confirms the student's initial attendance and opens a **Pulse** or **Final Evaluation** round.
5. **Student** refreshes Home, taps **Give Quick Lecture Pulse** / **Evaluate This Lecture**, receives a one-time anonymous credential, and submits feedback anonymously.
6. **HOD / Dean / QA** monitor corroborated presence, 3-week cumulative absence alerts, department/faculty breakdowns, and aggregated sentiment trends.

---

## Repository Structure

```text
QRcourseEval/
├── server/          # Express API, Supabase PostgreSQL schema/dataStore, services & scripts
├── client-admin/    # React + Vite web portal & HTU Handbook course catalog
├── mobile-app/      # Expo SDK 58 student mobile app
└── vercel.json      # Deployment configuration
```

## Sub-Project Docs

- [client-admin/README.md](client-admin/README.md) — Web portal setup and details
- [mobile-app/README.md](mobile-app/README.md) — Expo mobile setup and details

## License

MIT License
