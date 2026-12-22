import { useState, useEffect, useCallback } from 'react';
import userService from '../../services/userService';
import CustomSelect from '../../components/CustomSelect';

const ROLES = [
  { value: '', label: 'All Roles' },
  { value: 'student', label: 'Student' },
  { value: 'lecturer', label: 'Lecturer' },
  { value: 'hod', label: 'HOD' },
  { value: 'dean_faculty', label: 'Dean of Faculty' },
  { value: 'dean_students', label: 'Dean of Students' },
  { value: 'admin', label: 'Admin' },
  { value: 'staff', label: 'Staff' },
  { value: 'src', label: 'SRC' },
  { value: 'finance', label: 'Finance' },
  { value: 'admissions', label: 'Admissions' },
  { value: 'quality_assurance', label: 'Quality Assurance' },
  { value: 'academic_affairs', label: 'Academic Affairs' },
  { value: 'counseling', label: 'Counseling' },
];

const ROLE_COLORS = {
  student: '#3B82F6',
  lecturer: '#8B5CF6',
  hod: '#EC4899',
  dean_faculty: '#F59E0B',
  dean_students: '#10B981',
  admin: '#EF4444',
  staff: '#6B7280',
  src: '#14B8A6',
  finance: '#F97316',
  admissions: '#6366F1',
  quality_assurance: '#84CC16',
  academic_affairs: '#0EA5E9',
  counseling: '#A855F7',
};

export default function UsersManagement() {
  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'duplicates'
  const [users, setUsers] = useState([]);
  const [duplicates, setDuplicates] = useState({ nameDuplicates: [], emailDuplicates: [] });
  const [loading, setLoading] = useState(false);
  const [dupLoading, setDupLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [pagination, setPagination] = useState({ page: 1, total: 0, pages: 1 });
  const [confirmDelete, setConfirmDelete] = useState(null); // user to delete
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: pagination.page, limit: 30 };
      if (search) params.search = search;
      if (roleFilter) params.role = roleFilter;
      if (statusFilter !== '') params.isActive = statusFilter;
      const data = await userService.getUsers(params);
      setUsers(data.users || data || []);
      if (data.pagination) setPagination(data.pagination);
    } catch (err) {
      showToast(err.message || 'Failed to load users', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter, pagination.page]);

  const fetchDuplicates = async () => {
    setDupLoading(true);
    try {
      const data = await userService.getDuplicates();
      setDuplicates(data);
    } catch (err) {
      showToast(err.message || 'Failed to load duplicates', 'error');
    } finally {
      setDupLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    if (activeTab === 'duplicates') fetchDuplicates();
  }, [activeTab]);

  const handleDelete = async (userId) => {
    try {
      await userService.deleteUser(userId);
      showToast('User deleted successfully');
      setConfirmDelete(null);
      fetchUsers();
      if (activeTab === 'duplicates') fetchDuplicates();
    } catch (err) {
      showToast(err.message || 'Failed to delete user', 'error');
    }
  };

  const handleToggleStatus = async (userId) => {
    try {
      await userService.toggleUserStatus(userId);
      showToast('User status updated');
      fetchUsers();
    } catch (err) {
      showToast(err.message || 'Failed to update status', 'error');
    }
  };

  const handleResetPassword = async (userId) => {
    try {
      await userService.resetPassword(userId);
      showToast('Password reset successfully');
    } catch (err) {
      showToast(err.message || 'Failed to reset password', 'error');
    }
  };

  const formatDate = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

  const totalDups = (duplicates.nameDuplicates?.length || 0) + (duplicates.emailDuplicates?.length || 0);

  return (
    <div style={{ minHeight: '100vh', background: '#F8FAFC', padding: '24px' }}>
      {/* Toast */}
      {toast && (
        <div style={{
          position: 'fixed', top: 20, right: 20, zIndex: 9999,
          background: toast.type === 'error' ? '#FEF2F2' : '#F0FDF4',
          border: `1px solid ${toast.type === 'error' ? '#FECACA' : '#BBF7D0'}`,
          color: toast.type === 'error' ? '#DC2626' : '#16A34A',
          padding: '12px 20px', borderRadius: 12, fontWeight: 600,
          boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
          display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <span>{toast.type === 'error' ? '✕' : '✓'}</span> {toast.message}
        </div>
      )}

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 28, fontWeight: 800, color: '#0F172A', margin: 0 }}>User Management</h1>
        <p style={{ color: '#64748B', marginTop: 4, fontSize: 14 }}>
          Manage all users, find duplicates, reset passwords and more.
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 24, background: '#F1F5F9', borderRadius: 12, padding: 4, width: 'fit-content' }}>
        {[
          { key: 'users', label: '👥 All Users' },
          { key: 'duplicates', label: `⚠️ Duplicates${totalDups > 0 ? ` (${totalDups})` : ''}` },
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            style={{
              padding: '8px 20px', borderRadius: 9, border: 'none', cursor: 'pointer', fontWeight: 600,
              fontSize: 14, transition: 'all 0.2s',
              background: activeTab === tab.key ? '#FFFFFF' : 'transparent',
              color: activeTab === tab.key ? '#000066' : '#64748B',
              boxShadow: activeTab === tab.key ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'users' && (
        <>
          {/* Filters */}
          <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Search by name, email or ID..."
              value={search}
              onChange={e => { setSearch(e.target.value); setPagination(p => ({ ...p, page: 1 })); }}
              style={{
                flex: 1, minWidth: 220, padding: '10px 14px', borderRadius: 8,
                border: '1px solid #cbd5e1', outline: 'none', fontSize: 14,
                background: '#FFFFFF', color: '#0F172A',
              }}
            />
            <CustomSelect
              value={roleFilter}
              onChange={(val) => { setRoleFilter(val); setPagination(p => ({ ...p, page: 1 })); }}
              options={ROLES}
              style={{ width: 170 }}
            />
            <CustomSelect
              value={statusFilter}
              onChange={(val) => { setStatusFilter(val); setPagination(p => ({ ...p, page: 1 })); }}
              style={{ width: 150 }}
              options={[
                { value: '', label: 'All Status' },
                { value: 'true', label: 'Active' },
                { value: 'false', label: 'Inactive' },
              ]}
            />
            <button onClick={fetchUsers} style={{
              padding: '10px 20px', borderRadius: 10, border: 'none', background: '#000066',
              color: '#FFFFFF', fontWeight: 600, fontSize: 14, cursor: 'pointer',
            }}>Refresh</button>
          </div>

          {/* Table */}
          <div style={{ background: '#FFFFFF', borderRadius: 16, overflow: 'hidden', boxShadow: '0 1px 8px rgba(0,0,0,0.06)', border: '1px solid #E2E8F0' }}>
            {loading ? (
              <div style={{ padding: 60, textAlign: 'center', color: '#64748B' }}>Loading users…</div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                    {['Name', 'Email', 'Username / ID', 'Role', 'Status', 'Last Login', 'Actions'].map(h => (
                      <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: 0.5 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {users.length === 0 ? (
                    <tr><td colSpan={7} style={{ padding: 40, textAlign: 'center', color: '#94A3B8' }}>No users found.</td></tr>
                  ) : users.map((u, i) => (
                    <tr key={u._id || u.id} style={{ borderBottom: '1px solid #F1F5F9', background: i % 2 === 0 ? '#FFFFFF' : '#FAFAFA' }}>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{
                            width: 36, height: 36, borderRadius: '50%', background: ROLE_COLORS[u.role] || '#CBD5E1',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: '#FFFFFF', fontWeight: 800, fontSize: 14, flexShrink: 0,
                          }}>{(u.name || 'U').charAt(0).toUpperCase()}</div>
                          <span style={{ fontWeight: 600, color: '#0F172A', fontSize: 14 }}>{u.name}</span>
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px', color: '#475569', fontSize: 13 }}>{u.email}</td>
                      <td style={{ padding: '12px 16px', color: '#475569', fontSize: 13 }}>
                        <div>{u.username || '—'}</div>
                        {u.staffId && <div style={{ color: '#94A3B8', fontSize: 11 }}>ID: {u.staffId}</div>}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{
                          padding: '3px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700,
                          background: `${ROLE_COLORS[u.role]}18`, color: ROLE_COLORS[u.role] || '#64748B',
                        }}>{u.role?.replace(/_/g, ' ').toUpperCase()}</span>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{
                          padding: '3px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700,
                          background: u.isActive ? '#F0FDF4' : '#FEF2F2',
                          color: u.isActive ? '#16A34A' : '#DC2626',
                        }}>{u.isActive ? 'Active' : 'Inactive'}</span>
                      </td>
                      <td style={{ padding: '12px 16px', color: '#94A3B8', fontSize: 12 }}>{formatDate(u.lastLogin)}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            onClick={() => handleToggleStatus(u._id || u.id)}
                            title={u.isActive ? 'Deactivate' : 'Activate'}
                            style={{ padding: '5px 10px', borderRadius: 7, border: '1.5px solid #E2E8F0', background: '#F8FAFC', cursor: 'pointer', fontSize: 13 }}
                          >{u.isActive ? '🔒' : '🔓'}</button>
                          <button
                            onClick={() => handleResetPassword(u._id || u.id)}
                            title="Reset Password"
                            style={{ padding: '5px 10px', borderRadius: 7, border: '1.5px solid #E2E8F0', background: '#F8FAFC', cursor: 'pointer', fontSize: 13 }}
                          >🔑</button>
                          <button
                            onClick={() => setConfirmDelete(u)}
                            title="Delete User"
                            style={{ padding: '5px 10px', borderRadius: 7, border: '1.5px solid #FECACA', background: '#FEF2F2', cursor: 'pointer', fontSize: 13 }}
                          >🗑️</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination */}
          {pagination.pages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 20 }}>
              <button disabled={pagination.page <= 1} onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}
                style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #E2E8F0', background: '#FFFFFF', cursor: 'pointer' }}>← Prev</button>
              <span style={{ padding: '8px 16px', color: '#64748B', fontSize: 14 }}>Page {pagination.page} of {pagination.pages}</span>
              <button disabled={pagination.page >= pagination.pages} onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}
                style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #E2E8F0', background: '#FFFFFF', cursor: 'pointer' }}>Next →</button>
            </div>
          )}
        </>
      )}

      {activeTab === 'duplicates' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: '#0F172A', margin: 0 }}>Duplicate Users</h2>
              <p style={{ color: '#64748B', fontSize: 13, marginTop: 4 }}>
                Users sharing the same name or email are grouped below. Delete the duplicate entries to clean up the system.
              </p>
            </div>
            <button onClick={fetchDuplicates} style={{
              padding: '10px 20px', borderRadius: 10, border: 'none', background: '#000066',
              color: '#FFFFFF', fontWeight: 600, fontSize: 14, cursor: 'pointer',
            }}>🔄 Re-scan</button>
          </div>

          {dupLoading ? (
            <div style={{ padding: 60, textAlign: 'center', color: '#64748B' }}>Scanning for duplicates…</div>
          ) : (
            <>
              {/* Name Duplicates */}
              {duplicates.nameDuplicates?.length > 0 && (
                <div style={{ marginBottom: 32 }}>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: '#F59E0B', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                    ⚠️ Same Name ({duplicates.nameDuplicates.length} groups)
                  </h3>
                  {duplicates.nameDuplicates.map((group, gi) => (
                    <DuplicateGroup key={gi} group={group} onDelete={setConfirmDelete} />
                  ))}
                </div>
              )}

              {/* Email Duplicates */}
              {duplicates.emailDuplicates?.length > 0 && (
                <div style={{ marginBottom: 32 }}>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: '#EF4444', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                    🔴 Same Email ({duplicates.emailDuplicates.length} groups)
                  </h3>
                  {duplicates.emailDuplicates.map((group, gi) => (
                    <DuplicateGroup key={gi} group={group} onDelete={setConfirmDelete} />
                  ))}
                </div>
              )}

              {duplicates.nameDuplicates?.length === 0 && duplicates.emailDuplicates?.length === 0 && (
                <div style={{
                  padding: 48, textAlign: 'center', background: '#F0FDF4',
                  borderRadius: 16, border: '1px solid #BBF7D0',
                }}>
                  <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
                  <p style={{ color: '#16A34A', fontWeight: 700, fontSize: 16 }}>No duplicate users found!</p>
                  <p style={{ color: '#64748B', fontSize: 13 }}>Your user database looks clean.</p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 9000,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{ background: '#FFFFFF', borderRadius: 20, padding: 32, maxWidth: 400, width: '90%', boxShadow: '0 20px 60px rgba(0,0,0,0.15)' }}>
            <div style={{ fontSize: 36, textAlign: 'center', marginBottom: 16 }}>🗑️</div>
            <h3 style={{ textAlign: 'center', fontWeight: 800, fontSize: 18, color: '#0F172A', marginBottom: 8 }}>Delete User?</h3>
            <p style={{ textAlign: 'center', color: '#64748B', fontSize: 14, marginBottom: 24 }}>
              Are you sure you want to permanently delete <strong>{confirmDelete.name}</strong>? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => setConfirmDelete(null)}
                style={{ flex: 1, padding: '12px', borderRadius: 10, border: '1.5px solid #E2E8F0', background: '#F8FAFC', fontWeight: 600, cursor: 'pointer', color: '#475569' }}>
                Cancel
              </button>
              <button onClick={() => handleDelete(confirmDelete._id || confirmDelete.id)}
                style={{ flex: 1, padding: '12px', borderRadius: 10, border: 'none', background: '#EF4444', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DuplicateGroup({ group, onDelete }) {
  return (
    <div style={{
      background: '#FFFFFF', border: '1px solid #FEE2E2', borderRadius: 14,
      marginBottom: 12, overflow: 'hidden',
    }}>
      <div style={{ padding: '10px 16px', background: '#FFF7ED', borderBottom: '1px solid #FEE2E2' }}>
        <span style={{ fontWeight: 700, color: '#92400E', fontSize: 13 }}>
          "{group._id}" — {group.count} accounts
        </span>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: '#FAFAFA' }}>
            {['Name', 'Email', 'Username / Staff ID', 'Role', 'Status', 'Created', ''].map(h => (
              <th key={h} style={{ padding: '8px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {group.users.map((u, i) => (
            <tr key={u._id} style={{ borderTop: '1px solid #F1F5F9' }}>
              <td style={{ padding: '10px 14px', fontWeight: 600, color: '#0F172A', fontSize: 13 }}>{u.name}</td>
              <td style={{ padding: '10px 14px', color: '#475569', fontSize: 13 }}>{u.email}</td>
              <td style={{ padding: '10px 14px', color: '#64748B', fontSize: 12 }}>
                <div>{u.username || '—'}</div>
                {u.staffId && <div style={{ color: '#94A3B8', fontSize: 11 }}>ID: {u.staffId}</div>}
              </td>
              <td style={{ padding: '10px 14px', fontSize: 12 }}>
                <span style={{ padding: '2px 8px', borderRadius: 99, background: '#F1F5F9', color: '#475569', fontWeight: 600 }}>
                  {u.role?.replace(/_/g, ' ')}
                </span>
              </td>
              <td style={{ padding: '10px 14px' }}>
                <span style={{ padding: '2px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: u.isActive ? '#F0FDF4' : '#FEF2F2', color: u.isActive ? '#16A34A' : '#DC2626' }}>
                  {u.isActive ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td style={{ padding: '10px 14px', color: '#94A3B8', fontSize: 12 }}>
                {u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-GB') : '—'}
                {u.lastLogin && <div style={{ fontSize: 10 }}>Last login: {new Date(u.lastLogin).toLocaleDateString('en-GB')}</div>}
              </td>
              <td style={{ padding: '10px 14px' }}>
                {i > 0 && (
                  <button
                    onClick={() => onDelete(u)}
                    style={{
                      padding: '5px 12px', borderRadius: 7, border: '1.5px solid #FECACA',
                      background: '#FEF2F2', color: '#EF4444', fontWeight: 700, fontSize: 12, cursor: 'pointer',
                    }}
                  >Delete Duplicate</button>
                )}
                {i === 0 && <span style={{ fontSize: 11, color: '#94A3B8' }}>Original</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
