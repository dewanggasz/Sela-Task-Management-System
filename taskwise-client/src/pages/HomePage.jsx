import { useState, useEffect, useCallback } from "react"
import { getHomeDashboard, toggleTaskStatus, toggleProjectFavorite, getLabels } from "../services/api"
import TaskDrawer from "../components/TaskDrawer"
import SelaLoader from "../components/SelaLoader"
import {
  Clock,
  AlertTriangle,
  ClipboardCheck,
  CheckCircle2,
  Star,
  Plus,
  FolderKanban,
  Repeat,
  Diamond,
  ArrowRight,
} from "lucide-react"

const getGreeting = () => {
  const h = new Date().getHours()
  if (h < 11) return "Selamat pagi"
  if (h < 15) return "Selamat siang"
  if (h < 18) return "Selamat sore"
  return "Selamat malam"
}

const formatShortDate = (iso) => {
  if (!iso) return "Tanpa tenggat"
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ""
  const today = new Date()
  if (d.toDateString() === today.toDateString()) return "Hari ini"
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short" })
}

export default function HomePage({
  currentUser,
  users = [],
  projects = [],
  onSelectProject,
  onOpenNewProject,
  onQuickCreateTask,
  onNavigate,
  onRefreshProjects,
}) {
  const [data, setData] = useState(null)
  const [labels, setLabels] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [taskTab, setTaskTab] = useState("upcoming") // upcoming | overdue | completed
  const [selectedTaskId, setSelectedTaskId] = useState(null)
  const [togglingId, setTogglingId] = useState(null)

  const loadHome = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const [hRes, lRes] = await Promise.all([getHomeDashboard(), getLabels()])
      setData(hRes.data)
      setLabels(lRes.data.data || [])
    } catch {
      setError("Gagal memuat ringkasan beranda.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadHome()
  }, [loadHome])

  const handleToggleDone = async (task) => {
    setTogglingId(task.id)
    try {
      await toggleTaskStatus(task.id)
      await loadHome()
      if (onRefreshProjects) onRefreshProjects()
    } catch (err) {
      setError(err.response?.data?.errors?.status?.[0] || err.response?.data?.message || "Tidak dapat mengubah status tugas.")
    } finally {
      setTogglingId(null)
    }
  }

  const handleStarProject = async (e, projectId) => {
    e.stopPropagation()
    try {
      const res = await toggleProjectFavorite(projectId)
      const isFav = Boolean(res.data?.is_favorite)
      setData((prev) => {
        if (!prev) return prev
        const nextProjects = (prev.projects || [])
          .map((p) => (p.id === projectId ? { ...p, is_favorite: isFav } : p))
          .sort((a, b) => Number(b.is_favorite) - Number(a.is_favorite))
        return { ...prev, projects: nextProjects }
      })
      if (onRefreshProjects) onRefreshProjects()
    } catch {
      // ignore
    }
  }

  if (loading && !data) {
    return (
      <div className="h-full flex items-center justify-center bg-[#F7F5EF]">
        <SelaLoader size={72} variant="light" mode="loader" label="Menyiapkan beranda Anda..." />
      </div>
    )
  }

  const firstName = (currentUser?.name || "Rekan").split(" ")[0]
  const todayLabel = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })

  const stats = data?.stats || {}
  const activeTaskList = data?.my_tasks?.[taskTab] || []
  const pendingApprovals = data?.pending_approvals || []
  const homeProjects = data?.projects || []
  const availableTasks = [
    ...(data?.my_tasks?.upcoming || []),
    ...(data?.my_tasks?.overdue || []),
  ]

  return (
    <div className="p-5 sm:p-7 max-w-6xl mx-auto space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#5A6863]">{todayLabel}</p>
          <h1 className="text-2xl sm:text-[26px] font-semibold text-[#202B28] tracking-tight mt-0.5">
            {getGreeting()}, {firstName}
          </h1>
          <p className="text-xs text-[#5A6863] mt-1">
            Fokus pada prioritas hari ini, tinjau pengajuan tim, dan pantau proyek aktif Anda.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenNewProject}
            className="px-3.5 py-2 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#EFECE3] text-xs font-semibold text-[#202B28] inline-flex items-center gap-1.5"
          >
            <FolderKanban className="w-3.5 h-3.5 text-[#1F4D3A]" />
            Proyek Baru
          </button>
          <button
            type="button"
            onClick={onQuickCreateTask}
            className="px-3.5 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-xs font-semibold text-[#F7F5EF] inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Buat Tugas
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-[#fdecec] border border-[#f5c2c2] text-xs text-[#b42318] flex justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} className="font-semibold hover:underline">
            Tutup
          </button>
        </div>
      )}

      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => setTaskTab("upcoming")}
          className="text-left bg-white border border-[#E5E1D6] hover:border-[#7DA6F7] rounded-xl p-4 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5A6863]">Jatuh Tempo 7 Hari</span>
            <Clock className="w-4 h-4 text-[#7DA6F7]" />
          </div>
          <p className="text-2xl font-semibold text-[#202B28] mt-2">{stats.due_soon_count ?? 0}</p>
          <p className="text-[11px] text-[#7B8984] mt-0.5">Tugas aktif mendatang</p>
        </button>

        <button
          type="button"
          onClick={() => setTaskTab("overdue")}
          className="text-left bg-white border border-[#E5E1D6] hover:border-[#D97A4A] rounded-xl p-4 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5A6863]">Terlambat</span>
            <AlertTriangle className="w-4 h-4 text-[#D97A4A]" />
          </div>
          <p className="text-2xl font-semibold text-[#202B28] mt-2">{stats.overdue_count ?? 0}</p>
          <p className="text-[11px] text-[#7B8984] mt-0.5">Perlu segera ditindaklanjuti</p>
        </button>

        <div className="bg-white border border-[#E5E1D6] rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5A6863]">Menunggu Persetujuan</span>
            <ClipboardCheck className="w-4 h-4 text-[#1F4D3A]" />
          </div>
          <p className="text-2xl font-semibold text-[#202B28] mt-2">{stats.pending_approvals_count ?? 0}</p>
          <p className="text-[11px] text-[#7B8984] mt-0.5">Pengajuan review tim</p>
        </div>

        <button
          type="button"
          onClick={() => setTaskTab("completed")}
          className="text-left bg-white border border-[#E5E1D6] hover:border-[#1F4D3A] rounded-xl p-4 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5A6863]">Selesai Minggu Ini</span>
            <CheckCircle2 className="w-4 h-4 text-[#1F4D3A]" />
          </div>
          <p className="text-2xl font-semibold text-[#202B28] mt-2">{stats.completed_this_week_count ?? 0}</p>
          <p className="text-[11px] text-[#7B8984] mt-0.5">Pencapaian 7 hari terakhir</p>
        </button>
      </div>

      {/* Main Two-Column Asana Home Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: My Tasks Widget */}
        <section className="lg:col-span-7 bg-white border border-[#E5E1D6] rounded-xl overflow-hidden">
          <div className="px-5 pt-4 border-b border-[#E5E1D6]">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <img
                  src={currentUser?.profile_photo_url}
                  alt={currentUser?.name || "User"}
                  width={28}
                  height={28}
                  className="w-7 h-7 rounded-full object-cover border border-[#E5E1D6]"
                />
                <h2 className="text-[15px] font-semibold text-[#202B28]">Tugas Prioritas Saya</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate && onNavigate("myTasks")}
                className="text-xs font-semibold text-[#1F4D3A] hover:underline inline-flex items-center gap-1"
              >
                Lihat semua <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="flex items-center gap-5" role="tablist">
              {[
                { id: "upcoming", label: `Mendatang (${(data?.my_tasks?.upcoming || []).length})` },
                { id: "overdue", label: `Terlambat (${(data?.my_tasks?.overdue || []).length})` },
                { id: "completed", label: `Selesai (${(data?.my_tasks?.completed || []).length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={taskTab === t.id}
                  onClick={() => setTaskTab(t.id)}
                  className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors ${
                    taskTab === t.id
                      ? "border-[#1F4D3A] text-[#1F4D3A]"
                      : "border-transparent text-[#5A6863] hover:text-[#202B28]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#EFECE3] max-h-[420px] overflow-y-auto custom-scrollbar">
            {activeTaskList.length === 0 ? (
              <div className="py-12 px-5 text-center">
                <CheckCircle2 className="w-8 h-8 text-[#A7C4B2] mx-auto mb-2" />
                <p className="text-sm font-medium text-[#202B28]">
                  {taskTab === "overdue"
                    ? "Tidak ada tugas terlambat"
                    : taskTab === "completed"
                    ? "Belum ada tugas yang diselesaikan"
                    : "Daftar tugas mendatang masih kosong"}
                </p>
                <p className="text-xs text-[#7B8984] mt-1">
                  Klik tombol Buat Tugas untuk menambahkan pekerjaan baru.
                </p>
              </div>
            ) : (
              activeTaskList.map((task) => {
                const done = task.status === "completed"
                return (
                  <div
                    key={task.id}
                    className="px-5 py-2.5 flex items-center justify-between gap-3 hover:bg-[#FAF9F5] transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        disabled={togglingId === task.id}
                        onClick={() => handleToggleDone(task)}
                        aria-label={done ? `Buka kembali ${task.title}` : `Tandai ${task.title} selesai`}
                        className="flex-shrink-0"
                      >
                        <CheckCircle2
                          className={`w-4 h-4 transition-colors ${
                            done ? "text-[#1F4D3A] fill-[#A7C4B2]" : "text-[#A7C4B2] hover:text-[#1F4D3A]"
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className="min-w-0 flex-1 text-left flex items-center gap-2"
                      >
                        {task.is_milestone && (
                          <Diamond className="w-3.5 h-3.5 text-[#1F4D3A] fill-[#A7C4B2] flex-shrink-0" title="Milestone" />
                        )}
                        <span
                          className={`text-[13px] font-medium truncate ${
                            done ? "line-through text-[#7B8984]" : "text-[#202B28] hover:text-[#1F4D3A]"
                          }`}
                        >
                          {task.title}
                        </span>
                        {task.recurrence_type && task.recurrence_type !== "none" && (
                          <Repeat className="w-3 h-3 text-[#5A6863] flex-shrink-0" title="Tugas berulang" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      {task.project && (
                        <span
                          className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F7F5EF] text-[#5A6863] max-w-[110px] truncate"
                        >
                          <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: task.project.color || "#1F4D3A" }} />
                          <span className="truncate">{task.project.name}</span>
                        </span>
                      )}
                      <span
                        className={`text-xs ${
                          taskTab === "overdue" ? "text-[#9A3412] font-semibold" : "text-[#5A6863]"
                        }`}
                      >
                        {formatShortDate(task.due_date)}
                      </span>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </section>

        {/* Right Column: Pending Approvals + Favorite Projects */}
        <div className="lg:col-span-5 space-y-5">
          {/* Pending Approvals Widget */}
          <section className="bg-white border border-[#E5E1D6] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E1D6] flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#202B28] flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#1F4D3A]" />
                Menunggu Persetujuan Saya
              </h2>
              {pendingApprovals.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F7B896] text-[#202B28]">
                  {pendingApprovals.length}
                </span>
              )}
            </div>

            <div className="divide-y divide-[#EFECE3] max-h-[220px] overflow-y-auto custom-scrollbar">
              {pendingApprovals.length === 0 ? (
                <p className="px-5 py-6 text-xs text-[#7B8984] text-center">
                  Tidak ada pengajuan review yang menunggu persetujuan Anda saat ini.
                </p>
              ) : (
                pendingApprovals.map((task) => (
                  <div key={task.id} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF9F5]">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#202B28] truncate">{task.title}</p>
                      <p className="text-[11px] text-[#5A6863] truncate mt-0.5">
                        Diajukan oleh {task.submitter?.name || task.assignee?.name || "Anggota"}
                        {task.project ? ` · ${task.project.name}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedTaskId(task.id)}
                      className="px-2.5 py-1 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold flex-shrink-0"
                    >
                      Tinjau
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Favorite Projects Widget */}
          <section className="bg-white border border-[#E5E1D6] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E1D6] flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#202B28] flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-[#1F4D3A]" />
                Proyek Favorit & Aktif
              </h2>
              <button
                type="button"
                onClick={onOpenNewProject}
                className="text-xs font-semibold text-[#1F4D3A] hover:underline inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Buat
              </button>
            </div>

            <div className="p-3 space-y-1.5 max-h-[260px] overflow-y-auto custom-scrollbar">
              {homeProjects.length === 0 ? (
                <div className="py-6 text-center px-3">
                  <p className="text-xs text-[#7B8984]">Belum ada proyek aktif.</p>
                  <button
                    type="button"
                    onClick={onOpenNewProject}
                    className="mt-2.5 px-3 py-1.5 rounded-lg bg-[#F7F5EF] hover:bg-[#EFECE3] border border-[#E5E1D6] text-xs font-semibold text-[#1F4D3A]"
                  >
                    Buat Proyek atau Pakai Template
                  </button>
                </div>
              ) : (
                homeProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-[#F7F5EF] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProject && onSelectProject(proj.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <span
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-white flex-shrink-0"
                        style={{ backgroundColor: proj.color || "#1F4D3A" }}
                      >
                        <FolderKanban className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[#202B28] truncate">{proj.name}</p>
                        <p className="text-[11px] text-[#7B8984]">
                          {(() => {
                            const activeCnt = proj.active_tasks_count ?? 0
                            const totalCnt = proj.tasks_count ?? 0
                            const doneCnt = proj.completed_tasks_count ?? 0
                            if (totalCnt === 0) return "Belum ada tugas"
                            if (activeCnt === 0) return `Semua selesai (${doneCnt}/${totalCnt})`
                            return doneCnt > 0
                              ? `${activeCnt} tugas aktif · ${doneCnt} selesai`
                              : `${activeCnt} tugas aktif`
                          })()}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleStarProject(e, proj.id)}
                      aria-label={proj.is_favorite ? `Hapus ${proj.name} dari favorit` : `Tandai ${proj.name} sebagai favorit`}
                      className="p-1.5 rounded-md hover:bg-[#EFECE3] flex-shrink-0"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          proj.is_favorite ? "text-[#D97A4A] fill-[#F7B896]" : "text-[#A7C4B2]"
                        }`}
                      />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Slide-over Task Drawer directly usable from Home */}
      <TaskDrawer
        taskId={selectedTaskId}
        onClose={() => setSelectedTaskId(null)}
        currentUser={currentUser}
        users={users}
        projects={projects}
        labels={labels}
        availableTasks={availableTasks}
        onSelectTask={(t) => setSelectedTaskId(t.id)}
        onMutated={() => {
          loadHome()
          if (onRefreshProjects) onRefreshProjects()
        }}
      />
    </div>
  )
}
