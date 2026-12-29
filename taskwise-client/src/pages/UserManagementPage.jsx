import React, { useState, useEffect, useCallback } from "react"
import { getUsers, createUser, updateUser, deleteUser } from "../services/api"
import UserForm from "../components/UserForm"
import { Plus, Pencil, Trash2, ChevronLeft, ChevronRight, Users, AlertTriangle } from "lucide-react"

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

export default function UserManagementPage({ currentUser }) {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [paginationMeta, setPaginationMeta] = useState(null)

  const [roleFilter, setRoleFilter] = useState("all")
  const [jabatanFilter, setJabatanFilter] = useState("")
  const [sortBy, setSortBy] = useState("name_asc")
  const [currentPage, setCurrentPage] = useState(1)

  const debouncedJabatanFilter = useDebounce(jabatanFilter, 350)
  const isFullAdmin = currentUser?.role === "admin"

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
    fetchUsers()
  }

  const handleDelete = async (userId) => {
    if (!window.confirm("Yakin hapus pengguna ini?")) return
    try {
      await deleteUser(userId)
      fetchUsers()
    } catch (err) {
      alert(err.response?.data?.message || "Gagal menghapus pengguna.")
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

  return (
    <div className="space-y-5">
      <div className="pb-4 border-b border-[#edeae9] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Users className="w-5 h-5 text-[#1e1f21]" />
          <div>
            <h1 className="text-xl font-semibold text-[#1e1f21] tracking-tight">Tim & Pengguna</h1>
            <p className="text-xs text-[#6d6e6f]">
              {isFullAdmin
                ? "Kelola anggota, username login, divisi, dan peran akses."
                : "Sebagai Semi-Admin, Anda mengelola akun Karyawan."}
            </p>
          </div>
        </div>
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
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter Peran"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value)
            setCurrentPage(1)
          }}
          className="px-3 py-1.5 rounded-lg border border-[#e5e2e1] bg-white text-xs text-[#1e1f21]"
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
          className="px-3 py-1.5 rounded-lg border border-[#e5e2e1] bg-white text-xs text-[#1e1f21]"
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
          className="px-3 py-1.5 rounded-lg border border-[#e5e2e1] bg-white text-xs text-[#1e1f21] w-48 focus:outline-none focus:border-[#1e1f21]"
        />
      </div>

      {/* Flat Asana Table */}
      <div className="bg-white border border-[#e5e2e1] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#edeae9] text-[13px]">
            <thead className="bg-[#faf9f8]">
              <tr>
                <th className="px-5 py-2.5 text-left text-xs font-medium text-[#6d6e6f]">Anggota</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-[#6d6e6f]">Username / Email</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-[#6d6e6f]">Jabatan & Divisi</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-[#6d6e6f]">Peran</th>
                <th className="px-5 py-2.5 text-right text-xs font-medium text-[#6d6e6f]">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edeae9]">
              {loading && users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-xs text-[#6d6e6f]">
                    Memuat anggota tim...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-xs text-[#8b8c8e]">
                    Tidak ada pengguna ditemukan.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#f9f8f8]">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={u.profile_photo_url}
                          alt={u.name}
                          width={28}
                          height={28}
                          className="w-7 h-7 rounded-full object-cover border border-[#e5e2e1]"
                        />
                        <span className="font-medium text-[#1e1f21]">{u.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-[#1e1f21]">@{u.username || "-"}</p>
                      <p className="text-[11px] text-[#6d6e6f]">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs text-[#1e1f21]">{u.jabatan || "-"}</p>
                      {u.division && <p className="text-[11px] text-[#8b8c8e]">{u.division}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      {canManageTarget(u) ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUser(u)
                              setIsModalOpen(true)
                            }}
                            aria-label={`Edit ${u.name}`}
                            className="p-1.5 rounded hover:bg-[#ebe8e7] text-[#6d6e6f] hover:text-[#1e1f21]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {u.id !== currentUser?.id && (
                            <button
                              type="button"
                              onClick={() => handleDelete(u.id)}
                              aria-label={`Hapus ${u.name}`}
                              className="p-1.5 rounded hover:bg-[#fdecec] text-[#6d6e6f] hover:text-[#b42318]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#8b8c8e]">Terlindungi</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {paginationMeta && paginationMeta.last_page > 1 && (
          <div className="px-5 py-3 border-t border-[#edeae9] flex items-center justify-between text-xs text-[#6d6e6f]">
            <span>
              {paginationMeta.from} - {paginationMeta.to} dari {paginationMeta.total} pengguna
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={paginationMeta.current_page === 1}
                onClick={() => setCurrentPage((p) => p - 1)}
                aria-label="Halaman sebelumnya"
                className="p-1.5 rounded border border-[#e5e2e1] bg-white hover:bg-[#f5f3f3] disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-medium text-[#1e1f21]">
                {paginationMeta.current_page} / {paginationMeta.last_page}
              </span>
              <button
                type="button"
                disabled={paginationMeta.current_page === paginationMeta.last_page}
                onClick={() => setCurrentPage((p) => p + 1)}
                aria-label="Halaman berikutnya"
                className="p-1.5 rounded border border-[#e5e2e1] bg-white hover:bg-[#f5f3f3] disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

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
    </div>
  )
}
