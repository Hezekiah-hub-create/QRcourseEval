/**
 * Official Ho Technical University (HTU) Institutional Configuration
 * Governing Statute: Technical Universities Act, 2016 (Act 922) & HTU Statutes
 *
 * Centralises HTU's 6 major academic divisions & 20+ academic departments,
 * official administrative & academic escalation chain (excluding Course Rep),
 * campus precincts, Regulation 40 course-coding parity rules, and the
 * Regulation 9.2 / 9.3 three-week cumulative absence threshold.
 */

const HTU_FACULTIES = [
  {
    name: 'Faculty of Applied Sciences and Technology',
    shortName: 'FAST',
    departments: [
      'Computer Science',
      'Information and Communication Technology',
      'Hospitality and Tourism Management',
      'Food Science and Technology',
      'Statistical Sciences',
      'Agro-Enterprise Development',
    ],
  },
  {
    name: 'Faculty of Engineering',
    shortName: 'FOE',
    departments: [
      'Electrical/Electronic Engineering',
      'Mechanical and Automobile Engineering',
      'Civil Engineering',
      'Agricultural Engineering',
      'Design and Manufacturing Engineering',
      'Biomedical Engineering',
    ],
  },
  {
    name: 'Faculty of Built and Natural Environment',
    shortName: 'FBNE',
    departments: [
      'Building Technology',
      'Architectural Technology',
      'Environmental Science',
      'Estate and Facilities Management',
    ],
  },
  {
    name: 'Faculty of Art and Design',
    shortName: 'FAD',
    departments: [
      'Fashion Design and Textiles',
      'Industrial Art',
    ],
  },
  {
    name: 'Faculty of Applied Social Sciences',
    shortName: 'FASS',
    departments: [
      'Economics and Innovation',
      'Communication and Applied Media Technology',
    ],
  },
  {
    name: 'HTU Business School',
    shortName: 'HTUBS',
    departments: [
      'Accounting and Finance',
      'Banking and Finance',
      'Marketing',
      'Procurement and Supply Chain Management',
      'Management Sciences',
    ],
  },
];

const HTU_DEPARTMENTS = HTU_FACULTIES.flatMap((fac) =>
  fac.departments.map((department) => ({
    department,
    faculty: fac.name,
  }))
);

const DEPARTMENT_TO_FACULTY = new Map(
  HTU_DEPARTMENTS.map((entry) => [entry.department.toLowerCase(), entry.faculty])
);

const LEGACY_DEPARTMENT_ALIASES = {
  'agro enterprise development': 'Faculty of Applied Sciences and Technology',
  'mathematics and statistics': 'Faculty of Applied Sciences and Technology',
  'statistics and finance': 'Faculty of Applied Sciences and Technology',
  'ict': 'Faculty of Applied Sciences and Technology',
  'electrical engineering': 'Faculty of Engineering',
  'electrical & electronic engineering': 'Faculty of Engineering',
  'mechanical engineering': 'Faculty of Engineering',
  'supply chain management': 'HTU Business School',
};

function getFacultyForDepartment(department) {
  if (!department) return null;
  const key = String(department).trim().toLowerCase();
  if (!key) return null;
  if (DEPARTMENT_TO_FACULTY.has(key)) {
    return DEPARTMENT_TO_FACULTY.get(key);
  }
  if (LEGACY_DEPARTMENT_ALIASES[key]) {
    return LEGACY_DEPARTMENT_ALIASES[key];
  }
  return null;
}

const HTU_CAMPUS_BUILDINGS = [
  'Computer Science Department (Octagon)',
  'Asogli Block',
  'Afadjato Block',
  'Afese Block',
  'G.M. Afeti Auditorium',
  'Amatrol Engineering Laboratory',
  'F. O. Kwami Block',
  'Nunya Library',
];

const HTU_STREAMS = ['Regular', 'Weekend'];

const HTU_SEMESTERS = ['2026/2027 Sem 1', '2026/2027 Sem 2'];

const HTU_ATTENDANCE_POLICY = {
  teachingWeeksPerSemester: 12,
  revisionWeeksPerSemester: 1,
  examWeeksPerSemester: 3,
  warningAbsenceWeeks: 2,
  maxAbsenceWeeksThreshold: 3,
};

const HTU_ACADEMIC_CHAIN = [
  {
    tier: 1,
    role: 'student',
    office: 'Junior Member (Enrolled Student)',
    scope: 'Enrolled Courses (Regular / Weekend)',
    responsibility: 'Authenticated QR/link check-in, lecturer-presence corroboration, and anonymous evaluation.',
  },
  {
    tier: 2,
    role: 'lecturer',
    office: 'Course Lecturer',
    scope: 'Assigned Courses (Exclusive Classroom Read / Write / Execute)',
    responsibility: 'Launch/close lecture sessions, project 30s QR or 60s online links, confirm initial & final attendance, and run Pulse & Final rounds.',
  },
  {
    tier: 3,
    role: 'hod',
    office: 'Head of Department (HOD)',
    scope: 'Departmental Oversight & Course Assignment',
    responsibility: 'Register departmental courses, assign lecturers, manage student rosters, and review departmental presence & 3-week absence compliance.',
  },
  {
    tier: 4,
    role: 'dean_faculty',
    office: 'Dean of Faculty / School',
    scope: 'Faculty-Wide Read-Only Oversight',
    responsibility: 'Monitor teaching quality, presence corroboration, and 3-week absence escalations across all departments in the Faculty.',
  },
  {
    tier: 5,
    role: 'quality_assurance',
    office: 'Directorate of Planning & Quality Assurance',
    scope: 'University-Wide Read-Only Quality Oversight',
    responsibility: 'Evaluate institutional teaching quality benchmarks, sentiment trends, stream parity, and delivery discrepancies.',
  },
  {
    tier: 6,
    role: 'admin',
    office: 'ICT Directorate & Academic Affairs (SRIS)',
    scope: 'Institutional Infrastructure, Accounts & Venues',
    responsibility: 'Provision staff/student accounts, calibrate campus lecture venue GPS boundaries, and maintain system audit logs.',
  },
];

/**
 * Validate an HTU course code and check its third-digit semester parity rule (Reg. 40).
 * - Third digit 0: University Required course (valid for any semester)
 * - Third digit odd (1,3,5,7,9): First Semester
 * - Third digit even non-zero (2,4,6,8): Second Semester
 */
function validateCourseCode(rawCode, semester = '') {
  const cleaned = String(rawCode || '').trim().toUpperCase().replace(/\s+/g, ' ');
  const match = cleaned.match(/^([A-Z]{2,5})\s*(\d)(\d)(\d)$/);

  if (!match) {
    return {
      validFormat: false,
      normalizedCode: cleaned,
      matchesSemester: false,
      message:
        'Course code must use 2–5 department letters followed by a 3-digit level number (e.g. BCSC 401).',
    };
  }

  const [, prefix, d1, d2, d3] = match;
  const normalizedCode = `${prefix} ${d1}${d2}${d3}`;
  const level = Number(d1) * 100;
  const lastDigit = Number(d3);

  let semesterRule = 'university_required';
  let matchesSemester = true;
  let message = 'Valid course code.';

  const isSem1 = /sem\s*1|first/i.test(semester);
  const isSem2 = /sem\s*2|second/i.test(semester);

  if (lastDigit === 0) {
    semesterRule = 'university_required';
    matchesSemester = true;
    message = 'Valid University Required course code (final digit 0).';
  } else if (lastDigit % 2 === 1) {
    semesterRule = 'first_semester';
    if (isSem2) {
      matchesSemester = false;
      message = `Course code ${normalizedCode} ends in an odd digit (${lastDigit}), which denotes a First Semester course. Second Semester courses must end in an even digit (2, 4, 6, 8) or 0 for University Required courses.`;
    } else {
      message = `Valid First Semester course code (Level ${level}, odd final digit ${lastDigit}).`;
    }
  } else {
    semesterRule = 'second_semester';
    if (isSem1) {
      matchesSemester = false;
      message = `Course code ${normalizedCode} ends in an even digit (${lastDigit}), which denotes a Second Semester course. First Semester courses must end in an odd digit (1, 3, 5, 7, 9) or 0 for University Required courses.`;
    } else {
      message = `Valid Second Semester course code (Level ${level}, even final digit ${lastDigit}).`;
    }
  }

  return {
    validFormat: true,
    normalizedCode,
    prefix,
    level,
    lastDigit,
    semesterRule,
    matchesSemester,
    message,
  };
}

module.exports = {
  HTU_FACULTIES,
  HTU_DEPARTMENTS,
  getFacultyForDepartment,
  HTU_CAMPUS_BUILDINGS,
  HTU_STREAMS,
  HTU_SEMESTERS,
  HTU_ATTENDANCE_POLICY,
  HTU_ACADEMIC_CHAIN,
  validateCourseCode,
};
