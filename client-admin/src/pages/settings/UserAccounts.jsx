import React, { useState, useEffect, useMemo } from 'react';
import { UserPlus, Users, CheckCircle2, Lock, Unlock } from 'lucide-react';
import { DashboardHeader } from '../../components/dashboard/DashboardComponents';
import CustomSelect from '../../components/CustomSelect';
import LoadingState from '../../components/LoadingState';
import platformService from '../../services/platformService';

const ROLE_OPTIONS = [
  { value: 'student', label: 'Junior Member (Student)' },
  { value: 'lecturer', label: 'Course Lecturer' },
  { value: 'hod', label: 'Head of Department (HOD)' },
  { value: 'dean_faculty', label: 'Dean of Faculty / School' },
  { value: 'quality_assurance', label: 'Planning & Quality Assurance' },
  { value: 'admin', label: 'ICT & Academic Affairs (SRIS)' },
];

const ROLE_LABEL = {
  student: 'Student',
  lecturer: 'Course Lecturer',
  hod: 'Head of Department',
  dean_faculty: 'Dean of Faculty',
  quality_assurance: 'Planning & QA',
  admin: 'ICT / SRIS Admin',
};

const FALLBACK_FACULTIES = [
  'Faculty of Applied Sciences and Technology',
  'Faculty of Engineering',
  'Faculty of Built and Natural Environment',
  'Faculty of Art and Design',
  'Faculty of Applied Social Sciences',
  'HTU Business School',
];

const FALLBACK_DEPARTMENTS = [
  'Computer Science',
  'Information and Communication Technology',
  'Hospitality and Tourism Management',
  'Food Science and Technology',
  'Statistical Sciences',
  'Agro-Enterprise Development',
  'Electrical/Electronic Engineering',
  'Mechanical and Automobile Engineering',
  'Civil Engineering',
  'Agricultural Engineering',
  'Management Sciences',
  'Accounting and Finance',
];

const UserAccounts = () => {
  const [users, setUsers] = useState([]);
  const [faculties, setFaculties] = useState(FALLBACK_FACULTIES);
  const [facultyMeta, setFacultyMeta] = useState([]);
  const [departments, setDepartments] = useState(FALLBACK_DEPARTMENTS);
  const [roleFilter, setRoleFilter] = useState('');
  const [facultyFilter, setFacultyFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 50;
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [form, setForm] = useState({
    full_name: '',
    index_or_staff_id: '',
    email: '',
    role: 'student',
    faculty: '',
    department: 'Computer Science',
    stream: 'Regular',
    class_group: 'BTech CS 400 Regular',
    password: 'Password@123',
  });

  const load = async () => {
    try {
      setLoading(true);
      const list = await platformService.getUsers();
      setUsers(list);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    platformService
      .getHandbookMeta()
      .then((meta) => {
        if (meta?.faculties?.length) {
          setFacultyMeta(meta.faculties);
          setFaculties(meta.faculties.map((f) => f.name));
        }
        if (meta?.departments?.length) {
          setDepartments(meta.departments.map((d) => d.department));
        }
      })
      .catch(() => {});
  }, []);

  const facultyOptions = useMemo(
    () => faculties.map((f) => ({ value: f, label: f })),
    [faculties]
  );

  const departmentOptions = useMemo(
    () => departments.map((d) => ({ value: d, label: d })),
    [departments]
  );

  const filterDepartmentOptions = useMemo(() => {
    let list = departments;
    if (facultyFilter && facultyMeta.length) {
      const fac = facultyMeta.find((f) => f.name === facultyFilter);
      if (fac?.departments?.length) list = fac.departments;
    }
    return [
      { value: '', label: 'All Departments' },
      ...list.map((d) => ({ value: d, label: d })),
    ];
  }, [departments, facultyFilter, facultyMeta]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (facultyFilter && u.faculty !== facultyFilter) return false;
      if (departmentFilter && u.department !== departmentFilter) return false;
      if (!q) return true;
      return (
        (u.full_name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.index_or_staff_id || '').toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q) ||
        (u.faculty || '').toLowerCase().includes(q) ||
        (u.class_group || '').toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, facultyFilter, departmentFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedUsers = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredUsers.slice(start, start + PAGE_SIZE);
  }, [filteredUsers, safePage]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!form.full_name.trim() || !form.index_or_staff_id.trim()) {
      setError('Full name and Index / Staff ID are required.');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        ...form,
        faculty: form.role === 'dean_faculty' ? form.faculty : null,
        department: ['hod', 'student'].includes(form.role) ? form.department : null,
      };
      const created = await platformService.createUser(payload);
      setNotice(
        payload.role === 'student'
          ? `Account provisioned for ${created.full_name} (${created.email}). Matching courses for ${created.department} (${created.stream}) have been auto-enrolled.`
          : `Account provisioned for ${created.full_name} (${created.email}).`
      );
      setForm({
        full_name: '',
        index_or_staff_id: '',
        email: '',
        role: 'student',
        faculty: '',
        department: 'Computer Science',
        stream: 'Regular',
        class_group: 'BTech CS 400 Regular',
        password: 'Password@123',
      });
      setShowForm(false);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (u) => {
    setError('');
    setNotice('');
    try {
      await platformService.toggleUserStatus(u.user_id, !u.is_active);
      setNotice(`${u.full_name} is now ${!u.is_active ? 'active' : 'inactive'}.`);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div style={{ padding: '0 0 24px' }}>
      <DashboardHeader
        title="Institutional User Accounts"
        subtitle="ICT Directorate & Academic Affairs (SRIS) — provision staff and student accounts across HTU faculties and departments."
        actions={
          <button
            onClick={() => setShowForm((v) => !v)}
            style={{
              background: '#000066',
              color: '#fff',
              border: 'none',
              padding: '9px 16px',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <UserPlus size={15} />
            <span>{showForm ? 'Cancel' : 'Provision Account'}</span>
          </button>
        }
      />

      <div style={{ padding: '0 14px' }}>
        {error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '11px 14px', borderRadius: 9, marginBottom: 14, fontSize: 13 }}>
            {error}
          </div>
        )}
        {notice && (
          <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', padding: '11px 14px', borderRadius: 9, marginBottom: 14, fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={15} />
            <span>{notice}</span>
          </div>
        )}

        {showForm && (
          <form
            onSubmit={handleCreate}
            style={{
              background: '#fff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 20,
              marginBottom: 20,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 12,
            }}
          >
            <CustomSelect
              value={form.role}
              onChange={(role) =>
                setForm((prev) => ({
                  ...prev,
                  role,
                  faculty: role === 'dean_faculty' ? (prev.faculty || faculties[0] || '') : '',
                  department: ['hod', 'student'].includes(role) ? (prev.department || departments[0] || '') : '',
                }))
              }
              options={ROLE_OPTIONS}
            />
            <input
              placeholder="Full Name (e.g. Dr. Kofi Mensah)"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              required
              style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13.5 }}
            />
            <input
              placeholder={form.role === 'student' ? 'Index Number (e.g. 0322080020)' : 'Staff ID (e.g. HTU-LEC-030)'}
              value={form.index_or_staff_id}
              onChange={(e) => {
                const idVal = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  index_or_staff_id: idVal,
                  email: prev.role === 'student' && idVal.trim() ? `${idVal.trim().toLowerCase()}@htu.edu.gh` : prev.email,
                }));
              }}
              required
              style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13.5 }}
            />
            <input
              placeholder="Institutional Email (auto-filled for students)"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13.5 }}
            />
            {form.role === 'dean_faculty' && (
              <CustomSelect
                value={form.faculty}
                onChange={(faculty) => setForm({ ...form, faculty })}
                placeholder="Select Faculty"
                options={facultyOptions}
              />
            )}
            {['hod', 'student'].includes(form.role) && (
              <CustomSelect
                value={form.department}
                onChange={(department) => setForm({ ...form, department })}
                placeholder="Select Department"
                options={departmentOptions}
              />
            )}
            {['admin', 'quality_assurance', 'lecturer'].includes(form.role) && (
              <div style={{ padding: '10px 12px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: 12.5, color: '#475569', display: 'flex', alignItems: 'center' }}>
                No fixed faculty or department (university-wide / cross-faculty)
              </div>
            )}
            {form.role === 'student' && (
              <>
                <CustomSelect
                  value={form.stream}
                  onChange={(stream) => setForm({ ...form, stream, class_group: `BTech CS 400 ${stream}` })}
                  options={[
                    { value: 'Regular', label: 'Regular Stream' },
                    { value: 'Weekend', label: 'Weekend Stream' },
                  ]}
                />
                <input
                  placeholder="Class Group (e.g. BTech CS 400 Regular)"
                  value={form.class_group}
                  onChange={(e) => setForm({ ...form, class_group: e.target.value })}
                  style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13.5 }}
                />
              </>
            )}
            <input
              placeholder="Initial Password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13.5 }}
            />
            <div style={{ gridColumn: '1 / -1' }}>
              <button
                type="submit"
                disabled={saving}
                style={{
                  background: '#000066',
                  color: '#fff',
                  border: 'none',
                  padding: '10px 18px',
                  borderRadius: 8,
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {saving ? 'Provisioning...' : 'Create Institutional Account'}
              </button>
            </div>
          </form>
        )}

        {/* Filter strip */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            placeholder="Search by name, email, index/staff ID, faculty, department, or class..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            style={{ flex: '1 1 240px', minWidth: 220, padding: '9px 13px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 13.5, background: '#fff' }}
          />
          <CustomSelect
            value={roleFilter}
            onChange={(val) => { setRoleFilter(val); setPage(1); }}
            style={{ width: 205 }}
            options={[{ value: '', label: 'All Institutional Roles' }, ...ROLE_OPTIONS]}
          />
          <CustomSelect
            value={facultyFilter}
            onChange={(val) => {
              setFacultyFilter(val);
              setDepartmentFilter('');
              setPage(1);
            }}
            style={{ width: 235 }}
            options={[{ value: '', label: 'All Faculties' }, ...facultyOptions]}
          />
          <CustomSelect
            value={departmentFilter}
            onChange={(val) => { setDepartmentFilter(val); setPage(1); }}
            style={{ width: 225 }}
            options={filterDepartmentOptions}
          />
          {(roleFilter || facultyFilter || departmentFilter || search) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setRoleFilter('');
                setFacultyFilter('');
                setDepartmentFilter('');
                setPage(1);
              }}
              style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                color: '#475569',
                padding: '9px 12px',
                borderRadius: 8,
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Clear
            </button>
          )}
        </div>

        {/* Users table */}
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden' }}>
          {loading ? (
            <LoadingState variant="table" />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                    {['Full Name', 'Index / Staff ID', 'Email', 'Office / Role', 'Department & Faculty', 'Status', 'Action'].map((h) => (
                      <th key={h} style={{ padding: '12px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginatedUsers.map((u) => (
                    <tr key={u.user_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 14px', fontSize: 13.5, fontWeight: 600, color: '#0f172a' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                          <Users size={14} color="#000066" />
                          {u.full_name}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: 12.5, fontWeight: 600, color: '#334155' }}>{u.index_or_staff_id}</td>
                      <td style={{ padding: '12px 14px', fontSize: 12.5, color: '#475569' }}>{u.email}</td>
                      <td style={{ padding: '12px 14px' }}>
                        <span style={{ fontSize: 11.5, fontWeight: 700, background: '#eef2ff', color: '#000066', padding: '3px 9px', borderRadius: 6 }}>
                          {ROLE_LABEL[u.role] || u.role}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: 12.5, color: '#334155' }}>
                        {u.department ? (
                          <>
                            <div style={{ fontWeight: 600 }}>{u.department}</div>
                            <div style={{ fontSize: 11, color: '#64748b' }}>
                              {u.class_group ? `${u.class_group} · ` : ''}{u.faculty || ''}
                            </div>
                          </>
                        ) : u.faculty ? (
                          <>
                            <div style={{ fontWeight: 600 }}>{u.faculty}</div>
                            <div style={{ fontSize: 11, color: '#64748b' }}>Faculty-wide (no single department)</div>
                          </>
                        ) : (
                          <div style={{ fontSize: 12, color: '#64748b' }}>University-wide (no fixed unit)</div>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: 999,
                            background: u.is_active ? '#dcfce7' : '#fee2e2',
                            color: u.is_active ? '#15803d' : '#b91c1c',
                          }}
                        >
                          {u.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <button
                          onClick={() => handleToggle(u)}
                          style={{
                            background: '#f8fafc',
                            color: '#334155',
                            border: '1px solid #cbd5e1',
                            padding: '5px 10px',
                            borderRadius: 7,
                            fontSize: 11.5,
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                          }}
                        >
                          {u.is_active ? <Lock size={12} /> : <Unlock size={12} />}
                          <span>{u.is_active ? 'Deactivate' : 'Activate'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredUsers.length > 0 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    borderTop: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    fontSize: 12.5,
                    color: '#475569',
                  }}
                >
                  <span>
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredUsers.length)} of {filteredUsers.length.toLocaleString()} accounts
                  </span>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      style={{
                        padding: '5px 11px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        background: safePage <= 1 ? '#f1f5f9' : '#fff',
                        color: safePage <= 1 ? '#94a3b8' : '#334155',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: safePage <= 1 ? 'not-allowed' : 'pointer',
                      }}
                    >
                      Previous
                    </button>
                    <span style={{ fontWeight: 600, color: '#0f172a' }}>
                      Page {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      style={{
                        padding: '5px 11px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        background: safePage >= totalPages ? '#f1f5f9' : '#fff',
                        color: safePage >= totalPages ? '#94a3b8' : '#334155',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: safePage >= totalPages ? 'not-allowed' : 'pointer',
                      }}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default UserAccounts;
