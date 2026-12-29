import React, { useState, useEffect, useCallback } from "react"
import {
  getUsers,
  createUser,
  updateUser,
  deleteUser,
  getPermissionsCatalog,
  updateUserPermissions,
  resetUserPassword,
} from "../services/api"
import { hasPermission } from "../utils/userPreferences"
import UserForm from "../components/UserForm"
import Modal from "../components/Modal"
import {
  Plus,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Users,
  AlertTriangle,
  ShieldCheck,
  KeyRound,
  Copy,
  RefreshCw,
  Loader2,
  Check,
  Eye,
  EyeOff,
} from "lucide-react"

function useDebounce(value, delay) {
  const [debouncedValue, setDebouncedValue] = useState(value)
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay)
    return () => clearTimeout(handler)
  }, [value, delay])
  return debouncedValue
}

const RoleBadge = ({ role }) => {
  const cfg = {
    admin: { label: "Admin", cls: "bg-[#1F4D3A] text-[#F7F5EF]" },
    semi_admin: { label: "Semi Admin", cls: "bg-[#F7B896] text-[#202B28]" },
    employee: { label: "Employee", cls: "bg-[#E6F0EA] text-[#202B28]" },
  }
  const c = cfg[role] || cfg.employee
  return <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${c.cls}`}>{c.label}</span>
}

const generateRandomPassword = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#!"
  let out = ""
  for (let i = 0; i < 10; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return out
}

export default function UserManagementPage({ currentUser }) {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [feedback, setFeedback] = useState("")
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [paginationMeta, setPaginationMeta] = useState(null)

  const [roleFilter, setRoleFilter] = useState("all")
  const [jabatanFilter, setJabatanFilter] = useState("")
  const [sortBy, setSortBy] = useState("name_asc")
  const [currentPage, setCurrentPage] = useState(1)

  // Permission Matrix Modal state
  const [permCatalog, setPermCatalog] = useState({ groups: [], role_defaults: {} })
  const [permTarget, setPermTarget] = useState(null)
  const [permDraft, setPermDraft] = useState({})
  const [savingPerms, setSavingPerms] = useState(false)

  // Reset Password Modal state
  const [resetTarget, setResetTarget] = useState(null)
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [revokeSessions, setRevokeSessions] = useState(true)
  const [showPw, setShowPw] = useState(false)
  const [savingReset, setSavingReset] = useState(false)
  const [resetError, setResetError] = useState("")
  const [copiedPw, setCopiedPw] = useState(false)

  const debouncedJabatanFilter = useDebounce(jabatanFilter, 350)
  const isFullAdmin = currentUser?.role === "admin"
  const canManageUsers = hasPermission(currentUser, "users.manage")
  const canResetPasswords = hasPermission(currentUser, "users.reset_password")

  useEffect(() => {
    getPermissionsCatalog()
      .then((res) => setPermCatalog(res.data || { groups: [], role_defaults: {} }))
      .catch(() => {})
  }, [])

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true)
      const response = await getUsers({
        page: currentPage,
        role: roleFilter,
        sort_by: sortBy,
        jabatan: debouncedJabatanFilter,
      })
      setUsers(response.data.data || [])
      setPaginationMeta(response.data.meta)
      setError(null)
    } catch {
      setError("Gagal memuat data pengguna. Anda mungkin tidak memiliki akses.")
    } finally {
      setLoading(false)
    }
  }, [currentPage, roleFilter, sortBy, debouncedJabatanFilter])

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  const handleSubmit = async (userData) => {
    const payload = { ...userData }
    if (editingUser && !payload.password) {
      delete payload.password
      delete payload.password_confirmation
    }
    if (!payload.username) delete payload.username
    if (editingUser) await updateUser(editingUser.id, payload)
    else await createUser(payload)
    setIsModalOpen(false)
    setEditingUser(null)
    setFeedback(editingUser ? "Data pengguna berhasil diperbarui." : "Pengguna baru berhasil ditambahkan.")
    fetchUsers()
  }

  const handleDelete = async (userId) => {
    if (!window.confirm("Yakin hapus pengguna ini?")) return
    try {
      await deleteUser(userId)
      setFeedback("Pengguna berhasil dihapus.")
      fetchUsers()
    } catch (err) {
      alert(err.response?.data?.message || "Gagal menghapus pengguna.")
    }
  }

  // Permission Modal handlers
  const openPermissionsModal = (targetUser) => {
    setPermTarget(targetUser)
    setPermDraft({ ...(targetUser.permissions || {}) })
  }

  const togglePermKey = (key) => {
    setPermDraft((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const toggleGroupAll = (group, nextVal) => {
    setPermDraft((prev) => {
      const updated = { ...prev }
      group.items.forEach((it) => {
        updated[it.key] = nextVal
      })
      return updated
    })
  }

  const applyRolePreset = (roleName) => {
    const preset = permCatalog.role_defaults?.[roleName]
    if (preset) setPermDraft({ ...preset })
  }

  const handleSavePermissions = async (resetToDefault = false) => {
    if (!permTarget) return
    setSavingPerms(true)
    try {
      const res = await updateUserPermissions(
        permTarget.id,
        resetToDefault ? { reset_to_role_default: true } : { permissions: permDraft }
      )
      setFeedback(res.data.message || "Hak akses pengguna berhasil diperbarui.")
      setPermTarget(null)
      fetchUsers()
    } catch (err) {
      alert(err.response?.data?.message || "Gagal menyimpan hak akses.")
    } finally {
      setSavingPerms(false)
    }
  }

  // Reset Password Modal handlers
  const openResetModal = (targetUser) => {
    setResetTarget(targetUser)
    setNewPassword("")
    setConfirmPassword("")
    setRevokeSessions(true)
    setShowPw(false)
    setResetError("")
    setCopiedPw(false)
  }

  const handleGeneratePw = () => {
    const pw = generateRandomPassword()
    setNewPassword(pw)
    setConfirmPassword(pw)
    setShowPw(true)
    setCopiedPw(false)
  }

  const handleCopyPw = () => {
    if (!newPassword) return
    navigator.clipboard?.writeText(newPassword)
    setCopiedPw(true)
    setTimeout(() => setCopiedPw(false), 1800)
  }

  const handleConfirmResetPassword = async (e) => {
    e.preventDefault()
    if (!resetTarget) return
    if (newPassword.length < 6) {
      setResetError("Password baru minimal 6 karakter.")
      return
    }
    if (newPassword !== confirmPassword) {
      setResetError("Konfirmasi password tidak cocok.")
      return
    }
    setSavingReset(true)
    setResetError("")
    try {
      const res = await resetUserPassword(resetTarget.id, {
        password: newPassword,
        password_confirmation: confirmPassword,
        revoke_sessions: revokeSessions,
      })
      setFeedback(res.data.message || `Password untuk ${resetTarget.name} berhasil diperbarui.`)
      setResetTarget(null)
    } catch (err) {
      setResetError(err.response?.data?.message || "Gagal mereset password pengguna.")
    } finally {
      setSavingReset(false)
    }
  }

  const canManageTarget = (target) => isFullAdmin || target.role === "employee"

  if (error) {
    return (
      <div className="p-4 bg-[#fdecec] border border-[#f5c2c2] rounded-lg flex items-center gap-2.5 text-[#b42318] text-sm">
        <AlertTriangle className="h-4 w-4" />
        <span>{error}</span>
      </div>
    )
  }

  const enabledPermCount = (u) => {
    const p = u.permissions || {}
    return Object.values(p).filter(Boolean).length
  }

  const totalPermCount = permCatalog.groups.reduce((sum, g) => sum + g.items.length, 0) || 21

  return (
    <div className="space-y-5">
      <div className="pb-4 border-b border-[#E5E1D6] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Users className="w-5 h-5 text-[#1F4D3A]" />
          <div>
            <h1 className="text-xl font-semibold text-[#202B28] tracking-tight">Tim, Pengguna & Hak Akses</h1>
            <p className="text-xs text-[#5A6863]">
              {isFullAdmin
                ? "Kelola anggota tim, reset password pengguna, dan atur izin akses per fitur secara detail."
                : "Kelola akun karyawan yang berada di bawah kewenangan Anda."}
            </p>
          </div>
        </div>
        {canManageUsers && (
          <button
            type="button"
            onClick={() => {
              setEditingUser(null)
              setIsModalOpen(true)
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Pengguna
          </button>
        )}
      </div>

      {feedback && (
        <div className="px-3.5 py-2.5 rounded-lg bg-[#E6F0EA] border border-[#A7C4B2] text-[#1F4D3A] text-xs font-medium flex justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback("")} className="font-bold">×</button>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter Peran"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value)
            setCurrentPage(1)
          }}
          className="px-3 py-1.5 rounded-lg border border-[#E5E1D6] bg-white text-xs text-[#202B28]"
        >
          {isFullAdmin ? (
            <>
              <option value="all">Semua Peran</option>
              <option value="admin">Admin</option>
              <option value="semi_admin">Semi Admin</option>
              <option value="employee">Employee</option>
            </>
          ) : (
            <option value="employee">Employee</option>
          )}
        </select>

        <select
          aria-label="Urutkan"
          value={sortBy}
          onChange={(e) => {
            setSortBy(e.target.value)
            setCurrentPage(1)
          }}
          className="px-3 py-1.5 rounded-lg border border-[#E5E1D6] bg-white text-xs text-[#202B28]"
        >
          <option value="name_asc">Nama (A-Z)</option>
          <option value="name_desc">Nama (Z-A)</option>
          <option value="jabatan_asc">Jabatan (A-Z)</option>
          <option value="jabatan_desc">Jabatan (Z-A)</option>
        </select>

        <input
          type="text"
          placeholder="Filter jabatan..."
          value={jabatanFilter}
          onChange={(e) => {
            setJabatanFilter(e.target.value)
            setCurrentPage(1)
          }}
          className="px-3 py-1.5 rounded-lg border border-[#E5E1D6] bg-white text-xs text-[#202B28] w-48 focus:outline-none focus:border-[#1F4D3A]"
        />
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E5E1D6] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#EFECE3] text-[13px]">
            <thead className="bg-[#FAF9F5]">
              <tr>
                <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#5A6863]">Anggota</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-[#5A6863]">Username / Email</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-[#5A6863]">Jabatan & Divisi</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-[#5A6863]">Peran & Izin</th>
                <th className="px-5 py-2.5 text-right text-xs font-semibold text-[#5A6863]">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE3]">
              {loading && users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-xs text-[#5A6863]">
                    Memuat anggota tim...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-xs text-[#7B8984]">
                    Tidak ada pengguna ditemukan.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#FAF9F5]">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={u.profile_photo_url}
                          alt={u.name}
                          width={30}
                          height={30}
                          className="w-7.5 h-7.5 rounded-full object-cover border border-[#E5E1D6] bg-[#F7F5EF]"
                        />
                        <span className="font-medium text-[#202B28]">{u.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-[#202B28]">@{u.username || "-"}</p>
                      <p className="text-[11px] text-[#5A6863]">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs text-[#202B28]">{u.jabatan || "-"}</p>
                      {u.division && <p className="text-[11px] text-[#7B8984]">{u.division}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <RoleBadge role={u.role} />
                        {u.role !== "admin" && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                              u.has_custom_permissions
                                ? "bg-[#EEF4FE] text-[#1F468E]"
                                : "bg-[#F7F5EF] text-[#5A6863]"
                            }`}
                          >
                            {u.has_custom_permissions ? "Kustom" : "Standar"} ({enabledPermCount(u)}/{totalPermCount})
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {canManageTarget(u) ? (
                        <div className="inline-flex items-center gap-1">
                          {isFullAdmin && u.role !== "admin" && (
                            <button
                              type="button"
                              onClick={() => openPermissionsModal(u)}
                              title="Atur Hak Akses (Permissions)"
                              aria-label={`Atur hak akses ${u.name}`}
                              className="px-2 py-1 rounded-md bg-[#E6F0EA] hover:bg-[#D5E6DC] text-[#1F4D3A] text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" /> Hak Akses
                            </button>
                          )}
                          {canResetPasswords && (
                            <button
                              type="button"
                              onClick={() => openResetModal(u)}
                              title="Reset / Ganti Password"
                              aria-label={`Reset password ${u.name}`}
                              className="p-1.5 rounded hover:bg-[#FDF0E8] text-[#5A6863] hover:text-[#9A3412]"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canManageUsers && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUser(u)
                                setIsModalOpen(true)
                              }}
                              title="Edit Data Pengguna"
                              aria-label={`Edit ${u.name}`}
                              className="p-1.5 rounded hover:bg-[#EFECE3] text-[#5A6863] hover:text-[#202B28]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canManageUsers && u.id !== currentUser?.id && (
                            <button
                              type="button"
                              onClick={() => handleDelete(u.id)}
                              title="Hapus Pengguna"
                              aria-label={`Hapus ${u.name}`}
                              className="p-1.5 rounded hover:bg-[#fdecec] text-[#5A6863] hover:text-[#b42318]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#7B8984]">Terlindungi</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {paginationMeta && paginationMeta.last_page > 1 && (
          <div className="px-5 py-3 border-t border-[#EFECE3] flex items-center justify-between text-xs text-[#5A6863]">
            <span>
              {paginationMeta.from} - {paginationMeta.to} dari {paginationMeta.total} pengguna
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={paginationMeta.current_page === 1}
                onClick={() => setCurrentPage((p) => p - 1)}
                aria-label="Halaman sebelumnya"
                className="p-1.5 rounded border border-[#E5E1D6] bg-white hover:bg-[#F7F5EF] disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-medium text-[#202B28]">
                {paginationMeta.current_page} / {paginationMeta.last_page}
              </span>
              <button
                type="button"
                disabled={paginationMeta.current_page === paginationMeta.last_page}
                onClick={() => setCurrentPage((p) => p + 1)}
                aria-label="Halaman berikutnya"
                className="p-1.5 rounded border border-[#E5E1D6] bg-white hover:bg-[#F7F5EF] disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Edit / Create User Modal */}
      <UserForm
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setEditingUser(null)
        }}
        onSubmit={handleSubmit}
        initialData={editingUser}
        currentUser={currentUser}
      />

      {/* Granular Permission Checkbox Matrix Modal */}
      <Modal
        isOpen={Boolean(permTarget)}
        onClose={() => setPermTarget(null)}
        title={permTarget ? `Atur Hak Akses: ${permTarget.name}` : "Atur Hak Akses"}
      >
        {permTarget && (
          <div className="space-y-4 max-h-[78vh] overflow-y-auto pr-1 custom-scrollbar">
            <div className="p-3 rounded-lg bg-[#F7F5EF] border border-[#E5E1D6] flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#202B28]">
                <span className="font-semibold">{permTarget.name}</span>{" "}
                <span className="text-[#5A6863]">({permTarget.jabatan || permTarget.role})</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyRolePreset("employee")}
                  className="px-2 py-1 rounded bg-white border border-[#CFC9BA] hover:bg-[#EFECE3] text-[11px] font-medium text-[#202B28]"
                >
                  Preset Employee
                </button>
                <button
                  type="button"
                  onClick={() => applyRolePreset("semi_admin")}
                  className="px-2 py-1 rounded bg-white border border-[#CFC9BA] hover:bg-[#EFECE3] text-[11px] font-medium text-[#202B28]"
                >
                  Preset Semi-Admin
                </button>
                <button
                  type="button"
                  onClick={() => applyRolePreset("admin")}
                  className="px-2 py-1 rounded bg-[#E6F0EA] border border-[#A7C4B2] hover:bg-[#D5E6DC] text-[11px] font-semibold text-[#1F4D3A]"
                >
                  Centang Semua
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {permCatalog.groups.map((grp) => {
                const allChecked = grp.items.every((it) => Boolean(permDraft[it.key]))
                return (
                  <div key={grp.group} className="rounded-xl border border-[#E5E1D6] overflow-hidden">
                    <div className="px-3.5 py-2 bg-[#FAF9F5] border-b border-[#E5E1D6] flex items-center justify-between">
                      <span className="text-xs font-bold text-[#1F4D3A] uppercase tracking-wider">{grp.label}</span>
                      <button
                        type="button"
                        onClick={() => toggleGroupAll(grp, !allChecked)}
                        className="text-[11px] font-semibold text-[#5A6863] hover:text-[#1F4D3A]"
                      >
                        {allChecked ? "Hapus Semua" : "Pilih Semua"}
                      </button>
                    </div>
                    <div className="divide-y divide-[#EFECE3] bg-white">
                      {grp.items.map((item) => (
                        <label
                          key={item.key}
                          className="flex items-start gap-2.5 px-3.5 py-2.5 hover:bg-[#FAF9F5] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(permDraft[item.key])}
                            onChange={() => togglePermKey(item.key)}
                            className="mt-0.5 w-4 h-4 accent-[#1F4D3A] flex-shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#202B28] leading-snug">{item.label}</p>
                            <p className="text-[11px] text-[#5A6863] mt-0.5">{item.desc}</p>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E5E1D6]">
              <button
                type="button"
                disabled={savingPerms}
                onClick={() => handleSavePermissions(true)}
                className="px-3 py-1.5 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-xs font-medium text-[#5A6863]"
              >
                Reset ke Default Role
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPermTarget(null)}
                  className="px-3.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs font-medium text-[#202B28]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={savingPerms}
                  onClick={() => handleSavePermissions(false)}
                  className="px-4 py-1.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {savingPerms && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Simpan Hak Akses
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Admin Reset Password Modal */}
      <Modal
        isOpen={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={resetTarget ? `Reset Password: ${resetTarget.name}` : "Reset Password"}
      >
        {resetTarget && (
          <form onSubmit={handleConfirmResetPassword} className="space-y-4">
            <p className="text-xs text-[#5A6863]">
              Atur password baru untuk akun <strong className="text-[#202B28]">@{resetTarget.username || resetTarget.email}</strong>.
            </p>

            {resetError && (
              <div className="p-2.5 rounded-lg bg-[#fdecec] border border-[#f5c2c2] text-xs text-[#b42318]">
                {resetError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGeneratePw}
                className="px-3 py-1.5 rounded-lg bg-[#E6F0EA] hover:bg-[#D5E6DC] text-[#1F4D3A] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Buat Password Acak
              </button>
              {newPassword && (
                <button
                  type="button"
                  onClick={handleCopyPw}
                  className="px-3 py-1.5 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-xs font-medium text-[#202B28] inline-flex items-center gap-1"
                >
                  {copiedPw ? <Check className="w-3.5 h-3.5 text-[#1F4D3A]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedPw ? "Tersalin" : "Salin Password"}
                </button>
              )}
            </div>

            <div>
              <label htmlFor="rst-pw" className="block text-xs font-semibold text-[#202B28] mb-1">
                Password Baru
              </label>
              <div className="relative">
                <input
                  id="rst-pw"
                  type={showPw ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="Minimal 6 karakter"
                  className="w-full px-3 py-2 pr-9 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label="Tampilkan atau sembunyikan password"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5A6863]"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="rst-pw-conf" className="block text-xs font-semibold text-[#202B28] mb-1">
                Konfirmasi Password Baru
              </label>
              <input
                id="rst-pw-conf"
                type={showPw ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={6}
                placeholder="Ketik ulang password baru"
                className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
              />
            </div>

            <label className="flex items-start gap-2 text-xs text-[#202B28] bg-[#FAF9F5] p-3 rounded-lg border border-[#E5E1D6] cursor-pointer">
              <input
                type="checkbox"
                checked={revokeSessions}
                onChange={(e) => setRevokeSessions(e.target.checked)}
                className="mt-0.5 accent-[#1F4D3A]"
              />
              <span>
                <strong>Keluarkan semua sesi login aktif pengguna ini</strong> (pengguna diminta masuk ulang menggunakan password baru).
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#EFECE3]">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs font-medium text-[#202B28]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingReset}
                className="px-4 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {savingReset && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Simpan Password Baru
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
