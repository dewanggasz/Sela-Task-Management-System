import React, { useState, useEffect, useMemo, useCallback } from "react"
import { getAnnouncements, createAnnouncement, updateAnnouncement, deleteAnnouncement } from "../services/api"
import { hasPermission } from "../utils/userPreferences"
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Loader2,
  Trash2,
  User,
  Users,
  CalendarDays,
  Bell,
  Search,
  Globe,
  Lock,
} from "lucide-react"
import Modal from "../components/Modal"

const DAY_NAMES = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"]
const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]
const EVENT_COLORS = ["#1F4D3A", "#7DA6F7", "#D97A4A", "#5A8F73", "#6B5CA5", "#202B28"]

export default function AnnouncementPage({ currentUser, users = [] }) {
  const [currentDate, setCurrentDate] = useState(new Date())
  const [announcements, setAnnouncements] = useState([])
  const [isLoading, setIsLoading] = useState(false)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [recipientSearch, setRecipientSearch] = useState("")
  const [formData, setFormData] = useState({
    title: "",
    content: "",
    start_date: "",
    end_date: "",
    color: EVENT_COLORS[0],
    audience_type: "all",
    recipient_ids: [],
    notify_inbox: true,
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState("")

  const canCreate = hasPermission(currentUser, "announcements.create")
  const canDeleteAny = hasPermission(currentUser, "announcements.delete")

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

  const filteredUsers = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) =>
        (u.name || "").toLowerCase().includes(q) ||
        (u.division || "").toLowerCase().includes(q) ||
        (u.jabatan || "").toLowerCase().includes(q)
    )
  }, [users, recipientSearch])

  const openCreate = (dateKey = todayKey) => {
    if (!canCreate) return
    setSelectedEvent(null)
    setRecipientSearch("")
    setFormData({
      title: "",
      content: "",
      start_date: dateKey,
      end_date: dateKey,
      color: EVENT_COLORS[0],
      audience_type: "all",
      recipient_ids: [],
      notify_inbox: true,
    })
    setError("")
    setIsModalOpen(true)
  }

  const openEdit = (event) => {
    setSelectedEvent(event)
    setRecipientSearch("")
    setFormData({
      title: event.title,
      content: event.content || "",
      start_date: event.start_date.split("T")[0],
      end_date: event.end_date.split("T")[0],
      color: event.color || EVENT_COLORS[0],
      audience_type: event.audience_type || "all",
      recipient_ids: (event.recipients || []).map((r) => r.id),
      notify_inbox: false,
    })
    setError("")
    setIsModalOpen(true)
  }

  const toggleRecipient = (uid) => {
    setFormData((prev) => {
      const exists = prev.recipient_ids.includes(uid)
      return {
        ...prev,
        recipient_ids: exists
          ? prev.recipient_ids.filter((id) => id !== uid)
          : [...prev.recipient_ids, uid],
      }
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (new Date(formData.end_date) < new Date(formData.start_date)) {
      setError("Tanggal selesai tidak boleh sebelum tanggal mulai.")
      return
    }
    if (formData.audience_type === "selected" && formData.recipient_ids.length === 0) {
      setError("Pilih minimal 1 pengguna penerima untuk pengumuman khusus.")
      return
    }
    setIsSubmitting(true)
    setError("")
    try {
      const payload = {
        ...formData,
        recipient_ids: formData.audience_type === "selected" ? formData.recipient_ids : [],
      }
      if (selectedEvent) {
        await updateAnnouncement(selectedEvent.id, payload)
      } else {
        await createAnnouncement(payload)
      }
      setIsModalOpen(false)
      fetchEvents()
    } catch (err) {
      setError(err.response?.data?.message || "Gagal menyimpan pengumuman.")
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
    } catch (err) {
      setError(err.response?.data?.message || "Gagal menghapus pengumuman.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const isOwnerOrAdmin =
    selectedEvent && (selectedEvent.user_id === currentUser?.id || currentUser?.role === "admin" || currentUser?.role === "semi_admin")
  const canModify = Boolean(isOwnerOrAdmin && (currentUser?.role === "admin" || canCreate))
  const canDeleteSelected = Boolean(isOwnerOrAdmin && (currentUser?.role === "admin" || canDeleteAny))
  const isCreating = !selectedEvent
  const inputCls =
    "w-full px-3 py-2 border border-[#CFC9BA] rounded-lg text-[13px] text-[#202B28] focus:outline-none focus:border-[#1F4D3A] disabled:bg-[#F7F5EF]"

  return (
    <div className="flex flex-col h-full bg-white border border-[#E5E1D6] rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-[#E5E1D6] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CalendarDays className="w-5 h-5 text-[#1F4D3A]" />
          <div>
            <h1 className="text-lg font-semibold text-[#202B28] leading-tight">Pengumuman & Jadwal Tim</h1>
            <p className="text-xs text-[#5A6863]">
              Bagikan informasi ke seluruh tim atau penerima tertentu, otomatis masuk ke Kotak Masuk penerima.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))}
              aria-label="Bulan sebelumnya"
              className="p-1.5 rounded-md border border-[#E5E1D6] bg-white hover:bg-[#F7F5EF] text-[#5A6863]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentDate(new Date())}
              className="px-2.5 py-1.5 rounded-md border border-[#E5E1D6] bg-white hover:bg-[#F7F5EF] text-xs font-medium text-[#202B28]"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1))}
              aria-label="Bulan berikutnya"
              className="p-1.5 rounded-md border border-[#E5E1D6] bg-white hover:bg-[#F7F5EF] text-[#5A6863]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="ml-2 text-sm font-semibold text-[#202B28] w-32">
              {MONTH_NAMES[currentDate.getMonth()]} {currentDate.getFullYear()}
            </span>
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={() => openCreate(todayKey)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Buat Pengumuman
            </button>
          )}
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="flex-1 overflow-auto custom-scrollbar">
        <div className="min-w-[680px] h-full flex flex-col">
          <div className="grid grid-cols-7 border-b border-[#E5E1D6] bg-[#FAF9F5]">
            {DAY_NAMES.map((day) => (
              <div key={day} className="py-2 text-center text-[11px] font-semibold text-[#5A6863] uppercase">
                {day}
              </div>
            ))}
          </div>

          {isLoading ? (
            <div className="flex-1 flex items-center justify-center py-20 text-xs text-[#5A6863]">
              <Loader2 className="w-4 h-4 animate-spin mr-2" /> Memuat kalender...
            </div>
          ) : (
            <div className="grid grid-cols-7 flex-1">
              {dayCells.map((cell, idx) => (
                <div
                  key={cell.dateKey || `empty-${idx}`}
                  onClick={() => cell.dateKey && canCreate && openCreate(cell.dateKey)}
                  className={`min-h-[112px] border-b border-r border-[#EFECE3] p-1.5 flex flex-col ${
                    cell.day
                      ? `bg-white ${canCreate ? "hover:bg-[#FAF9F5] cursor-pointer" : ""}`
                      : "bg-[#FAF9F5]"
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
                            style={{ backgroundColor: ev.color || "#1F4D3A" }}
                            className="w-full text-left px-2 py-0.5 rounded text-white text-[11px] font-medium truncate hover:brightness-95 flex items-center gap-1"
                            title={`${ev.title}${ev.audience_type === "selected" ? ` (Khusus ${ev.recipients?.length || 0} orang)` : " (Semua Pengguna)"}`}
                          >
                            {ev.audience_type === "selected" && <Lock className="w-2.5 h-2.5 flex-shrink-0 opacity-85" />}
                            <span className="truncate">{ev.title}</span>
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

      {/* Create / Detail Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={selectedEvent ? "Detail Pengumuman" : "Buat Pengumuman Baru"}
      >
        <form onSubmit={handleSubmit} className="space-y-4 max-h-[78vh] overflow-y-auto pr-1 custom-scrollbar">
          {selectedEvent && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#FAF9F5] rounded-lg border border-[#E5E1D6] text-xs text-[#5A6863]">
              <span className="inline-flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" />
                Dibuat oleh <strong className="text-[#202B28]">{selectedEvent.user?.name || "Pengguna"}</strong>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F0EA] text-[#1F4D3A] text-[10.5px] font-semibold">
                {selectedEvent.audience_type === "selected" ? (
                  <>
                    <Lock className="w-3 h-3" /> Khusus ({selectedEvent.recipients?.length || 0} orang)
                  </>
                ) : (
                  <>
                    <Globe className="w-3 h-3" /> Semua Pengguna
                  </>
                )}
              </span>
            </div>
          )}

          {error && <p className="text-xs text-[#b42318] bg-[#fdecec] p-2.5 rounded-lg">{error}</p>}

          <div>
            <label htmlFor="ann-title" className="block text-xs font-medium text-[#202B28] mb-1">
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
            <label htmlFor="ann-content" className="block text-xs font-medium text-[#202B28] mb-1">
              Isi / Keterangan (Opsional)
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
              <label htmlFor="ann-start" className="block text-xs font-medium text-[#202B28] mb-1">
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
              <label htmlFor="ann-end" className="block text-xs font-medium text-[#202B28] mb-1">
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

          {/* Bagikan Kepada (Semua User vs Penerima Tertentu) */}
          <div className="p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E1D6] space-y-2.5">
            <span className="block text-xs font-semibold text-[#202B28] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#1F4D3A]" /> Bagikan Pengumuman Kepada
            </span>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!isCreating && !canModify}
                onClick={() => setFormData((p) => ({ ...p, audience_type: "all" }))}
                className={`p-2 rounded-lg border text-left text-xs transition-colors ${
                  formData.audience_type === "all"
                    ? "bg-[#E6F0EA] border-[#1F4D3A] text-[#1F4D3A] font-semibold"
                    : "bg-white border-[#E5E1D6] text-[#5A6863]"
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" /> Semua Pengguna
                </span>
              </button>
              <button
                type="button"
                disabled={!isCreating && !canModify}
                onClick={() => setFormData((p) => ({ ...p, audience_type: "selected" }))}
                className={`p-2 rounded-lg border text-left text-xs transition-colors ${
                  formData.audience_type === "selected"
                    ? "bg-[#E6F0EA] border-[#1F4D3A] text-[#1F4D3A] font-semibold"
                    : "bg-white border-[#E5E1D6] text-[#5A6863]"
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" /> Pilih Penerima ({formData.recipient_ids.length})
                </span>
              </button>
            </div>

            {formData.audience_type === "selected" && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[#7B8984] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={recipientSearch}
                      onChange={(e) => setRecipientSearch(e.target.value)}
                      placeholder="Cari nama atau divisi penerima..."
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
                    />
                  </div>
                  {(isCreating || canModify) && (
                    <>
                      <button
                        type="button"
                        onClick={() => setFormData((p) => ({ ...p, recipient_ids: users.map((u) => u.id) }))}
                        className="px-2 py-1.5 rounded border border-[#CFC9BA] bg-white text-[11px] font-medium text-[#202B28] hover:bg-[#EFECE3]"
                      >
                        Semua
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormData((p) => ({ ...p, recipient_ids: [] }))}
                        className="px-2 py-1.5 rounded border border-[#CFC9BA] bg-white text-[11px] font-medium text-[#5A6863] hover:bg-[#EFECE3]"
                      >
                        Kosongkan
                      </button>
                    </>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-36 overflow-y-auto p-2 bg-white rounded-lg border border-[#E5E1D6] custom-scrollbar">
                  {filteredUsers.map((u) => (
                    <label
                      key={u.id}
                      className="flex items-center gap-2 px-2 py-1 rounded hover:bg-[#FAF9F5] text-xs text-[#202B28] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        disabled={!isCreating && !canModify}
                        checked={formData.recipient_ids.includes(u.id)}
                        onChange={() => toggleRecipient(u.id)}
                        className="accent-[#1F4D3A]"
                      />
                      <span className="truncate">{u.name}</span>
                      {u.division && <span className="text-[10px] text-[#7B8984] truncate">({u.division})</span>}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {(isCreating || canModify) && (
              <label className="flex items-center gap-2 pt-1 text-xs text-[#202B28] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(formData.notify_inbox)}
                  onChange={(e) => setFormData((p) => ({ ...p, notify_inbox: e.target.checked }))}
                  className="accent-[#1F4D3A]"
                />
                <Bell className="w-3.5 h-3.5 text-[#1F4D3A]" />
                <span>
                  {isCreating
                    ? "Kirim notifikasi ke Kotak Masuk penerima"
                    : "Kirim notifikasi ke penerima baru yang ditambahkan"}
                </span>
              </label>
            )}
          </div>

          <div>
            <span className="block text-xs font-medium text-[#202B28] mb-1.5">Warna Label</span>
            <div className="flex items-center gap-2">
              {EVENT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={!isCreating && !canModify}
                  onClick={() => setFormData((p) => ({ ...p, color: c }))}
                  aria-label={`Warna ${c}`}
                  className={`w-6 h-6 rounded-full ${formData.color === c ? "ring-2 ring-offset-2 ring-[#202B28]" : ""}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-between items-center pt-3 border-t border-[#EFECE3]">
            <div>
              {selectedEvent && canDeleteSelected && (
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
                className="px-4 py-2 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-[#202B28] text-xs font-medium"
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
