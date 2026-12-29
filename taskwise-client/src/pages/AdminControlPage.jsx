import { useState, useEffect, useCallback } from "react"
import {
  getAdminLogs,
  pruneAdminLogs,
  getAdminErrorLogs,
  getAdminBackups,
  createAdminBackup,
  downloadAdminBackup,
  deleteAdminBackup,
} from "../services/api"
import { hasPermission } from "../utils/userPreferences"
import {
  ShieldAlert,
  Activity,
  AlertOctagon,
  DatabaseBackup,
  Search,
  RefreshCw,
  Trash2,
  Download,
  HardDrive,
  ChevronLeft,
  ChevronRight,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Info,
  Archive,
} from "lucide-react"

const CATEGORY_LABELS = {
  auth: "Autentikasi",
  user: "Pengguna & Profil",
  task: "Tugas",
  project: "Proyek",
  upload: "Upload & Keamanan",
  tools: "Tools & MoM",
  complaint: "Keluhan",
  backup: "Backup",
  announcement: "Pengumuman",
  journal: "Jurnal",
  error: "Error Sistem",
  system: "Sistem",
}

const LEVEL_BADGES = {
  info: { label: "Info", cls: "bg-[#E6F0EA] text-[#1F4D3A]", icon: Info },
  warning: { label: "Peringatan", cls: "bg-[#FDF0E8] text-[#9A3412]", icon: AlertTriangle },
  error: { label: "Error", cls: "bg-[#fdecec] text-[#b42318]", icon: AlertOctagon },
}

export default function AdminControlPage({ currentUser, users = [] }) {
  const canViewLogs = currentUser?.role === "admin" || hasPermission(currentUser, "system.view_logs")
  const canManageBackups = currentUser?.role === "admin" || hasPermission(currentUser, "system.manage_backups")
  const isAdmin = canViewLogs || canManageBackups
  const [activeTab, setActiveTab] = useState(canViewLogs ? "logs" : "backups") // logs | errors | backups

  // Audit logs state
  const [logs, setLogs] = useState([])
  const [stats, setStats] = useState({ total_24h: 0, errors_24h: 0, warnings_24h: 0, active_users_24h: 0 })
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [loadingLogs, setLoadingLogs] = useState(true)
  const [searchInput, setSearchInput] = useState("")
  const [debouncedQ, setDebouncedQ] = useState("")
  const [levelFilter, setLevelFilter] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("")
  const [userFilter, setUserFilter] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [page, setPage] = useState(1)
  const [expandedLogId, setExpandedLogId] = useState(null)

  // Server Error Log state
  const [serverErrors, setServerErrors] = useState([])
  const [logFileSizeKb, setLogFileSizeKb] = useState(0)
  const [errorSearch, setErrorSearch] = useState("")
  const [loadingErrors, setLoadingErrors] = useState(false)

  // Backup state
  const [backups, setBackups] = useState([])
  const [zipSupported, setZipSupported] = useState(true)
  const [loadingBackups, setLoadingBackups] = useState(false)
  const [creatingBackup, setCreatingBackup] = useState(false)
  const [downloadingName, setDownloadingName] = useState(null)

  const [feedback, setFeedback] = useState("")
  const [errorMsg, setErrorMsg] = useState("")

  // Debounce search 350ms
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(searchInput.trim())
      setPage(1)
    }, 350)
    return () => clearTimeout(t)
  }, [searchInput])

  const fetchLogs = useCallback(async () => {
    if (!isAdmin) return
    setLoadingLogs(true)
    try {
      const res = await getAdminLogs({
        q: debouncedQ,
        level: levelFilter,
        category: categoryFilter,
        user_id: userFilter,
        date_from: dateFrom,
        date_to: dateTo,
        page,
        per_page: 25,
      })
      setLogs(res.data.data || [])
      setStats(res.data.stats || { total_24h: 0, errors_24h: 0, warnings_24h: 0, active_users_24h: 0 })
      setMeta(res.data.meta || { current_page: 1, last_page: 1, total: 0 })
    } catch {
      setErrorMsg("Gagal memuat log aktivitas sistem.")
    } finally {
      setLoadingLogs(false)
    }
  }, [isAdmin, debouncedQ, levelFilter, categoryFilter, userFilter, dateFrom, dateTo, page])

  const fetchServerErrors = useCallback(async () => {
    if (!isAdmin) return
    setLoadingErrors(true)
    try {
      const res = await getAdminErrorLogs({ q: errorSearch.trim() })
      setServerErrors(res.data.entries || [])
      setLogFileSizeKb(res.data.file_size_kb || 0)
    } catch {
      setErrorMsg("Gagal membaca log error server.")
    } finally {
      setLoadingErrors(false)
    }
  }, [isAdmin, errorSearch])

  const fetchBackups = useCallback(async () => {
    if (!isAdmin) return
    setLoadingBackups(true)
    try {
      const res = await getAdminBackups()
      setBackups(res.data.data || [])
      setZipSupported(res.data.zip_supported !== false)
    } catch {
      setErrorMsg("Gagal memuat daftar backup sistem.")
    } finally {
      setLoadingBackups(false)
    }
  }, [isAdmin])

  useEffect(() => {
    if (activeTab === "logs") fetchLogs()
    else if (activeTab === "errors") fetchServerErrors()
    else if (activeTab === "backups") fetchBackups()
  }, [activeTab, fetchLogs, fetchServerErrors, fetchBackups])

  const handlePruneLogs = async () => {
    if (!window.confirm("Hapus catatan log yang lebih lama dari 30 hari untuk menjaga kecepatan database?")) return
    setErrorMsg("")
    try {
      const res = await pruneAdminLogs(30)
      setFeedback(res.data.message)
      fetchLogs()
    } catch {
      setErrorMsg("Gagal membersihkan log lama.")
    }
  }

  const handleCreateBackup = async (includeMedia) => {
    setCreatingBackup(true)
    setErrorMsg("")
    setFeedback("")
    try {
      const res = await createAdminBackup(includeMedia)
      setFeedback(res.data.message || "Backup berhasil dibuat.")
      fetchBackups()
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Gagal membuat backup sistem.")
    } finally {
      setCreatingBackup(false)
    }
  }

  const handleDownloadBackup = async (filename) => {
    setDownloadingName(filename)
    try {
      const res = await downloadAdminBackup(filename)
      const blob = new Blob([res.data])
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      setErrorMsg(`Gagal mengunduh file backup ${filename}.`)
    } finally {
      setDownloadingName(null)
    }
  }

  const handleDeleteBackup = async (filename) => {
    if (!window.confirm(`Hapus file backup "${filename}" secara permanen?`)) return
    try {
      await deleteAdminBackup(filename)
      setFeedback(`Backup ${filename} berhasil dihapus.`)
      fetchBackups()
    } catch {
      setErrorMsg("Gagal menghapus file backup.")
    }
  }

  if (!isAdmin) {
    return (
      <div className="bg-white border border-[#E5E1D6] rounded-xl p-10 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-[#b42318] mx-auto" />
        <h2 className="text-base font-semibold text-[#202B28]">Akses Dibatasi</h2>
        <p className="text-xs text-[#5A6863]">Halaman Log Aktivitas & Backup Sistem hanya tersedia untuk Administrator.</p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="pb-4 border-b border-[#E5E1D6] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="w-5 h-5 text-[#1F4D3A]" />
          <div>
            <h1 className="text-xl font-semibold text-[#202B28] tracking-tight">Log Aktivitas & Backup Sistem</h1>
            <p className="text-xs text-[#5A6863]">
              Pantau jejak aktivitas seluruh pengguna, deteksi gangguan server, dan kelola cadangan database secara aman.
            </p>
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-5 border-b border-[#E5E1D6] overflow-x-auto" role="tablist">
        {[
          ...(canViewLogs ? [{ id: "logs", label: "Log Aktivitas Pengguna", icon: Activity }] : []),
          ...(canViewLogs ? [{ id: "errors", label: "Log Error Server", icon: AlertOctagon }] : []),
          ...(canManageBackups ? [{ id: "backups", label: "Backup & Cadangan Data", icon: DatabaseBackup }] : []),
        ].map((t) => {
          const Icon = t.icon
          const active = activeTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 pb-2.5 text-[13px] font-semibold border-b-2 whitespace-nowrap transition-colors ${
                active
                  ? "border-[#1F4D3A] text-[#1F4D3A]"
                  : "border-transparent text-[#5A6863] hover:text-[#202B28]"
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          )
        })}
      </div>

      {feedback && (
        <div className="px-3.5 py-2.5 rounded-lg bg-[#E6F0EA] border border-[#A7C4B2] text-[#1F4D3A] text-xs font-medium flex justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback("")} className="font-bold">×</button>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="px-3.5 py-2.5 rounded-lg bg-[#fdecec] border border-[#f5c2c2] text-[#b42318] text-xs flex justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg("")} className="font-bold">×</button>
        </div>
      )}

      {/* TAB 1: AUDIT LOGS */}
      {activeTab === "logs" && (
        <div className="space-y-4">
          {/* 24h KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-[#E5E1D6] rounded-xl p-3.5">
              <p className="text-[11px] font-semibold text-[#5A6863] uppercase">Aktivitas (24 Jam)</p>
              <p className="text-2xl font-bold text-[#202B28] mt-1">{stats.total_24h}</p>
            </div>
            <div className="bg-white border border-[#E5E1D6] rounded-xl p-3.5">
              <p className="text-[11px] font-semibold text-[#5A6863] uppercase">Pengguna Aktif</p>
              <p className="text-2xl font-bold text-[#1F4D3A] mt-1">{stats.active_users_24h}</p>
            </div>
            <div className="bg-white border border-[#E5E1D6] rounded-xl p-3.5">
              <p className="text-[11px] font-semibold text-[#5A6863] uppercase">Peringatan (4xx)</p>
              <p className="text-2xl font-bold text-[#9A3412] mt-1">{stats.warnings_24h}</p>
            </div>
            <div className="bg-white border border-[#E5E1D6] rounded-xl p-3.5">
              <p className="text-[11px] font-semibold text-[#5A6863] uppercase">Error Sistem (5xx)</p>
              <p className="text-2xl font-bold text-[#b42318] mt-1">{stats.errors_24h}</p>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="bg-white border border-[#E5E1D6] rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-[#7B8984] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Cari nama pengguna, aktivitas, IP, atau rute..."
                  aria-label="Cari log aktivitas"
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
                />
              </div>

              <select
                aria-label="Filter kategori log"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value)
                  setPage(1)
                }}
                className="px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
              >
                <option value="">Semua Kategori</option>
                {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>{lbl}</option>
                ))}
              </select>

              <select
                aria-label="Filter level log"
                value={levelFilter}
                onChange={(e) => {
                  setLevelFilter(e.target.value)
                  setPage(1)
                }}
                className="px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
              >
                <option value="">Semua Level</option>
                <option value="info">Info</option>
                <option value="warning">Peringatan</option>
                <option value="error">Error</option>
              </select>

              <select
                aria-label="Filter pengguna log"
                value={userFilter}
                onChange={(e) => {
                  setUserFilter(e.target.value)
                  setPage(1)
                }}
                className="px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
              >
                <option value="">Semua Pengguna</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFECE3]">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A6863]">
                <span>Periode:</span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value)
                    setPage(1)
                  }}
                  aria-label="Tanggal mulai log"
                  className="px-2 py-1 rounded border border-[#CFC9BA] text-xs text-[#202B28]"
                />
                <span>s/d</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value)
                    setPage(1)
                  }}
                  aria-label="Tanggal akhir log"
                  className="px-2 py-1 rounded border border-[#CFC9BA] text-xs text-[#202B28]"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchLogs}
                  className="px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-xs font-medium text-[#202B28] inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Muat Ulang
                </button>
                <button
                  type="button"
                  onClick={handlePruneLogs}
                  className="px-2.5 py-1.5 rounded-lg border border-[#f5c2c2] bg-[#fdecec] hover:bg-[#fbd5d5] text-xs font-medium text-[#b42318] inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Bersihkan &gt; 30 Hari
                </button>
              </div>
            </div>
          </div>

          {/* Paginated Audit Log Table */}
          <div className="bg-white border border-[#E5E1D6] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FAF9F5] border-b border-[#E5E1D6] text-[11px] font-semibold text-[#5A6863] uppercase">
                    <th className="px-3.5 py-2.5">Waktu</th>
                    <th className="px-3.5 py-2.5">Pengguna</th>
                    <th className="px-3.5 py-2.5">Kategori</th>
                    <th className="px-3.5 py-2.5">Aktivitas & Keterangan</th>
                    <th className="px-3.5 py-2.5">Level</th>
                    <th className="px-3.5 py-2.5">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE3]">
                  {loadingLogs ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-[#7B8984]">
                        Memuat jejak aktivitas...
                      </td>
                    </tr>
                  ) : logs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-[#7B8984]">
                        Tidak ada catatan log yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => {
                      const lv = LEVEL_BADGES[log.level] || LEVEL_BADGES.info
                      const LvIcon = lv.icon
                      const isExpanded = expandedLogId === log.id
                      return (
                        <tr
                          key={log.id}
                          onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                          className="hover:bg-[#FAF9F5] cursor-pointer align-top"
                        >
                          <td className="px-3.5 py-2.5 whitespace-nowrap text-[#5A6863]">
                            {new Date(log.created_at).toLocaleString("id-ID", {
                              day: "2-digit",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                              second: "2-digit",
                            })}
                          </td>
                          <td className="px-3.5 py-2.5 font-medium text-[#202B28] whitespace-nowrap">
                            {log.user_name || "Sistem"}
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-[#F7F5EF] border border-[#E5E1D6] text-[11px] font-medium text-[#202B28]">
                              {CATEGORY_LABELS[log.category] || log.category}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-[#202B28] max-w-md">
                            <p className="leading-snug">{log.description}</p>
                            {isExpanded && (
                              <div className="mt-2 p-2 rounded bg-[#F7F5EF] border border-[#E5E1D6] font-mono text-[10.5px] text-[#5A6863] space-y-1">
                                <div>Aksi: {log.action} · {log.method || "-"} {log.route || "-"} ({log.status_code || "-"})</div>
                                {log.user_agent && <div className="truncate">Perangkat: {log.user_agent}</div>}
                                {log.context && (
                                  <pre className="whitespace-pre-wrap break-all text-[#202B28]">
                                    {JSON.stringify(log.context, null, 2)}
                                  </pre>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${lv.cls}`}>
                              <LvIcon className="w-3 h-3" /> {lv.label}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#5A6863] whitespace-nowrap">
                            {log.ip_address || "-"}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {meta.last_page > 1 && (
              <div className="flex items-center justify-between px-4 py-2.5 border-t border-[#E5E1D6] bg-[#FAF9F5] text-xs text-[#5A6863]">
                <span>
                  Halaman {meta.current_page} dari {meta.last_page} ({meta.total} catatan)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-[#CFC9BA] bg-white disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={page >= meta.last_page}
                    onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
                    className="p-1.5 rounded-lg border border-[#CFC9BA] bg-white disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SERVER ERROR LOG TAIL */}
      {activeTab === "errors" && (
        <div className="space-y-3">
          <div className="bg-white border border-[#E5E1D6] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-[#7B8984] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={errorSearch}
                onChange={(e) => setErrorSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchServerErrors()}
                placeholder="Cari pesan error server..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-[#5A6863]">
              <span>Ukuran file log: <strong>{logFileSizeKb} KB</strong> (membaca 96 KB terbaru)</span>
              <button
                type="button"
                onClick={fetchServerErrors}
                className="px-3 py-1.5 rounded-lg bg-[#1F4D3A] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Periksa
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {loadingErrors ? (
              <div className="bg-white border border-[#E5E1D6] rounded-xl p-10 text-center text-xs text-[#7B8984]">
                Membaca catatan error server...
              </div>
            ) : serverErrors.length === 0 ? (
              <div className="bg-white border border-[#E5E1D6] rounded-xl p-10 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 text-[#1F4D3A] mx-auto" />
                <p className="text-xs font-semibold text-[#202B28]">Server berjalan bersih tanpa catatan error terbaru.</p>
              </div>
            ) : (
              serverErrors.map((entry, idx) => (
                <div key={idx} className="bg-white border border-[#E5E1D6] rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-[#5A6863]">{entry.timestamp}</span>
                    <span className={`px-2 py-0.5 rounded-full font-semibold uppercase ${
                      entry.level === "error" || entry.level === "critical"
                        ? "bg-[#fdecec] text-[#b42318]"
                        : "bg-[#FDF0E8] text-[#9A3412]"
                    }`}>
                      {entry.level}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-[#202B28] break-words">{entry.message}</p>
                  {entry.trace && (
                    <pre className="p-2.5 rounded-lg bg-[#F7F5EF] border border-[#E5E1D6] font-mono text-[10.5px] text-[#5A6863] overflow-x-auto whitespace-pre-wrap">
                      {entry.trace}
                    </pre>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: DATABASE & MEDIA BACKUP */}
      {activeTab === "backups" && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E5E1D6] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <h2 className="text-sm font-semibold text-[#202B28] flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#1F4D3A]" /> Buat Cadangan Sistem (Backup)
              </h2>
              <p className="text-xs text-[#5A6863] leading-relaxed">
                Simpan salinan penuh seluruh data tugas, proyek, pengguna, KPI, MoM, dan keluhan ke folder privat server. Anda dapat mengunduh file cadangan kapan saja untuk penyimpanan eksternal.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={creatingBackup}
                onClick={() => handleCreateBackup(false)}
                className="px-3.5 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {creatingBackup ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <DatabaseBackup className="w-3.5 h-3.5" />}
                Backup Database (.SQL)
              </button>

              {zipSupported && (
                <button
                  type="button"
                  disabled={creatingBackup}
                  onClick={() => handleCreateBackup(true)}
                  className="px-3.5 py-2 rounded-lg border border-[#1F4D3A] bg-[#E6F0EA] hover:bg-[#D5E6DC] text-[#1F4D3A] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {creatingBackup ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Archive className="w-3.5 h-3.5" />}
                  Backup Penuh + Media (.ZIP)
                </button>
              )}
            </div>
          </div>

          <div className="bg-white border border-[#E5E1D6] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E5E1D6] flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#202B28]">Arsip File Backup Tersimpan ({backups.length})</h3>
              <button
                type="button"
                onClick={fetchBackups}
                className="text-xs text-[#1F4D3A] font-medium hover:underline inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Segarkan
              </button>
            </div>

            {loadingBackups ? (
              <p className="p-8 text-center text-xs text-[#7B8984]">Memuat arsip backup...</p>
            ) : backups.length === 0 ? (
              <p className="p-8 text-center text-xs text-[#7B8984]">
                Belum ada file backup. Klik tombol di atas untuk membuat cadangan pertama Anda.
              </p>
            ) : (
              <div className="divide-y divide-[#EFECE3]">
                {backups.map((b) => (
                  <div key={b.filename} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#202B28] font-mono truncate">{b.filename}</p>
                      <p className="text-[11px] text-[#5A6863] mt-0.5">
                        {b.type === "full_zip" ? "Database + File Media (ZIP)" : "Database MySQL (SQL)"} ·{" "}
                        <strong>{b.size_human}</strong> ·{" "}
                        {new Date(b.created_at).toLocaleString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        type="button"
                        disabled={downloadingName === b.filename}
                        onClick={() => handleDownloadBackup(b.filename)}
                        className="px-3 py-1.5 rounded-lg bg-[#E6F0EA] hover:bg-[#D5E6DC] text-[#1F4D3A] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {downloadingName === b.filename ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        Unduh
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBackup(b.filename)}
                        aria-label={`Hapus backup ${b.filename}`}
                        className="p-1.5 rounded-lg text-[#7B8984] hover:text-[#b42318] hover:bg-[#fdecec]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
