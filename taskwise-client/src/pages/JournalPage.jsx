import { useState, useEffect, useCallback, lazy, Suspense } from "react"
import {
  getJournalMonthData,
  getJournalDayDetails,
  updateJournalMood,
  addJournalNote,
  updateJournalNote,
  deleteJournalNote,
} from "../services/api"
import MoodPicker from "../components/MoodPicker"
import { BookOpen, ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Loader2 } from "lucide-react"

const JournalNoteForm = lazy(() => import("../components/JournalNoteForm"))

const noteColors = {
  red: "bg-[#fdecec] border-[#f5c2c2]",
  yellow: "bg-[#fef3c7] border-[#f3d58d]",
  green: "bg-[#e7f7ef] border-[#b7e4ce]",
  blue: "bg-[#eef3fc] border-[#c7d8f7]",
  purple: "bg-[#f3e8ff] border-[#d8b4fe]",
  default: "bg-white border-[#e5e2e1]",
}

export default function JournalPage() {
  const [currentDate, setCurrentDate] = useState(new Date())
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0])
  const [monthData, setMonthData] = useState([])
  const [dayDetails, setDayDetails] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false)
  const [editingNote, setEditingNote] = useState(null)

  const fetchAllData = useCallback(async (dateToFetch, dayToSelect) => {
    setIsLoading(true)
    try {
      const [mRes, dRes] = await Promise.all([
        getJournalMonthData(dateToFetch.getFullYear(), dateToFetch.getMonth() + 1),
        getJournalDayDetails(dayToSelect),
      ])
      setMonthData(mRes.data || [])
      setDayDetails(dRes.data)
    } catch (err) {
      console.error("Gagal memuat jurnal:", err)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAllData(currentDate, selectedDate)
  }, [currentDate, selectedDate, fetchAllData])

  const changeMonth = (amount) => {
    setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + amount, 1))
  }

  const calendarGrid = (() => {
    const year = currentDate.getFullYear()
    const month = currentDate.getMonth()
    const firstDay = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const startPad = firstDay === 0 ? 6 : firstDay - 1
    const grid = []
    for (let i = 0; i < startPad; i++) grid.push({ key: `pad-${i}`, type: "pad" })
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
      const found = monthData.find((j) => j.entry_date === dateStr)
      grid.push({ key: dateStr, type: "day", day, date: dateStr, notes_count: found?.notes_count || 0 })
    }
    return grid
  })()

  const handleMoodUpdate = async (mood) => {
    const newMood = dayDetails?.mood === mood ? null : mood
    const res = await updateJournalMood({ entry_date: selectedDate, mood: newMood })
    setDayDetails((prev) => ({ ...prev, mood: res.data.mood }))
    fetchAllData(currentDate, selectedDate)
  }

  const handleNoteSubmit = async (noteData) => {
    if (editingNote) {
      await updateJournalNote(editingNote.id, noteData)
    } else {
      await addJournalNote({ entry_date: selectedDate, ...noteData })
    }
    fetchAllData(currentDate, selectedDate)
  }

  const handleNoteDelete = async (noteId) => {
    if (!window.confirm("Hapus catatan ini?")) return
    await deleteJournalNote(noteId)
    fetchAllData(currentDate, selectedDate)
  }

  const todayStr = new Date().toISOString().split("T")[0]
  const parsedSelected = new Date(selectedDate.replace(/-/g, "/"))

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="pb-4 border-b border-[#edeae9] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5 text-[#1e1f21]" />
          <div>
            <h1 className="text-xl font-semibold text-[#1e1f21] tracking-tight">Jurnal Harian & Mood</h1>
            <p className="text-xs text-[#6d6e6f]">Catat progres harian pribadi dan kondisi kerja Anda.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingNote(null)
            setIsNoteModalOpen(true)
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah Catatan
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Selected Day Mood & Notes */}
        <section className="lg:col-span-5 bg-white border border-[#e5e2e1] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#edeae9] bg-[#faf9f8]">
            <p className="text-xs font-medium text-[#6d6e6f] uppercase">
              {parsedSelected.toLocaleDateString("id-ID", { weekday: "long" })}
            </p>
            <h2 className="text-base font-semibold text-[#1e1f21] mt-0.5">
              {parsedSelected.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}
            </h2>
          </div>

          {isLoading && !dayDetails ? (
            <div className="py-16 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-[#1e1f21]" />
            </div>
          ) : (
            <div className="p-5 space-y-5">
              <div>
                <p className="text-xs font-semibold text-[#6d6e6f] mb-2">Bagaimana kondisi kerja hari ini?</p>
                <MoodPicker selectedMood={dayDetails?.mood} onSelectMood={handleMoodUpdate} />
              </div>

              <div className="border-t border-[#edeae9] pt-4 space-y-2.5">
                <p className="text-xs font-semibold text-[#6d6e6f]">
                  Catatan ({dayDetails?.notes?.length || 0})
                </p>

                {dayDetails?.notes?.length > 0 ? (
                  dayDetails.notes.map((note) => (
                    <div
                      key={note.id}
                      className={`group p-3.5 rounded-lg border transition-colors ${noteColors[note.color] || noteColors.default}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNote(note)
                            setIsNoteModalOpen(true)
                          }}
                          className="text-left text-[13px] font-semibold text-[#1e1f21] hover:underline flex-1"
                        >
                          {note.title}
                        </button>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNote(note)
                              setIsNoteModalOpen(true)
                            }}
                            aria-label="Edit catatan"
                            className="p-1 rounded hover:bg-black/5 text-[#6d6e6f]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNoteDelete(note.id)}
                            aria-label="Hapus catatan"
                            className="p-1 rounded hover:bg-red-100 text-[#b42318]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-[#8b8c8e] py-6 text-center border border-dashed border-[#edeae9] rounded-lg">
                    Belum ada catatan untuk tanggal ini.
                  </p>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Right: Clean Month Calendar */}
        <section className="lg:col-span-7 bg-white border border-[#e5e2e1] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#edeae9] flex items-center justify-between">
            <button
              type="button"
              onClick={() => changeMonth(-1)}
              aria-label="Bulan sebelumnya"
              className="p-1.5 rounded-md border border-[#e5e2e1] hover:bg-[#f5f3f3] text-[#6d6e6f]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h2 className="text-sm font-semibold text-[#1e1f21] capitalize">
              {currentDate.toLocaleDateString("id-ID", { month: "long", year: "numeric" })}
            </h2>
            <button
              type="button"
              onClick={() => changeMonth(1)}
              aria-label="Bulan berikutnya"
              className="p-1.5 rounded-md border border-[#e5e2e1] hover:bg-[#f5f3f3] text-[#6d6e6f]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4">
            <div className="grid grid-cols-7 gap-1 mb-2">
              {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => (
                <div key={d} className="text-center text-[11px] font-semibold text-[#6d6e6f] py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {calendarGrid.map((item) => (
                <div key={item.key} className="aspect-square">
                  {item.type === "day" && (
                    <button
                      type="button"
                      onClick={() => setSelectedDate(item.date)}
                      className={`w-full h-full flex flex-col items-center justify-center rounded-lg border text-xs transition-colors relative ${
                        selectedDate === item.date
                          ? "bg-[#1F4D3A] text-[#F7F5EF] border-[#1F4D3A] font-semibold"
                          : "bg-white border-[#E5E1D6] text-[#202B28] hover:bg-[#F7F5EF]"
                      }`}
                    >
                      <span>{item.day}</span>
                      {item.date === todayStr && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F7B896] absolute top-1.5 right-1.5" />
                      )}
                      {item.notes_count > 0 && (
                        <span
                          className={`text-[10px] mt-0.5 px-1.5 rounded-full ${
                            selectedDate === item.date ? "bg-white/20 text-white" : "bg-[#f5f3f3] text-[#6d6e6f]"
                          }`}
                        >
                          {item.notes_count}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      <Suspense fallback={null}>
        {isNoteModalOpen && (
          <JournalNoteForm
            isOpen={isNoteModalOpen}
            onClose={() => setIsNoteModalOpen(false)}
            onSubmit={handleNoteSubmit}
            initialNote={editingNote}
          />
        )}
      </Suspense>
    </div>
  )
}
