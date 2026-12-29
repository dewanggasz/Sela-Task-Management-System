import React, { useState, useEffect, useMemo, useCallback } from "react"
import { getAnnouncements, createAnnouncement, updateAnnouncement, deleteAnnouncement } from "../services/api"
import { ChevronLeft, ChevronRight, Plus, Loader2, Trash2, User, CalendarDays } from "lucide-react"
import Modal from "../components/Modal"

const DAY_NAMES = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"]
const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]
const EVENT_COLORS = ["#1F4D3A", "#7DA6F7", "#D97A4A", "#5A8F73", "#6B5CA5", "#202B28"]

export default function AnnouncementPage({ currentUser }) {
  const [currentDate, setCurrentDate] = useState(new Date())
  const [announcements, setAnnouncements] = useState([])
  const [isLoading, setIsLoading] = useState(false)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [formData, setFormData] = useState({
    title: "",
    content: "",
    start_date: "",
    end_date: "",
    color: EVENT_COLORS[0],
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState("")

  const fetchEvents = useCallback(async () => {
    setIsLoading(true)
    try {
      const response = await getAnnouncements(currentDate.getFullYear(), currentDate.getMonth() + 1)
      setAnnouncements(response.data || [])
    } catch {
      setError("Gagal memuat data pengumuman.")
    } finally {
      setIsLoading(false)
    }
  }, [currentDate])

  useEffect(() => {
    if (currentUser) fetchEvents()
  }, [fetchEvents, currentUser])

  const todayKey = (() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
  })()

  const dayCells = useMemo(() => {
    const year = currentDate.getFullYear()
    const month = currentDate.getMonth()
    const firstWeekday = new Date(year, month, 1).getDay()
    const totalDays = new Date(year, month + 1, 0).getDate()

    const list = []
    for (let i = 0; i < firstWeekday; i++) {
      list.push({ dateKey: null, day: null, events: [] })
    }
    for (let day = 1; day <= totalDays; day++) {
      const dateObj = new Date(year, month, day)
      const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
      const eventsOnDay = announcements
        .filter((ev) => {
          const s = new Date(ev.start_date.split("T")[0] + "T00:00:00")
          const e = new Date(ev.end_date.split("T")[0] + "T00:00:00")
          return dateObj >= s && dateObj <= e
        })
        .sort((a, b) => new Date(a.start_date) - new Date(b.start_date))
      list.push({ dateKey, day, events: eventsOnDay })
    }
    return list
  }, [currentDate, announcements])

  const openCreate = (dateKey = todayKey) => {
    setSelectedEvent(null)
    setFormData({ title: "", content: "", start_date: dateKey, end_date: dateKey, color: EVENT_COLORS[0] })
    setError("")
    setIsModalOpen(true)
  }

  const openEdit = (event) => {
    setSelectedEvent(event)
    setFormData({
      title: event.title,
      content: event.content || "",
      start_date: event.start_date.split("T")[0],
      end_date: event.end_date.split("T")[0],
      color: event.color || EVENT_COLORS[0],
    })
    setError("")
    setIsModalOpen(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (new Date(formData.end_date) < new Date(formData.start_date)) {
      setError("Tanggal selesai tidak boleh sebelum tanggal mulai.")
      return
    }
    setIsSubmitting(true)
    setError("")
    try {
      if (selectedEvent) {
        await updateAnnouncement(selectedEvent.id, formData)
      } else {
        await createAnnouncement(formData)
      }
      setIsModalOpen(false)
      fetchEvents()
    } catch {
      setError("Gagal menyimpan pengumuman.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!selectedEvent || !window.confirm("Hapus pengumuman ini?")) return
    setIsSubmitting(true)
    try {
      await deleteAnnouncement(selectedEvent.id)
      setIsModalOpen(false)
      fetchEvents()
    } finally {
      setIsSubmitting(false)
    }
  }

  const canModify =
    selectedEvent && (selectedEvent.user_id === currentUser?.id || currentUser?.role === "admin")
  const isCreating = !selectedEvent
  const inputCls =
    "w-full px-3 py-2 border border-[#cfcbca] rounded-lg text-[13px] text-[#1e1f21] focus:outline-none focus:border-[#1e1f21] disabled:bg-[#f5f3f3]"

  return (
    <div className="flex flex-col h-full bg-white border border-[#edeae9] rounded-lg overflow-hidden">
      {/* Asana Flat Calendar Header */}
      <div className="px-5 py-3.5 border-b border-[#edeae9] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CalendarDays className="w-5 h-5 text-[#1e1f21]" />
          <div>
            <h1 className="text-lg font-semibold text-[#1e1f21] leading-tight">Pengumuman & Jadwal Tim</h1>
            <p className="text-xs text-[#6d6e6f]">Klik tanggal mana pun untuk menambahkan pengumuman baru.</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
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
              className="px-2.5 py-1.5 rounded-md border border-[#e5e2e1] bg-white hover:bg-[#f5f3f3] text-xs font-medium text-[#1e1f21]"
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
            <span className="ml-2 text-sm font-semibold text-[#1e1f21] w-32">
              {MONTH_NAMES[currentDate.getMonth()]} {currentDate.getFullYear()}
            </span>
          </div>

          <button
            type="button"
            onClick={() => openCreate(todayKey)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Buat Pengumuman
          </button>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="flex-1 overflow-auto custom-scrollbar">
        <div className="min-w-[680px] h-full flex flex-col">
          <div className="grid grid-cols-7 border-b border-[#edeae9] bg-[#faf9f8]">
            {DAY_NAMES.map((day) => (
              <div key={day} className="py-2 text-center text-[11px] font-semibold text-[#6d6e6f] uppercase">
                {day}
              </div>
            ))}
          </div>

          {isLoading ? (
            <div className="flex-1 flex items-center justify-center py-20 text-xs text-[#6d6e6f]">
              <Loader2 className="w-4 h-4 animate-spin mr-2" /> Memuat kalender...
            </div>
          ) : (
            <div className="grid grid-cols-7 flex-1">
              {dayCells.map((cell, idx) => (
                <div
                  key={cell.dateKey || `empty-${idx}`}
                  onClick={() => cell.dateKey && openCreate(cell.dateKey)}
                  className={`min-h-[112px] border-b border-r border-[#edeae9] p-1.5 flex flex-col ${
                    cell.day ? "bg-white hover:bg-[#faf9f8] cursor-pointer" : "bg-[#faf9f8]"
                  }`}
                >
                  {cell.day && (
                    <>
                      <span
                        className={`text-xs font-medium mb-1 ${
                          cell.dateKey === todayKey
                            ? "bg-[#F7B896] text-[#202B28] w-5 h-5 rounded-full flex items-center justify-center font-bold"
                            : "text-[#5A6863]"
                        }`}
                      >
                        {cell.day}
                      </span>
                      <div className="space-y-1 flex-1 overflow-y-auto custom-scrollbar">
                        {cell.events.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              openEdit(ev)
                            }}
                            style={{ backgroundColor: ev.color || "#1e1f21" }}
                            className="w-full text-left px-2 py-0.5 rounded text-white text-[11px] font-medium truncate hover:brightness-95"
                            title={ev.title}
                          >
                            {ev.title}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Redesigned Asana Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={selectedEvent ? "Detail Pengumuman" : "Buat Pengumuman Baru"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {selectedEvent && (
            <div className="flex items-center gap-2 px-3 py-2 bg-[#f9f8f8] rounded-lg border border-[#edeae9] text-xs text-[#6d6e6f]">
              <User className="w-3.5 h-3.5" />
              <span>Dibuat oleh <strong className="text-[#1e1f21]">{selectedEvent.user?.name || "Pengguna"}</strong></span>
            </div>
          )}

          {error && <p className="text-xs text-[#b42318] bg-[#fdecec] p-2.5 rounded-lg">{error}</p>}

          <div>
            <label htmlFor="ann-title" className="block text-xs font-medium text-[#1e1f21] mb-1">
              Judul Pengumuman
            </label>
            <input
              id="ann-title"
              type="text"
              value={formData.title}
              onChange={(e) => setFormData((p) => ({ ...p, title: e.target.value }))}
              required
              disabled={!isCreating && !canModify}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="ann-content" className="block text-xs font-medium text-[#1e1f21] mb-1">
              Deskripsi (Opsional)
            </label>
            <textarea
              id="ann-content"
              rows={3}
              value={formData.content}
              onChange={(e) => setFormData((p) => ({ ...p, content: e.target.value }))}
              disabled={!isCreating && !canModify}
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ann-start" className="block text-xs font-medium text-[#1e1f21] mb-1">
                Tanggal Mulai
              </label>
              <input
                id="ann-start"
                type="date"
                value={formData.start_date}
                onChange={(e) => setFormData((p) => ({ ...p, start_date: e.target.value }))}
                required
                disabled={!isCreating && !canModify}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="ann-end" className="block text-xs font-medium text-[#1e1f21] mb-1">
                Tanggal Selesai
              </label>
              <input
                id="ann-end"
                type="date"
                value={formData.end_date}
                onChange={(e) => setFormData((p) => ({ ...p, end_date: e.target.value }))}
                required
                disabled={!isCreating && !canModify}
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#1e1f21] mb-1.5">Warna Label</span>
            <div className="flex items-center gap-2">
              {EVENT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={!isCreating && !canModify}
                  onClick={() => setFormData((p) => ({ ...p, color: c }))}
                  aria-label={`Warna ${c}`}
                  className={`w-6 h-6 rounded-full ${formData.color === c ? "ring-2 ring-offset-2 ring-[#1e1f21]" : ""}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-between items-center pt-3 border-t border-[#edeae9]">
            <div>
              {selectedEvent && canModify && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#fdecec] hover:bg-[#fbd5d5] text-[#b42318] text-xs font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#cfcbca] bg-white hover:bg-[#f5f3f3] text-[#1e1f21] text-xs font-medium"
              >
                Tutup
              </button>
              {(isCreating || canModify) && (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold disabled:opacity-50"
                >
                  {isSubmitting ? "Menyimpan..." : "Simpan"}
                </button>
              )}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  )
}
