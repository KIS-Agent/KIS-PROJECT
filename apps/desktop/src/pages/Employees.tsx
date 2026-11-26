import React, { useState, useEffect } from 'react';
import {
  UserCog,
  Plus,
  Shield,
  UserCheck,
  AlertCircle,
  CheckCircle2,
  X,
  Lock,
  KeyRound,
  Edit2,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { User, UserRole } from '@inventory/shared';
import { useAuth } from '../context/AuthContext';
import { PageHeader } from '../components/ui/PageHeader';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { formatErrorMessage } from '../utils/errors';

export const Employees: React.FC = () => {
  const { user: currentUser, refreshUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);

  // Create Form State
  const [createFullName, setCreateFullName] = useState('');
  const [createUsername, setCreateUsername] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createRole, setCreateRole] = useState<UserRole>(UserRole.EMPLOYEE);

  // Edit Form State
  const [editFullName, setEditFullName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editRole, setEditRole] = useState<UserRole>(UserRole.EMPLOYEE);
  const [editActive, setEditActive] = useState(true);

  const loadUsers = async () => {
    if (!window.electronAPI) return;
    setLoading(true);
    try {
      const list = await window.electronAPI.listEmployees();
      setUsers(list);
    } catch (err: any) {
      console.error('Failed to load users:', err);
      setError(formatErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const openCreateModal = () => {
    setCreateFullName('');
    setCreateUsername('');
    setCreatePassword('');
    setCreateRole(UserRole.EMPLOYEE);
    setError(null);
    setShowCreateModal(true);
  };

  const openEditModal = (targetUser: User) => {
    setEditingUser(targetUser);
    setEditFullName(targetUser.fullName);
    setEditUsername(targetUser.username);
    setEditPassword('');
    setEditRole(targetUser.role);
    setEditActive(targetUser.active);
    setError(null);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      await window.electronAPI.createEmployee({
        fullName: createFullName.trim(),
        username: createUsername.toLowerCase().trim(),
        password: createPassword,
        role: createRole,
      });

      setShowCreateModal(false);
      setSuccessMsg(`User account "${createUsername.toLowerCase().trim()}" created successfully!`);
      await loadUsers();
    } catch (err: any) {
      setError(formatErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setError(null);
    setSuccessMsg(null);

    if (editPassword && editPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: any = {
        id: editingUser.id,
        fullName: editFullName.trim(),
        username: editUsername.toLowerCase().trim(),
        role: editRole,
        active: editActive,
      };

      if (editPassword && editPassword.trim().length >= 6) {
        payload.password = editPassword.trim();
      }

      await window.electronAPI.updateEmployee(payload);

      // If current admin updated their own profile, refresh session
      if (currentUser && currentUser.id === editingUser.id) {
        await refreshUser();
      }

      setEditingUser(null);
      setSuccessMsg(`Credentials for "${editUsername.toLowerCase().trim()}" updated successfully!`);
      await loadUsers();
    } catch (err: any) {
      setError(formatErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deletingUser) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      await window.electronAPI.deleteEmployee(deletingUser.id);
      setSuccessMsg(`User account "${deletingUser.username}" deleted successfully.`);
      setDeletingUser(null);
      await loadUsers();
    } catch (err: any) {
      setError(formatErrorMessage(err));
      setDeletingUser(null);
    } finally {
      setSubmitting(false);
    }
  };

  const activeAdminsCount = users.filter((u) => u.role === UserRole.ADMIN && u.active).length;

  const columns: ColumnDef<User>[] = [
    {
      id: 'fullName',
      header: 'Full Name',
      minWidth: '180px',
      cell: (row) => {
        const isCurrent = currentUser?.id === row.id;
        return (
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-900">{row.fullName}</span>
            {isCurrent && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#15803D] text-white">
                You
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: 'username',
      header: 'Username (Login ID)',
      minWidth: '140px',
      cell: (row) => (
        <span className="font-mono font-bold text-slate-800">@{row.username}</span>
      ),
    },
    {
      id: 'role',
      header: 'Role',
      minWidth: '110px',
      cell: (row) => (
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
            row.role === UserRole.ADMIN
              ? 'bg-sky-50 text-sky-800 border border-sky-300'
              : 'bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF]'
          }`}
        >
          {row.role}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      align: 'center',
      minWidth: '95px',
      cell: (row) => (
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
            row.active
              ? 'bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF]'
              : 'bg-rose-50 text-rose-700 border border-rose-200'
          }`}
        >
          {row.active ? 'Active' : 'Suspended'}
        </span>
      ),
    },
    {
      id: 'createdAt',
      header: 'Created Date',
      minWidth: '110px',
      cell: (row) => (
        <span className="text-slate-600 font-medium">
          {row.createdAt ? row.createdAt.slice(0, 10) : '-'}
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Actions / Credentials',
      align: 'right',
      stickyRight: true,
      minWidth: '150px',
      cell: (row) => {
        const isCurrent = currentUser?.id === row.id;
        const isOnlyAdmin = row.role === UserRole.ADMIN && activeAdminsCount <= 1;

        return (
          <div className="flex items-center justify-end gap-1.5">
            <button
              onClick={() => openEditModal(row)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold transition-colors"
              title="Change username, update password, or role"
            >
              <Edit2 className="w-3.5 h-3.5 text-slate-600" />
              <span>Edit / Password</span>
            </button>

            <button
              onClick={() => setDeletingUser(row)}
              disabled={isCurrent || isOnlyAdmin}
              className={`p-1.5 rounded-lg border transition-colors ${
                isCurrent || isOnlyAdmin
                  ? 'text-slate-300 border-slate-200 cursor-not-allowed bg-slate-50'
                  : 'text-rose-600 hover:text-rose-700 border-rose-200 hover:bg-rose-50'
              }`}
              title={
                isCurrent
                  ? 'Cannot delete your own active logged-in account'
                  : isOnlyAdmin
                  ? 'Cannot delete the only remaining Administrator'
                  : 'Permanently delete this user account'
              }
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <PageHeader
        title="Staff & User Access Credentials"
        urduTitle="(یوزرز و پاس ورڈ)"
        description="Manage admin & operator login usernames, update passwords, set system roles, and revoke access"
        action={
          <div className="flex items-center gap-2">
            {currentUser && (
              <button
                onClick={() => openEditModal(currentUser)}
                className="flex items-center gap-2 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-semibold shadow-xs transition-colors"
                title="Quickly change your own login username or password"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                <span>Change My Password</span>
              </button>
            )}

            <button
              onClick={openCreateModal}
              className="flex items-center gap-2 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Staff Member</span>
            </button>
          </div>
        }
      />

      {/* Notifications */}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between text-xs text-emerald-800 shadow-xs">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl flex items-center justify-between text-xs text-rose-800 shadow-xs">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-rose-600 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Current Admin Session Highlight & Role Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        {/* Current User Card */}
        <div className="p-4 bg-gradient-to-br from-[#EDF9EE] to-white border border-[#BDE5BF] rounded-2xl space-y-2 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#15803D] font-bold">
              <UserCog className="w-4 h-4" />
              <span>Current Session Account</span>
            </div>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#15803D] text-white">
              YOU
            </span>
          </div>
          <div>
            <div className="text-sm font-extrabold text-slate-900">{currentUser?.fullName}</div>
            <div className="text-xs font-mono text-slate-600 mt-0.5">
              Username: <span className="font-bold text-[#15803D]">@{currentUser?.username}</span>
            </div>
          </div>
          <div className="pt-2 border-t border-emerald-200/60 flex items-center justify-between">
            <span className="text-[11px] text-slate-500 font-medium">Role: {currentUser?.role}</span>
            <button
              onClick={() => currentUser && openEditModal(currentUser)}
              className="text-xs font-bold text-[#15803D] hover:text-[#166534] underline"
            >
              Edit My Credentials →
            </button>
          </div>
        </div>

        {/* Admin Capabilities Card */}
        <div className="p-4 bg-white border border-slate-200/90 shadow-xs rounded-2xl space-y-1.5">
          <div className="flex items-center gap-2 text-sky-700 font-bold">
            <Shield className="w-4 h-4 text-sky-600" />
            <span>ADMIN Role Capabilities</span>
          </div>
          <p className="text-slate-600 leading-relaxed text-[11px]">
            Unrestricted access to all modules: Dashboard, Sales, Customer Ledgers, Receipts, Expenses, Cashbook, Financial Reports, Backups, and Staff Credential Management.
          </p>
        </div>

        {/* Employee Capabilities Card */}
        <div className="p-4 bg-white border border-slate-200/90 shadow-xs rounded-2xl space-y-1.5">
          <div className="flex items-center gap-2 text-emerald-700 font-bold">
            <UserCheck className="w-4 h-4 text-emerald-600" />
            <span>EMPLOYEE Role Scope</span>
          </div>
          <p className="text-slate-600 leading-relaxed text-[11px]">
            Restricted strictly to Buying (Purchases) entry, vendor selection, and stock checks. Confidential sales, profits, customer receivables, and cashbooks are strictly locked.
          </p>
        </div>
      </div>

      {/* Users DataTable */}
      <DataTable<User>
        data={users}
        columns={columns}
        getRowId={(row) => row.id}
        loading={loading}
        emptyMessage="No staff accounts found"
        emptySubMessage="Click 'Add New Staff Member' to set up credentials for cashiers or employees."
        emptyIcon={<UserIcon className="w-10 h-10 text-slate-400 mb-1" />}
      />

      {/* Edit User / Credentials Modal */}
      {editingUser && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-white border border-slate-200/80 shadow-xl rounded-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#15803D]" />
                <h2 className="text-base font-extrabold text-slate-900">
                  Update Credentials: @{editingUser.username}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleUpdateUser} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 mb-1 font-medium">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Username (Login ID) *</label>
                <input
                  type="text"
                  required
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">
                  New Password (leave empty to keep current password)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="Min 6 characters if changing..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">System Role *</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-semibold"
                >
                  <option value={UserRole.EMPLOYEE}>EMPLOYEE (Purchases & Buying Only)</option>
                  <option value={UserRole.ADMIN}>ADMIN (Full Ledger, Sales, Reports & Settings)</option>
                </select>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editActive}
                    onChange={(e) => setEditActive(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                  />
                  <span className="text-slate-800 font-medium">
                    Account is Active (Uncheck to immediately suspend/revoke login)
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-semibold shadow-xs transition-colors"
                >
                  {submitting ? 'Saving Changes...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-white border border-slate-200/80 shadow-xl rounded-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h2 className="text-base font-extrabold text-slate-900">Add New Staff Member</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 mb-1 font-medium">Full Name *</label>
                <input
                  type="text"
                  required
                  value={createFullName}
                  onChange={(e) => setCreateFullName(e.target.value)}
                  placeholder="e.g. Muhammad Bilal"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Username (Login ID) *</label>
                <input
                  type="text"
                  required
                  value={createUsername}
                  onChange={(e) => setCreateUsername(e.target.value)}
                  placeholder="e.g. bilal or employee1"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">Initial Password *</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={createPassword}
                    onChange={(e) => setCreatePassword(e.target.value)}
                    placeholder="Min 6 characters..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-medium">System Role *</label>
                <select
                  value={createRole}
                  onChange={(e) => setCreateRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-semibold"
                >
                  <option value={UserRole.EMPLOYEE}>EMPLOYEE (Purchases & Buying Only)</option>
                  <option value={UserRole.ADMIN}>ADMIN (Full Ledger, Sales, Reports & Settings)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-semibold shadow-xs transition-colors"
                >
                  {submitting ? 'Creating Account...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingUser && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-sm bg-white border border-slate-200/80 shadow-xl rounded-2xl p-6 text-xs">
            <div className="flex items-center gap-3 mb-3 text-rose-600">
              <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Delete User Account</h3>
                <p className="text-[11px] text-slate-500">This action is permanent and cannot be undone.</p>
              </div>
            </div>

            <p className="text-slate-700 leading-relaxed mb-4">
              Are you sure you want to permanently delete account{' '}
              <strong className="text-slate-900 font-mono">@{deletingUser.username}</strong> ({deletingUser.fullName})?
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleDeleteUser}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold shadow-xs transition-colors"
              >
                {submitting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
