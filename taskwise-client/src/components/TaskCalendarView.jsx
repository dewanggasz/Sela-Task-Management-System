import { useState, useEffect, useMemo } from "react"
import { getCalendarTasks } from "../services/api"
import { ChevronLeft, ChevronRight, Loader2, AlertCircle, CheckCircle2 } from "lucide-react"

const DAY_NAMES = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"]
const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]

export default function TaskCalendarView({ filters, onViewTask }) {
  const [currentDate, setCurrentDate] = useState(new Date())
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    const fetchCalendar = async () => {
      setLoading(true)
      setError("")
      try {
        const res = await getCalendarTasks(currentDate.getFullYear(), currentDate.getMonth() + 1, filters)
        if (active) setTasks(res.data.data || [])
      } catch {
        if (active) setError("Gagal memuat kalender tugas.")
      } finally {
        if (active) setLoading(false)
      }
    }
    fetchCalendar()
    return () => {
      active = false
    }
  }, [currentDate, filters])

  const cells = useMemo(() => {
    const year = currentDate.getFullYear()
    const month = currentDate.getMonth()
    const firstWeekday = new Date(year, month, 1).getDay()
    const totalDays = new Date(year, month + 1, 0).getDate()

    const list = []
    for (let i = 0; i < firstWeekday; i++) {
      list.push({ day: null, dateKey: null, items: [] })
    }

    for (let day = 1; day <= totalDays; day++) {
      const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
      const dayTasks = tasks.filter((t) => {
        if (!t.due_date) return false
        const d = new Date(t.due_date)
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` === dateKey
      })
      list.push({ day, dateKey, items: dayTasks })
    }
    return list
  }, [currentDate, tasks])

  const todayKey = (() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
  })()

  return (
    <div className="bg-white border border-[#edeae9] rounded-lg overflow-hidden flex flex-col">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#edeae9] bg-white">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))}
            aria-label="Bulan sebelumnya"
            className="p-1.5 rounded-md border border-[#e5e2e1] bg-white hover:bg-[#f5f3f3] text-[#6d6e6f]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCurrentDate(new Date())}
            className="px-3 py-1 text-xs font-medium text-[#1e1f21] bg-white border border-[#e5e2e1] rounded-md hover:bg-[#f5f3f3]"
          >
            Hari Ini
          </button>
          <button
            type="button"
            onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1))}
            aria-label="Bulan berikutnya"
            className="p-1.5 rounded-md border border-[#e5e2e1] bg-white hover:bg-[#f5f3f3] text-[#6d6e6f]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="ml-2 text-sm font-semibold text-[#1e1f21]">
            {MONTH_NAMES[currentDate.getMonth()]} {currentDate.getFullYear()}
          </span>
        </div>
      </div>

      {error && (
        <div className="p-3 text-xs text-[#b42318] bg-[#fdecec] flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      <div className="overflow-x-auto">
        <div className="min-w-[700px]">
          <div className="grid grid-cols-7 border-b border-[#edeae9] bg-[#faf9f8]">
            {DAY_NAMES.map((d) => (
              <div key={d} className="py-2 text-center text-[11px] font-semibold text-[#6d6e6f] uppercase">
                {d}
              </div>
            ))}
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20 text-[#6d6e6f] text-xs">
              <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#1e1f21]" />
              Memuat kalender...
            </div>
          ) : (
            <div className="grid grid-cols-7">
              {cells.map((cell, idx) => (
                <div
                  key={cell.dateKey || `empty-${idx}`}
                  className={`min-h-[116px] border-b border-r border-[#edeae9] p-1.5 ${
                    cell.day ? "bg-white" : "bg-[#faf9f8]"
                  }`}
                >
                  {cell.day && (
                    <>
                      <div className="flex justify-between items-center mb-1.5">
                        <span
                          className={`text-xs font-medium ${
                            cell.dateKey === todayKey
                              ? "bg-[#F7B896] text-[#202B28] w-5 h-5 rounded-full flex items-center justify-center font-bold"
                              : "text-[#5A6863]"
                          }`}
                        >
                          {cell.day}
                        </span>
                      </div>
                      <div className="space-y-1 max-h-24 overflow-y-auto custom-scrollbar">
                        {cell.items.map((task) => {
                          const isDone = task.status === "completed"
                          return (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => onViewTask(task)}
                              className={`w-full text-left px-1.5 py-1 rounded text-[11px] font-medium flex items-center gap-1.5 truncate border transition-colors ${
                                isDone
                                  ? "bg-[#E6F0EA] border-[#A7C4B2] text-[#202B28] line-through"
                                  : "bg-white hover:bg-[#F7F5EF] border-[#E5E1D6] text-[#202B28]"
                              }`}
                              title={task.title}
                            >
                              <CheckCircle2
                                className={`w-3 h-3 flex-shrink-0 ${isDone ? "text-[#1F4D3A]" : "text-[#A7C4B2]"}`}
                              />
                              <span className="truncate">{task.title}</span>
                            </button>
                          )
                        })}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
