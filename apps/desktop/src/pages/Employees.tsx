import React, { useState, useEffect } from 'react';
import {
  UserCog,
  Plus,
  Shield,
  UserCheck,
  UserX,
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white border border-slate-200/80 shadow-sm p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-extrabold text-slate-900 tracking-wide">
              Staff & User Access Credentials
            </h1>
            <span dir="rtl" className="font-urdu text-sm font-bold text-[#15803D]">
              (یوزرز و پاس ورڈ)
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage admin & operator login usernames, update passwords, set system roles, and revoke access
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {currentUser && (
            <button
              onClick={() => openEditModal(currentUser)}
              className="flex items-center gap-2 px-3.5 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-semibold shadow-sm transition-colors"
              title="Quickly change your own login username or password"
            >
              <KeyRound className="w-4 h-4 text-amber-600" />
              <span>Change My Password</span>
            </button>
          )}

          <button
            onClick={openCreateModal}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Staff Member</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between text-xs text-emerald-800 shadow-sm">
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
        <div className="p-4 bg-rose-50 border border-rose-300 rounded-xl flex items-center justify-between text-xs text-rose-800 shadow-sm">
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
        <div className="p-4 bg-gradient-to-br from-[#EDF9EE] to-white border border-[#BDE5BF] rounded-2xl space-y-2 shadow-sm">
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
        <div className="p-4 bg-white border border-slate-200/80 shadow-sm rounded-2xl space-y-1.5">
          <div className="flex items-center gap-2 text-sky-700 font-bold">
            <Shield className="w-4 h-4 text-sky-600" />
            <span>ADMIN Role Capabilities</span>
          </div>
          <p className="text-slate-600 leading-relaxed text-[11px]">
            Unrestricted access to all modules: Dashboard, Sales, Customer Ledgers, Receipts, Expenses, Cashbook, Financial Reports, Backups, and Staff Credential Management.
          </p>
        </div>

        {/* Employee Capabilities Card */}
        <div className="p-4 bg-white border border-slate-200/80 shadow-sm rounded-2xl space-y-1.5">
          <div className="flex items-center gap-2 text-emerald-700 font-bold">
            <UserCheck className="w-4 h-4 text-emerald-600" />
            <span>EMPLOYEE Role Scope</span>
          </div>
          <p className="text-slate-600 leading-relaxed text-[11px]">
            Restricted strictly to Buying (Purchases) entry, vendor selection, and stock checks. Confidential sales, profits, customer receivables, and cashbooks are strictly locked.
          </p>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white border border-slate-200/80 shadow-sm rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserIcon className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">
              System Accounts & Passwords ({users.length})
            </h2>
          </div>
          <div className="text-xs text-slate-500 font-medium">
            Active Admins: <span className="font-bold text-[#15803D]">{activeAdminsCount}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b-2 border-slate-200 bg-slate-100/90 text-slate-900 font-bold text-xs uppercase tracking-wider">
                <th className="py-3 px-4">Full Name</th>
                <th className="py-3 px-4">Username (Login ID)</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4">Created Date</th>
                <th className="py-3 px-4 text-right">Actions / Credentials</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isCurrent = currentUser?.id === u.id;
                const isOnlyAdmin = u.role === UserRole.ADMIN && activeAdminsCount <= 1;

                return (
                  <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>{u.fullName}</span>
                        {isCurrent && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#15803D] text-white">
                            You
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-800">
                      @{u.username}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          u.role === UserRole.ADMIN
                            ? 'bg-sky-50 text-sky-800 border border-sky-300'
                            : 'bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF]'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          u.active
                            ? 'bg-[#EDF9EE] text-[#15803D] border border-[#BDE5BF]'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {u.active ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-medium">
                      {u.createdAt ? u.createdAt.slice(0, 10) : '-'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => openEditModal(u)}
                          className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold transition-colors"
                          title="Change username, update password, or role"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-slate-600" />
                          <span>Edit / Password</span>
                        </button>

                        <button
                          onClick={() => setDeletingUser(u)}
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
                    </td>
                  </tr>
                );
              })}

              {users.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500 font-medium">
                    {loading ? 'Loading staff accounts...' : 'No staff accounts found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit User / Credentials Modal */}
      {editingUser && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-white border border-slate-200/80 shadow-2xl rounded-2xl p-6">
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
                <label className="block text-slate-700 mb-1 font-semibold">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  placeholder="e.g. Tariq Mehmood"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-semibold">
                  Login Username *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-400 font-mono">@</span>
                  <input
                    type="text"
                    required
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    placeholder="username"
                    className="w-full pl-7 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-mono"
                  />
                </div>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Used by this person to log in to the software.
                </p>
              </div>

              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-1.5">
                <label className="block text-amber-900 font-semibold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-700" />
                  <span>Change Password</span>
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Enter new password (or leave blank to keep current)"
                  className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-slate-900 focus:outline-none focus:border-amber-500"
                />
                <p className="text-[10px] text-amber-800">
                  Leave this field completely blank if you do not want to alter the existing password.
                </p>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-semibold">Assigned Role</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  disabled={editingUser.role === UserRole.ADMIN && activeAdminsCount <= 1}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                >
                  <option value={UserRole.ADMIN}>ADMIN (Full Business & Financial Management)</option>
                  <option value={UserRole.EMPLOYEE}>EMPLOYEE (Purchases / Buying Operator)</option>
                </select>
                {editingUser.role === UserRole.ADMIN && activeAdminsCount <= 1 && (
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Cannot demote the only remaining Administrator.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-semibold">Account Login Access</label>
                <div className="flex items-center gap-4 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="accountStatus"
                      checked={editActive === true}
                      onChange={() => setEditActive(true)}
                      className="text-[#15803D] focus:ring-emerald-500"
                    />
                    <span className="font-medium text-emerald-800">Active (Allowed to Log In)</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="accountStatus"
                      checked={editActive === false}
                      onChange={() => setEditActive(false)}
                      disabled={currentUser?.id === editingUser.id}
                      className="text-rose-600 focus:ring-rose-500"
                    />
                    <span className="font-medium text-rose-800">Suspended / Deactivated</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-semibold shadow-sm"
                >
                  {submitting ? 'Saving Changes...' : 'Save Credentials'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create New Staff Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-white border border-slate-200/80 shadow-2xl rounded-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-[#15803D]" />
                <h2 className="text-base font-extrabold text-slate-900">Create Staff Member Account</h2>
              </div>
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
                <label className="block text-slate-700 mb-1 font-semibold">Full Name *</label>
                <input
                  type="text"
                  required
                  value={createFullName}
                  onChange={(e) => setCreateFullName(e.target.value)}
                  placeholder="e.g. Tariq Mehmood"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-semibold">Login Username *</label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-slate-400 font-mono">@</span>
                  <input
                    type="text"
                    required
                    value={createUsername}
                    onChange={(e) => setCreateUsername(e.target.value)}
                    placeholder="tariq"
                    className="w-full pl-7 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-semibold">
                  Password (min 6 characters) *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1 font-semibold">Assigned System Role *</label>
                <select
                  value={createRole}
                  onChange={(e) => setCreateRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600 focus:bg-white"
                >
                  <option value={UserRole.EMPLOYEE}>EMPLOYEE (Purchasing / Buying Operator)</option>
                  <option value={UserRole.ADMIN}>ADMIN (Full Business Management)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg font-semibold shadow-sm"
                >
                  {submitting ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {deletingUser && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-white border border-rose-200 shadow-2xl rounded-2xl p-6">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-200 mb-4">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Delete User Account</h2>
                <p className="text-xs text-rose-700 font-medium">Permanent deletion warning</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Are you sure you want to permanently delete user account{' '}
              <span className="font-bold text-slate-900">{deletingUser.fullName}</span> (
              <span className="font-mono font-bold text-slate-900">@{deletingUser.username}</span>)?
              This will revoke their login access immediately.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium border border-slate-200 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                disabled={submitting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold text-xs shadow-sm"
              >
                {submitting ? 'Deleting...' : 'Yes, Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
