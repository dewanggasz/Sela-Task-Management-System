import { useState, useEffect, useCallback, useMemo } from "react"
import { getTasks, updateTask, getLabels } from "../../services/api"
import TaskDrawer from "../TaskDrawer"
import { AlertTriangle, Calendar, Users, Clock, RefreshCw, CheckCircle2 } from "lucide-react"

const isUrgent = (task) => {
  if (!task.due_date) return false
  const due = new Date(task.due_date)
  const diffHours = (due.getTime() - Date.now()) / 3600000
  return diffHours <= 48 // overdue or due within 48 hours
}

export default function EisenhowerTool({ currentUser, users = [], projects = [], onRefreshProjects }) {
  const [tasks, setTasks] = useState([])
  const [labels, setLabels] = useState([])
  const [scope, setScope] = useState(() => localStorage.getItem("sela_eisenhower_scope_v1") || "my")
  const [loading, setLoading] = useState(true)
  const [selectedTaskId, setSelectedTaskId] = useState(null)

  useEffect(() => {
    localStorage.setItem("sela_eisenhower_scope_v1", scope)
  }, [scope])

  const loadTasks = useCallback(async () => {
    setLoading(true)
    try {
      const [tRes, lRes] = await Promise.all([
        getTasks({ my_tasks: scope === "my" ? 1 : undefined, per_page: 100 }),
        getLabels(),
      ])
      const active = (tRes.data.data || []).filter((t) => !["completed", "cancelled"].includes(t.status))
      setTasks(active)
      setLabels(lRes.data.data || [])
    } finally {
      setLoading(false)
    }
  }, [scope])

  useEffect(() => {
    loadTasks()
  }, [loadTasks])

  const quadrants = useMemo(() => {
    const q1 = [] // Penting & Mendesak (High + Urgent)
    const q2 = [] // Penting, Tidak Mendesak (High/Medium + Not Urgent)
    const q3 = [] // Mendesak, Prioritas Rendah (Low/Medium + Urgent)
    const q4 = [] // Evaluasi / Tunda (Low + Not Urgent)

    tasks.forEach((t) => {
      const urgent = isUrgent(t)
      const important = t.priority === "high"
      if (important && urgent) q1.push(t)
      else if (important && !urgent) q2.push(t)
      else if (!important && urgent) q3.push(t)
      else if (t.priority === "medium") q2.push(t)
      else q4.push(t)
    })

    return [
      {
        id: "q1",
        title: "1. Lakukan Segera",
        subtitle: "Prioritas Tinggi & Tenggat <= 48 jam",
        icon: AlertTriangle,
        badgeCls: "bg-[#F7B896] text-[#202B28]",
        borderCls: "border-[#E79E76]",
        items: q1,
      },
      {
        id: "q2",
        title: "2. Jadwalkan & Fokus",
        subtitle: "Penting / Sedang dengan ruang waktu cukup",
        icon: Calendar,
        badgeCls: "bg-[#A7C4B2] text-[#202B28]",
        borderCls: "border-[#A7C4B2]",
        items: q2,
      },
      {
        id: "q3",
        title: "3. Delegasikan / Cepat Selesaikan",
        subtitle: "Mendesak tetapi prioritas sedang/rendah",
        icon: Users,
        badgeCls: "bg-[#EEF4FE] text-[#1F468E]",
        borderCls: "border-[#C6DAFC]",
        items: q3,
      },
      {
        id: "q4",
        title: "4. Evaluasi / Tunda",
        subtitle: "Prioritas Rendah tanpa tenggat dekat",
        icon: Clock,
        badgeCls: "bg-[#F7F5EF] text-[#5A6863]",
        borderCls: "border-[#E5E1D6]",
        items: q4,
      },
    ]
  }, [tasks])

  const handleQuickPriority = async (task, priority) => {
    try {
      await updateTask(task.id, { priority, expected_updated_at: task.updated_at })
      await loadTasks()
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E5E1D6] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#202B28]">Matriks Prioritas Eisenhower</h2>
          <p className="text-xs text-[#5A6863]">
            Memetakan tugas aktif Sela secara otomatis berdasarkan tingkat kepentingan (prioritas) dan urgensi (tenggat).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex bg-[#F7F5EF] p-0.5 rounded-lg border border-[#E5E1D6]">
            <button
              type="button"
              onClick={() => setScope("my")}
              className={`px-3 py-1 rounded-md text-xs font-semibold ${
                scope === "my" ? "bg-[#1F4D3A] text-[#F7F5EF]" : "text-[#5A6863]"
              }`}
            >
              Tugas Saya
            </button>
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`px-3 py-1 rounded-md text-xs font-semibold ${
                scope === "all" ? "bg-[#1F4D3A] text-[#F7F5EF]" : "text-[#5A6863]"
              }`}
            >
              Semua Tugas
            </button>
          </div>
          <button
            type="button"
            onClick={loadTasks}
            aria-label="Muat ulang matriks"
            className="p-2 rounded-lg border border-[#E5E1D6] hover:bg-[#F7F5EF] text-[#5A6863]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {quadrants.map((q) => {
          const Icon = q.icon
          return (
            <section
              key={q.id}
              className={`bg-white border rounded-xl overflow-hidden flex flex-col min-h-[260px] ${q.borderCls}`}
            >
              <div className="px-4 py-3 bg-[#FAF9F5] border-b border-[#EFECE3] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-[13px] font-semibold text-[#202B28] flex items-center gap-1.5">
                    <Icon className="w-4 h-4 text-[#1F4D3A]" />
                    {q.title}
                  </h3>
                  <p className="text-[11px] text-[#5A6863] mt-0.5">{q.subtitle}</p>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold flex-shrink-0 ${q.badgeCls}`}>
                  {q.items.length}
                </span>
              </div>

              <div className="divide-y divide-[#EFECE3] flex-1 max-h-[300px] overflow-y-auto custom-scrollbar">
                {q.items.length === 0 ? (
                  <div className="py-10 px-4 text-center text-xs text-[#7B8984]">
                    <CheckCircle2 className="w-6 h-6 text-[#A7C4B2] mx-auto mb-1.5" />
                    Tidak ada tugas di kuadran ini.
                  </div>
                ) : (
                  q.items.map((t) => (
                    <div key={t.id} className="px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-[#FAF9F5]">
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(t.id)}
                        className="text-left min-w-0 flex-1"
                      >
                        <p className="text-xs font-semibold text-[#202B28] hover:text-[#1F4D3A] truncate">{t.title}</p>
                        <p className="text-[11px] text-[#7B8984] truncate mt-0.5">
                          {t.assignee?.name || "Belum ada PIC"}
                          {t.due_date
                            ? ` · Tenggat ${new Date(t.due_date).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}`
                            : ""}
                        </p>
                      </button>

                      <select
                        aria-label={`Ubah prioritas ${t.title}`}
                        value={t.priority}
                        onChange={(e) => handleQuickPriority(t, e.target.value)}
                        className="px-2 py-1 rounded border border-[#E5E1D6] bg-white text-[11px] text-[#202B28] flex-shrink-0"
                      >
                        <option value="high">Tinggi</option>
                        <option value="medium">Sedang</option>
                        <option value="low">Rendah</option>
                      </select>
                    </div>
                  ))
                )}
              </div>
            </section>
          )
        })}
      </div>

      <TaskDrawer
        taskId={selectedTaskId}
        onClose={() => setSelectedTaskId(null)}
        currentUser={currentUser}
        users={users}
        projects={projects}
        labels={labels}
        availableTasks={tasks}
        onSelectTask={(t) => setSelectedTaskId(t.id)}
        onMutated={() => {
          loadTasks()
          if (onRefreshProjects) onRefreshProjects()
        }}
      />
    </div>
  )
}
