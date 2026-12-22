import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { QrCode, Users, Plus, X, UserPlus, BookOpen, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { DashboardHeader } from '../../components/dashboard/DashboardComponents';
import CustomSelect from '../../components/CustomSelect';
import LoadingState from '../../components/LoadingState';
import platformService from '../../services/platformService';
import { useAuth } from '../../context/AuthContext';
import {
  HTU_PROGRAMMES,
  getProgrammesForDepartment,
  getDefaultClassGroupForProgramme,
} from '../../data/htuCourseCatalog';

const FALLBACK_DEPARTMENTS = [
  { department: 'Computer Science', faculty: 'Faculty of Applied Sciences and Technology' },
  { department: 'Information and Communication Technology', faculty: 'Faculty of Applied Sciences and Technology' },
  { department: 'Statistical Sciences', faculty: 'Faculty of Applied Sciences and Technology' },
  { department: 'Hospitality and Tourism Management', faculty: 'Faculty of Applied Sciences and Technology' },
  { department: 'Food Science and Technology', faculty: 'Faculty of Applied Sciences and Technology' },
  { department: 'Agro-Enterprise Development', faculty: 'Faculty of Applied Sciences and Technology' },
  { department: 'Electrical/Electronic Engineering', faculty: 'Faculty of Engineering' },
  { department: 'Civil Engineering', faculty: 'Faculty of Engineering' },
  { department: 'Mechanical and Automobile Engineering', faculty: 'Faculty of Engineering' },
  { department: 'Agricultural Engineering', faculty: 'Faculty of Engineering' },
  { department: 'Building Technology', faculty: 'Faculty of Built and Natural Environment' },
  { department: 'Fashion Design and Textiles', faculty: 'Faculty of Art and Design' },
  { department: 'Industrial Art', faculty: 'Faculty of Art and Design' },
  { department: 'Accounting and Finance', faculty: 'HTU Business School' },
  { department: 'Banking and Finance', faculty: 'HTU Business School' },
  { department: 'Marketing', faculty: 'HTU Business School' },
  { department: 'Procurement and Supply Chain Management', faculty: 'HTU Business School' },
  { department: 'Management Sciences', faculty: 'HTU Business School' },
];

const CUSTOM_COURSE_VALUE = '__CUSTOM__';

const FALLBACK_SEMESTERS = ['2026/2027 Sem 1', '2026/2027 Sem 2'];

function checkCourseCodeClient(rawCode, semester) {
  const cleaned = String(rawCode || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  const match = cleaned.match(/^([A-Z]{2,5})\s*(\d)(\d)(\d)$/);
  if (!match) {
    return {
      ok: false,
      message: 'Use 2–5 letters followed by 3 digits (e.g. BCSC 401).',
    };
  }
  const [, prefix, d1, d2, d3] = match;
  const code = `${prefix} ${d1}${d2}${d3}`;
  const lastDigit = Number(d3);
  const isSem1 = /sem\s*1|first/i.test(semester);
  const isSem2 = /sem\s*2|second/i.test(semester);

  if (lastDigit === 0) {
    return { ok: true, message: `${code} — University Required course (valid for any semester).` };
  }
  if (lastDigit % 2 === 1 && isSem2) {
    return {
      ok: false,
      message: `${code} ends in odd digit (${lastDigit}) for First Semester. Use an even final digit (2, 4, 6, 8) or 0 for Sem 2.`,
    };
  }
  if (lastDigit % 2 === 0 && isSem1) {
    return {
      ok: false,
      message: `${code} ends in even digit (${lastDigit}) for Second Semester. Use an odd final digit (1, 3, 5, 7, 9) or 0 for Sem 1.`,
    };
  }
  return {
    ok: true,
    message: `${code} matches ${lastDigit % 2 === 1 ? 'First Semester' : 'Second Semester'} numbering.`,
  };
}

function getDefaultClassGroup(department, stream, level = '400') {
  const d = String(department || '').toLowerCase();
  if (d.includes('computer science')) return `BTech CS ${level} ${stream}`;
  if (d.includes('electrical')) return `BTech EEE ${level} ${stream}`;
  if (d.includes('management')) return `BTech Management ${level} ${stream}`;
  if (d.includes('information and communication')) return `BTech ICT ${level} ${stream}`;
  return `BTech ${department || 'HTU'} ${level} ${stream}`;
}

function getCourseLevel(course) {
  const codeMatch = String(course?.code || '').match(/(\d)\d\d\b/);
  if (codeMatch) return `${codeMatch[1]}00`;
  const grpMatch = String(course?.class_group || '').match(/\b([1-6]00)\b/);
  return grpMatch ? grpMatch[1] : '400';
}

function getCourseCodeExample(department, level = '400', semester = '2026/2027 Sem 1') {
  const d = String(department || '').toLowerCase();
  let prefix = 'HTU';
  if (d.includes('computer science')) prefix = 'BCSC';
  else if (d.includes('electrical')) prefix = 'BEEE';
  else if (d.includes('management')) prefix = 'BBAS';
  else if (d.includes('information and communication')) prefix = 'BICT';
  else if (d.includes('civil')) prefix = 'BCIV';
  else if (d.includes('mechanical')) prefix = 'BMEC';
  else if (d.includes('accounting')) prefix = 'BACC';
  else if (d.includes('marketing')) prefix = 'BMKT';
  else if (d.includes('hospitality')) prefix = 'BHTM';
  else if (d.includes('food science')) prefix = 'BFST';
  const lvlDigit = String(level || '400').charAt(0) || '4';
  const semDigit = /sem\s*2|second/i.test(semester) ? '2' : '1';
  return `${prefix} ${lvlDigit}0${semDigit}`;
}

const Courses = () => {
  const { user } = useAuth();
  const canCreate = user?.role === 'hod';
  const isLecturer = user?.role === 'lecturer';
  const hodDept = canCreate ? (user?.department || '') : '';

  const [courses, setCourses] = useState([]);
  const [selectedCourseCode, setSelectedCourseCode] = useState('');
  const [selectedStream, setSelectedStream] = useState('');
  const [selectedLevel, setSelectedLevel] = useState('');
  const [selectedSemester, setSelectedSemester] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedProgrammeId, setSelectedProgrammeId] = useState(() => {
    const progs = getProgrammesForDepartment(user?.department || 'Computer Science');
    return progs[0]?.id || HTU_PROGRAMMES[0]?.id || '';
  });
  const [catalogChoice, setCatalogChoice] = useState('');
  const [lecturers, setLecturers] = useState([]);
  const [handbookMeta, setHandbookMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(() => {
    const initialDept = user?.department || 'Computer Science';
    const progs = getProgrammesForDepartment(initialDept);
    const defaultProg = progs[0] || HTU_PROGRAMMES[0];
    const defaultLevel = defaultProg?.levels?.[defaultProg.levels.length - 1] || '400';
    return {
      code: '',
      title: '',
      stream: 'Regular',
      level: defaultLevel,
      class_group: getDefaultClassGroupForProgramme(defaultProg?.name, 'Regular', defaultLevel),
      department: initialDept,
      semester: '2026/2027 Sem 1',
      lecturer_id: '',
    };
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Enrolment roster modal
  const [rosterCourse, setRosterCourse] = useState(null);
  const [roster, setRoster] = useState([]);
  const [rosterMeta, setRosterMeta] = useState(null);
  const [enrolInput, setEnrolInput] = useState('');
  const [enrolError, setEnrolError] = useState('');

  const navigate = useNavigate();

  const departmentOptions = useMemo(() => {
    const list = handbookMeta?.departments?.length ? handbookMeta.departments : FALLBACK_DEPARTMENTS;
    if (hodDept) {
      return [{ value: hodDept, label: hodDept }];
    }
    return list.map((d) => ({ value: d.department, label: d.department }));
  }, [handbookMeta, hodDept]);

  const classFilterOptions = useMemo(() => {
    const groups = Array.from(new Set(courses.map((c) => c.class_group).filter(Boolean))).sort();
    return groups;
  }, [courses]);

  const courseFilterOptions = useMemo(() => {
    return [
      { value: '', label: 'All Courses' },
      ...courses.map((c) => ({
        value: c.code,
        label: `${c.code} — ${c.title}`,
      })),
    ];
  }, [courses]);

  const availableProgrammes = useMemo(() => {
    if (hodDept) {
      const deptProgs = getProgrammesForDepartment(hodDept);
      return deptProgs.length > 0 ? deptProgs : HTU_PROGRAMMES;
    }
    return HTU_PROGRAMMES;
  }, [hodDept]);

  const activeProgramme = useMemo(() => {
    return (
      availableProgrammes.find((p) => p.id === selectedProgrammeId) ||
      availableProgrammes[0] ||
      null
    );
  }, [availableProgrammes, selectedProgrammeId]);

  const programmeOptions = useMemo(
    () =>
      availableProgrammes.map((p) => ({
        value: p.id,
        label: p.name,
      })),
    [availableProgrammes]
  );

  const formLevelOptions = useMemo(() => {
    const levels = activeProgramme?.levels?.length
      ? activeProgramme.levels
      : ['100', '200', '300', '400'];
    return levels.map((lvl) => ({ value: lvl, label: `Level ${lvl}` }));
  }, [activeProgramme]);

  const formCatalogCourses = useMemo(() => {
    if (!activeProgramme) return [];
    return activeProgramme.courses.filter(
      (c) =>
        (!form.level || c.level === form.level) &&
        (!form.semester || c.semester === form.semester)
    );
  }, [activeProgramme, form.level, form.semester]);

  const formCatalogOptions = useMemo(() => {
    return [
      ...formCatalogCourses.map((c, idx) => ({
        value: `${c.code}::${idx}`,
        label: `${c.code} — ${c.title}`,
      })),
      { value: CUSTOM_COURSE_VALUE, label: 'Other / Custom Course...' },
    ];
  }, [formCatalogCourses]);

  const visibleCourses = useMemo(() => {
    return courses.filter((c) => {
      if (selectedCourseCode && c.code !== selectedCourseCode) return false;
      if (selectedStream && c.stream !== selectedStream) return false;
      if (selectedLevel && getCourseLevel(c) !== selectedLevel) return false;
      if (selectedSemester && c.semester !== selectedSemester) return false;
      if (selectedClass && c.class_group !== selectedClass) return false;
      return true;
    });
  }, [courses, selectedCourseCode, selectedStream, selectedLevel, selectedSemester, selectedClass]);

  const hasActiveFilters = Boolean(selectedCourseCode || selectedStream || selectedLevel || selectedSemester || selectedClass);

  const semesterOptions = useMemo(() => {
    const list = handbookMeta?.semesters?.length ? handbookMeta.semesters : FALLBACK_SEMESTERS;
    return list.map((s) => ({ value: s, label: s }));
  }, [handbookMeta]);

  const lecturerOptions = useMemo(
    () =>
      lecturers.map((l) => ({
        value: l.user_id,
        label: `${l.full_name} (${l.index_or_staff_id})`,
      })),
    [lecturers]
  );

  const codeHint = useMemo(
    () => checkCourseCodeClient(form.code, form.semester),
    [form.code, form.semester]
  );

  const loadCourses = async () => {
    try {
      setLoading(true);
      const data = await platformService.getCourses();
      setCourses(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourses();
    platformService
      .getHandbookMeta()
      .then(setHandbookMeta)
      .catch(() => {});
    if (canCreate) {
      platformService
        .getLecturers()
        .then((list) => {
          setLecturers(list);
          if (list.length > 0) {
            setForm((prev) => ({ ...prev, lecturer_id: prev.lecturer_id || list[0].user_id }));
          }
        })
        .catch(() => {});
    }
  }, [canCreate]);

  const isCustomCourse = catalogChoice === CUSTOM_COURSE_VALUE;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.code || !form.title) {
      setError('Select a course from the programme list or choose "Other / Custom Course..." to enter code and title.');
      return;
    }
    if (isCustomCourse && codeHint && !codeHint.ok) {
      setError(codeHint.message);
      return;
    }
    try {
      setSaving(true);
      await platformService.createCourse({ ...form, allowOverride: !isCustomCourse });
      const resetProg = activeProgramme || availableProgrammes[0];
      const resetLevel = resetProg?.levels?.includes(form.level)
        ? form.level
        : resetProg?.levels?.[0] || '100';
      setCatalogChoice('');
      setForm({
        code: '',
        title: '',
        stream: form.stream,
        level: resetLevel,
        class_group: getDefaultClassGroupForProgramme(resetProg?.name, form.stream, resetLevel),
        department: hodDept || resetProg?.department || form.department,
        semester: form.semester,
        lecturer_id: lecturers[0]?.user_id || '',
      });
      setShowForm(false);
      loadCourses();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openRoster = async (course) => {
    setRosterCourse(course);
    setEnrolError('');
    setEnrolInput('');
    setRosterMeta(null);
    try {
      const res = await platformService.getCourseRosterWithMeta(course.course_id);
      setRoster(res.data || []);
      setRosterMeta(res.meta || null);
    } catch (err) {
      setEnrolError(err.message);
    }
  };

  const handleEnrol = async (e) => {
    e.preventDefault();
    if (!enrolInput.trim() || !rosterCourse) return;
    setEnrolError('');
    try {
      await platformService.enrolStudent(rosterCourse.course_id, { emailOrIndex: enrolInput.trim() });
      const res = await platformService.getCourseRosterWithMeta(rosterCourse.course_id);
      setRoster(res.data || []);
      setRosterMeta(res.meta || null);
      setEnrolInput('');
      loadCourses();
    } catch (err) {
      setEnrolError(err.message);
    }
  };

  return (
    <div style={{ padding: '0 0 24px' }}>
      <DashboardHeader
        title={
          canCreate
            ? `${hodDept || 'Department'} — Courses & Lecturers`
            : isLecturer
            ? 'My Assigned Courses'
            : 'Courses & Enrolment Rosters'
        }
        subtitle={
          canCreate
            ? `Showing courses, classes, and assigned lecturers strictly for ${hodDept || 'your department'}.`
            : isLecturer
            ? 'Launch live lecture sessions, project rotating QR codes, and view enrolled rosters for your assigned courses.'
            : 'Read-only directory of courses, assigned lecturers, student rosters, and 3-week attendance standing.'
        }
      />
      <div style={{ padding: '0 14px' }}>

      {/* Stream, Level, Semester & Class Filter Bar */}
      <div
        style={{
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
          padding: '14px 16px',
          marginBottom: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', flex: 1 }}>
            <CustomSelect
              value={selectedCourseCode}
              onChange={setSelectedCourseCode}
              style={{ minWidth: 260, flex: '1 1 260px', maxWidth: 380 }}
              options={courseFilterOptions}
            />
            <CustomSelect
              value={selectedStream}
              onChange={setSelectedStream}
              style={{ width: 155 }}
              options={[
                { value: '', label: 'All Streams' },
                { value: 'Regular', label: 'Regular' },
                { value: 'Weekend', label: 'Weekend' },
              ]}
            />
            <CustomSelect
              value={selectedLevel}
              onChange={setSelectedLevel}
              style={{ width: 145 }}
              options={[
                { value: '', label: 'All Levels' },
                { value: '100', label: 'Level 100' },
                { value: '200', label: 'Level 200' },
                { value: '300', label: 'Level 300' },
                { value: '400', label: 'Level 400' },
                { value: '500', label: 'Level 500' },
              ]}
            />
            <CustomSelect
              value={selectedSemester}
              onChange={setSelectedSemester}
              style={{ width: 185 }}
              options={[
                { value: '', label: 'All Semesters' },
                ...semesterOptions,
              ]}
            />
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCourseCode('');
                  setSelectedStream('');
                  setSelectedLevel('');
                  setSelectedSemester('');
                  setSelectedClass('');
                }}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  color: '#475569',
                  padding: '8px 12px',
                  borderRadius: 8,
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Clear Filters
              </button>
            )}
          </div>

          {canCreate && (
            <button
              onClick={() => setShowForm((v) => !v)}
              style={{
                background: '#000066',
                color: '#fff',
                padding: '9px 16px',
                borderRadius: 8,
                border: 'none',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Plus size={16} />
              <span>{showForm ? 'Cancel' : 'New Course'}</span>
            </button>
          )}
        </div>

        {classFilterOptions.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', paddingTop: 4, borderTop: '1px solid #f1f5f9' }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginRight: 4 }}>
              Classes:
            </span>
            <button
              type="button"
              onClick={() => setSelectedClass('')}
              style={{
                padding: '4px 10px',
                borderRadius: 7,
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                border: selectedClass === '' ? '1px solid #000066' : '1px solid #cbd5e1',
                background: selectedClass === '' ? '#000066' : '#ffffff',
                color: selectedClass === '' ? '#ffffff' : '#334155',
              }}
            >
              All ({courses.length})
            </button>
            {classFilterOptions.map((grp) => (
              <button
                key={grp}
                type="button"
                onClick={() => setSelectedClass(grp)}
                style={{
                  padding: '4px 10px',
                  borderRadius: 7,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: selectedClass === grp ? '1px solid #000066' : '1px solid #cbd5e1',
                  background: selectedClass === grp ? '#000066' : '#ffffff',
                  color: selectedClass === grp ? '#ffffff' : '#334155',
                }}
              >
                {grp}
              </button>
            ))}
          </div>
        )}
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          style={{
            background: '#fff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: 20,
            marginBottom: 24,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 12,
          }}
        >
          <CustomSelect
            value={activeProgramme?.id || ''}
            onChange={(progId) => {
              setSelectedProgrammeId(progId);
              const nextProg = availableProgrammes.find((p) => p.id === progId);
              const nextLevel = nextProg?.levels?.includes(form.level)
                ? form.level
                : nextProg?.levels?.[0] || '100';
              setCatalogChoice('');
              setForm((prev) => ({
                ...prev,
                code: '',
                title: '',
                department: hodDept || nextProg?.department || prev.department,
                level: nextLevel,
                class_group: getDefaultClassGroupForProgramme(nextProg?.name, prev.stream, nextLevel),
              }));
            }}
            placeholder="Select Programme"
            options={programmeOptions}
          />
          <CustomSelect
            value={form.stream}
            onChange={(s) =>
              setForm((prev) => ({
                ...prev,
                stream: s,
                class_group: getDefaultClassGroupForProgramme(activeProgramme?.name, s, prev.level),
              }))
            }
            options={[
              { value: 'Regular', label: 'Regular Stream' },
              { value: 'Weekend', label: 'Weekend Stream' },
            ]}
          />
          <CustomSelect
            value={form.level}
            onChange={(lvl) => {
              setCatalogChoice('');
              setForm((prev) => ({
                ...prev,
                code: '',
                title: '',
                level: lvl,
                class_group: getDefaultClassGroupForProgramme(activeProgramme?.name, prev.stream, lvl),
              }));
            }}
            options={formLevelOptions}
          />
          <CustomSelect
            value={form.semester}
            onChange={(semester) => {
              setCatalogChoice('');
              setForm((prev) => ({
                ...prev,
                code: '',
                title: '',
                semester,
              }));
            }}
            options={semesterOptions}
          />
          <CustomSelect
            value={catalogChoice}
            onChange={(val) => {
              setCatalogChoice(val);
              if (val === CUSTOM_COURSE_VALUE) {
                setForm((prev) => ({ ...prev, code: '', title: '' }));
                return;
              }
              const [, idxStr] = String(val).split('::');
              const picked = formCatalogCourses[Number(idxStr)];
              if (picked) {
                setForm((prev) => ({
                  ...prev,
                  code: picked.code,
                  title: picked.title,
                  level: picked.level,
                  semester: picked.semester,
                  class_group: getDefaultClassGroupForProgramme(activeProgramme?.name, prev.stream, picked.level),
                }));
              }
            }}
            placeholder={`Select Course (${formCatalogCourses.length} available)`}
            options={formCatalogOptions}
          />
          {catalogChoice === CUSTOM_COURSE_VALUE && (
            <>
              <input
                placeholder={`Course Code (e.g. ${getCourseCodeExample(hodDept || form.department, form.level, form.semester)})`}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 14 }}
              />
              <input
                placeholder="Course Title (e.g. System Design)"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 14 }}
              />
            </>
          )}
          {hodDept ? (
            <input
              value={hodDept}
              disabled
              style={{
                padding: '10px 12px',
                border: '1px solid #cbd5e1',
                borderRadius: 8,
                fontSize: 14,
                background: '#f8fafc',
                color: '#334155',
                fontWeight: 600,
              }}
            />
          ) : (
            <CustomSelect
              value={form.department}
              onChange={(department) =>
                setForm({
                  ...form,
                  department,
                  class_group: getDefaultClassGroup(department, form.stream, form.level),
                })
              }
              options={departmentOptions}
            />
          )}
          <input
            placeholder={`Class Group (e.g. ${getDefaultClassGroupForProgramme(activeProgramme?.name, form.stream, form.level)})`}
            value={form.class_group}
            onChange={(e) => setForm({ ...form, class_group: e.target.value })}
            style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 14 }}
          />
          <CustomSelect
            value={form.lecturer_id}
            onChange={(lecturer_id) => setForm({ ...form, lecturer_id })}
            placeholder="Assign Course Lecturer"
            options={lecturerOptions}
          />
          <div style={{ gridColumn: '1 / -1' }}>
            {codeHint && (
              <div
                style={{
                  fontSize: 12.5,
                  marginBottom: 10,
                  padding: '8px 12px',
                  borderRadius: 8,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  background: codeHint.ok ? '#f0fdf4' : isCustomCourse ? '#fef2f2' : '#fffbeb',
                  color: codeHint.ok ? '#15803d' : isCustomCourse ? '#b91c1c' : '#92400e',
                  border: `1px solid ${codeHint.ok ? '#bbf7d0' : isCustomCourse ? '#fecaca' : '#fde68a'}`,
                }}
              >
                {codeHint.ok ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                <span>
                  {codeHint.ok || isCustomCourse
                    ? codeHint.message
                    : `Official HTU Handbook course selected (${form.code}). Note: ${codeHint.message}`}
                </span>
              </div>
            )}
            {error && <div style={{ color: '#dc2626', fontSize: 13, marginBottom: 10 }}>{error}</div>}
            <button
              type="submit"
              disabled={saving}
              style={{
                background: '#2563eb',
                color: '#fff',
                padding: '10px 18px',
                borderRadius: 8,
                border: 'none',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {saving ? 'Creating...' : 'Create Course'}
            </button>
          </div>
        </form>
      )}

      <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        {loading ? (
          <LoadingState variant="table" />
        ) : courses.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
            No courses found yet.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '13px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Code</th>
                  <th style={{ padding: '13px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Course Title</th>
                  <th style={{ padding: '13px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Stream / Cohort</th>
                  <th style={{ padding: '13px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Lecturer</th>
                  <th style={{ padding: '13px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Enrolled</th>
                  <th style={{ padding: '13px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleCourses.map((c) => (
                  <tr key={c.course_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '14px 16px', fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <BookOpen size={15} color="#000066" />
                        {c.code}
                      </span>
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: 14, color: '#1e293b' }}>
                      <div style={{ fontWeight: 600 }}>{c.title}</div>
                      <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                        Level {getCourseLevel(c)} · {c.semester} · {c.department}
                      </div>
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: 12 }}>
                      <span
                        style={{
                          background: c.stream === 'Weekend' ? '#fef3c7' : '#eff6ff',
                          color: c.stream === 'Weekend' ? '#92400e' : '#1d4ed8',
                          padding: '4px 10px',
                          borderRadius: 6,
                          fontWeight: 600,
                        }}
                      >
                        {c.class_group}
                      </span>
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: 13, color: '#475569' }}>{c.lecturer_name}</td>
                    <td style={{ padding: '14px 16px', fontSize: 13, fontWeight: 600, color: '#334155' }}>
                      {c.enrolled_count ?? 0} students
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          onClick={() => navigate(`/dashboard/courses/${c.course_id}/sessions`)}
                          style={{
                            background: '#000066',
                            color: '#fff',
                            padding: '7px 12px',
                            borderRadius: 7,
                            border: 'none',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                          }}
                        >
                          <QrCode size={14} />
                          <span>{isLecturer ? 'Sessions & Live QR' : 'View Sessions'}</span>
                        </button>
                        <button
                          onClick={() => openRoster(c)}
                          style={{
                            background: '#f1f5f9',
                            color: '#334155',
                            padding: '7px 12px',
                            borderRadius: 7,
                            border: '1px solid #cbd5e1',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                          }}
                        >
                          <Users size={14} />
                          <span>Roster</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Course Roster Modal */}
      {rosterCourse && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16,
          }}
        >
          <div style={{ background: '#fff', borderRadius: 14, maxWidth: 620, width: '100%', padding: 24, maxHeight: '85vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, color: '#0f172a' }}>{rosterCourse.code} — Enrolled Roster</h3>
                <div style={{ fontSize: 12, color: '#64748b' }}>{rosterCourse.class_group} • {roster.length} enrolled students</div>
              </div>
              <button onClick={() => setRosterCourse(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            {canCreate && (
              <form onSubmit={handleEnrol} style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                <input
                  placeholder="Add student by email or index number (e.g. 0322080011)"
                  value={enrolInput}
                  onChange={(e) => setEnrolInput(e.target.value)}
                  style={{ flex: 1, padding: '9px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13 }}
                />
                <button
                  type="submit"
                  style={{
                    background: '#2563eb',
                    color: '#fff',
                    border: 'none',
                    padding: '9px 14px',
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <UserPlus size={15} />
                  <span>Enrol</span>
                </button>
              </form>
            )}

            {enrolError && <div style={{ color: '#dc2626', fontSize: 12, marginBottom: 12 }}>{enrolError}</div>}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {rosterMeta && (
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 9,
                    padding: '10px 12px',
                    fontSize: 12,
                    color: '#334155',
                    marginBottom: 4,
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <span>
                    Completed lecture weeks: <strong>{rosterMeta.held_sessions} of {rosterMeta.teaching_weeks}</strong> · Maximum allowed absences: <strong>{rosterMeta.max_missed_weeks} weeks</strong>
                  </span>
                  <span style={{ display: 'inline-flex', gap: 10 }}>
                    <span style={{ color: '#15803d', fontWeight: 600 }}>{rosterMeta.counts?.good_standing ?? 0} Good</span>
                    <span style={{ color: '#b45309', fontWeight: 600 }}>{rosterMeta.counts?.at_risk ?? 0} Warning</span>
                    <span style={{ color: '#b91c1c', fontWeight: 600 }}>{rosterMeta.counts?.threshold_reached ?? 0} Limit</span>
                  </span>
                </div>
              )}
              {roster.map((stu) => {
                const standing = stu.standing || 'good_standing';
                const badgeStyle =
                  standing === 'threshold_reached'
                    ? { background: '#fee2e2', color: '#b91c1c', label: stu.standing_label || '3-Week Limit Reached' }
                    : standing === 'at_risk'
                    ? { background: '#fef3c7', color: '#b45309', label: stu.standing_label || 'Warning (2/3 Weeks)' }
                    : { background: '#dcfce7', color: '#15803d', label: stu.standing_label || 'Good Standing' };
                return (
                  <div
                    key={stu.user_id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 12px',
                      background: '#f8fafc',
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: '#0f172a' }}>{stu.full_name}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        {stu.index_or_staff_id} • {stu.email}
                      </div>
                      {stu.held_sessions !== undefined && (
                        <div style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>
                          Attended: <strong>{stu.attended_sessions}/{stu.held_sessions}</strong> wks · Missed: <strong>{stu.missed_weeks}/{stu.max_missed_weeks}</strong> wks
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 600, background: '#eef2ff', color: '#000066', padding: '3px 8px', borderRadius: 6 }}>
                        {stu.stream}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 700, background: badgeStyle.background, color: badgeStyle.color, padding: '3px 8px', borderRadius: 6 }}>
                        {badgeStyle.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};

export default Courses;
