"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
// Impor API dan Komponen
// --- PERBAIKAN: Mengubah ke path relatif yang benar ---
import { getAnnouncements, createAnnouncement, updateAnnouncement, deleteAnnouncement } from "../services/api.js"
import { ChevronLeft, ChevronRight, Plus, X, Loader2, Calendar, Trash2, User, Clock, Palette } from "lucide-react"
import Modal from "../components/Modal.jsx" // Menggunakan Modal yang ada

// --- Helper ---
const DAY_NAMES = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

const EventChip = ({ event, onClick }) => (
  <button
    onClick={onClick}
    style={{ backgroundColor: event.color || '#3b82f6' }}
    className="w-full text-left px-2 py-0.5 rounded text-white text-xs font-medium truncate hover:opacity-80 transition-opacity"
    title={event.title}
  >
    {event.title}
  </button>
);

const DayCell = ({ dayData, onDateClick, onEventClick }) => {
  const isToday = new Date().toDateString() === new Date(dayData.dateString).toDateString();
  const isCurrentMonth = dayData.isCurrentMonth;

  return (
    <div
      className={`relative h-28 sm:h-32 border-b border-r border-slate-200 p-1.5 overflow-hidden flex flex-col ${
        isCurrentMonth ? "bg-white" : "bg-slate-50/50"
      } ${isCurrentMonth ? "cursor-pointer hover:bg-slate-50" : "cursor-not-allowed"}`}
      onClick={() => isCurrentMonth && onDateClick(dayData.dateString)}
    >
      <span
        className={`text-xs font-semibold ${
          isToday ? "bg-blue-600 text-white rounded-full w-5 h-5 flex items-center justify-center" : 
          isCurrentMonth ? "text-slate-700" : "text-slate-400"
        }`}
      >
        {dayData.dayOfMonth}
      </span>
      <div className="flex-1 overflow-y-auto space-y-1 mt-1.5 custom-scrollbar pr-1">
        {dayData.events.map(event => (
          <EventChip
            key={event.id}
            event={event}
            onClick={(e) => {
              e.stopPropagation(); // Mencegah onDateClick terpicu
              onEventClick(event);
            }}
          />
        ))}
      </div>
    </div>
  );
};

export default function AnnouncementPage({ currentUser }) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [announcements, setAnnouncements] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  
  // State Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null); // Untuk membuat event baru
  const [formData, setFormData] = useState({
    title: "",
    content: "",
    start_date: "",
    end_date: "",
    color: "#3b82f6",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  // --- Logika Kalender ---

  // 1. Ambil data saat bulan berubah
  const fetchEvents = useCallback(async () => {
    setIsLoading(true);
    try {
      const year = currentDate.getFullYear();
      const month = currentDate.getMonth() + 1; // (1-12)
      const response = await getAnnouncements(year, month);
      setAnnouncements(response.data || []);
    } catch (err) {
      console.error("Gagal mengambil pengumuman:", err);
      setError("Gagal memuat data pengumuman.");
    } finally {
      setIsLoading(false);
    }
  }, [currentDate]);

  useEffect(() => {
    // Pengecekan currentUser untuk mencegah call API jika user belum login
    if (currentUser) {
      fetchEvents();
    }
  }, [fetchEvents, currentUser]);

  // 2. Bangun Grid Kalender
  const calendarGrid = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);
    
    const firstDayWeekday = firstDayOfMonth.getDay(); // 0 (Minggu) - 6 (Sabtu)
    const totalDaysInMonth = lastDayOfMonth.getDate();

    const dayCells = [];

    // Tambahkan hari kosong dari bulan sebelumnya
    for (let i = 0; i < firstDayWeekday; i++) {
      dayCells.push({
        dateString: null,
        dayOfMonth: null,
        isCurrentMonth: false,
        events: [],
      });
    }

    // Tambahkan hari di bulan ini
    for (let day = 1; day <= totalDaysInMonth; day++) {
      const date = new Date(year, month, day);
      const dateString = date.toISOString().split('T')[0]; // YYYY-MM-DD
      
      // Filter event untuk hari ini
      const eventsOnThisDay = announcements.filter(event => {
        // Penyesuaian: Pastikan perbandingan tanggal mengabaikan zona waktu
        const eventStartDate = new Date(event.start_date.split('T')[0] + 'T00:00:00');
        const eventEndDate = new Date(event.end_date.split('T')[0] + 'T00:00:00');
        return date >= eventStartDate && date <= eventEndDate;
      }).sort((a, b) => new Date(a.start_date) - new Date(b.start_date)); // Urutkan event

      dayCells.push({
        dateString: dateString,
        dayOfMonth: day,
        isCurrentMonth: true,
        events: eventsOnThisDay,
      });
    }

    // Ubah menjadi grid 2D (minggu per minggu)
    const weeks = [];
    for (let i = 0; i < dayCells.length; i += 7) {
      weeks.push(dayCells.slice(i, i + 7));
    }
    return weeks;
  }, [currentDate, announcements]);

  // 3. Navigasi Bulan
  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };
  
  const handleNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  // --- Logika Modal ---

  const handleOpenCreateModal = (dateString) => {
    setSelectedEvent(null);
    setSelectedDate(dateString);
    setFormData({
      title: "",
      content: "",
      start_date: dateString,
      end_date: dateString,
      color: "#3b82f6",
    });
    setError("");
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (event) => {
    setSelectedEvent(event);
    setSelectedDate(null);
    setFormData({
      title: event.title,
      content: event.content || "",
      start_date: event.start_date.split('T')[0], // Pastikan format YYYY-MM-DD
      end_date: event.end_date.split('T')[0],   // Pastikan format YYYY-MM-DD
      color: event.color || "#3b82f6",
    });
    setError("");
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedEvent(null);
    setSelectedDate(null);
    setError("");
    setIsSubmitting(false);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError("");

    // Validasi sederhana
    if (new Date(formData.end_date) < new Date(formData.start_date)) {
      setError("Tanggal selesai tidak boleh sebelum tanggal mulai.");
      setIsSubmitting(false);
      return;
    }

    try {
      if (selectedEvent) {
        // Mode Update
        await updateAnnouncement(selectedEvent.id, formData);
      } else {
        // Mode Create
        await createAnnouncement(formData);
      }
      fetchEvents();
      handleCloseModal();
    } catch (err) {
      console.error("Gagal menyimpan pengumuman:", err);
      setError("Gagal menyimpan. Pastikan semua kolom terisi dengan benar.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedEvent || !window.confirm("Apakah Anda yakin ingin menghapus pengumuman ini?")) {
      return;
    }
    
    setIsSubmitting(true);
    setError("");
    try {
      await deleteAnnouncement(selectedEvent.id);
      fetchEvents();
      handleCloseModal();
    } catch (err) {
      console.error("Gagal menghapus pengumuman:", err);
      setError("Gagal menghapus pengumuman.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Pengecekan 'currentUser' ditambahkan di sini
  if (!currentUser) {
     return (
        <div className="flex items-center justify-center h-full">
            <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
            <span className="ml-3 text-slate-700">Memuat data pengguna...</span>
        </div>
     )
  }

  // Cek izin edit/hapus
  const canModify = selectedEvent && selectedEvent.user_id === currentUser.id;
  const isCreating = !selectedEvent;

  return (
    // Kita gunakan h-full agar mengisi <main> dari Layout.jsx
    <div className="flex flex-col h-full">
      {/* 1. Header Halaman */}
      <div className="mb-8 flex-shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl lg:text-4xl font-bold text-slate-900 tracking-tight">Pengumuman</h1>
            <p className="text-slate-600 text-base font-medium mt-1">Kalender event dan pengumuman tim.</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handlePrevMonth} className="p-2 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-50 transition-colors">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-lg font-semibold text-slate-800 w-40 text-center">
              {MONTH_NAMES[currentDate.getMonth()]} {currentDate.getFullYear()}
            </span>
            <button onClick={handleNextMonth} className="p-2 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-50 transition-colors">
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* 2. Kalender */}
      <div className="flex-1 flex flex-col bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        {/* Header Hari */}
        <div className="grid grid-cols-7 border-b border-slate-200 flex-shrink-0">
          {DAY_NAMES.map(day => (
            <div key={day} className="py-3 px-2 text-center text-xs font-semibold text-slate-600 uppercase tracking-wide bg-slate-50">
              {day}
            </div>
          ))}
        </div>
        
        {/* Grid Hari (scrollable) */}
        <div className="flex-1 overflow-auto custom-scrollbar">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
            </div>
          ) : (
            <div className="grid grid-cols-7 min-h-full">
              {calendarGrid.flat().map((dayData, index) => (
                <DayCell
                  key={dayData.dateString || `empty-${index}`}
                  dayData={dayData}
                  onDateClick={handleOpenCreateModal}
                  onEventClick={handleOpenEditModal}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. Modal */}
      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          onClose={handleCloseModal}
          title={selectedEvent ? "Edit Pengumuman" : "Buat Pengumuman Baru"}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            
            {/* Hanya tampilkan info pembuat jika sedang mengedit */}
            {selectedEvent && (
              <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <User className="w-4 h-4 text-slate-500" />
                <span className="text-sm font-medium text-slate-700">
                  {/* Perbaikan: Cek 'selectedEvent.user' */}
                  Dibuat oleh: {selectedEvent.user?.name || 'Pengguna tidak diketahui'}
                </span>
              </div>
            )}
            
            {error && <p className="text-sm text-red-600">{error}</p>}

            <div>
              <label htmlFor="title" className="block text-sm font-medium text-slate-700 mb-1">Judul</label>
              <input
                type="text"
                id="title"
                name="title"
                value={formData.title}
                onChange={handleChange}
                required
                disabled={!isCreating && !canModify} // Nonaktifkan jika tidak bisa edit
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50"
              />
            </div>
            
            <div>
              <label htmlFor="content" className="block text-sm font-medium text-slate-700 mb-1">Deskripsi (Opsional)</label>
              <textarea
                id="content"
                name="content"
                value={formData.content}
                onChange={handleChange}
                rows="3"
                disabled={!isCreating && !canModify}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <label htmlFor="start_date" className="block text-sm font-medium text-slate-700 mb-1">Tanggal Mulai</label>
                <input
                  type="date"
                  id="start_date"
                  name="start_date"
                  value={formData.start_date}
                  onChange={handleChange}
                  required
                  disabled={!isCreating && !canModify} 
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50"
                />
              </div>
              <div className="flex-1">
                <label htmlFor="end_date" className="block text-sm font-medium text-slate-700 mb-1">Tanggal Selesai</label>
                <input
                  type="date"
                  id="end_date"
                  name="end_date"
                  value={formData.end_date}
                  onChange={handleChange}
                  required
                  disabled={!isCreating && !canModify}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label htmlFor="color" className="block text-sm font-medium text-slate-700 mb-1">Warna</label>
              <div className="flex items-center gap-2">
                 <input
                  type="color"
                  id="color"
                  name="color"
                  value={formData.color}
                  onChange={handleChange}
                  disabled={!isCreating && !canModify}
                  className="w-10 h-10 p-0 border-none rounded cursor-pointer disabled:opacity-50"
                />
                <input
                  type="text"
                  value={formData.color}
                  onChange={handleChange}
                  disabled={!isCreating && !canModify}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50"
                  placeholder="#3b82f6"
                />
              </div>
            </div>

            {/* Footer Modal dengan Tombol Aksi */}
            <div className="flex justify-between items-center pt-4 border-t border-slate-200 mt-6">
              <div>
                {/* Tampilkan tombol Hapus HANYA jika mode Edit DAN pengguna diizinkan */}
                {selectedEvent && canModify && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={isSubmitting}
                    className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-700 rounded-lg hover:bg-red-100 text-sm font-medium disabled:opacity-50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    Hapus
                  </button>
                )}
              </div>
              
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 text-sm font-medium transition-colors"
                >
                  Batal
                </button>
                
                {/* Tampilkan tombol Simpan HANYA jika mode Buat ATAU pengguna diizinkan */}
                {(isCreating || canModify) && (
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium disabled:opacity-50 transition-colors flex items-center justify-center min-w-[80px]"
                  >
                    {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : "Simpan"}
                  </button>
                )}
              </div>
            </div>

          </form>
        </Modal>
      )}

      {/* Gaya untuk scrollbar */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 6px; height: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: #f1f5f9; border-radius: 3px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 3px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
        .custom-scrollbar { scrollbar-width: thin; scrollbar-color: #cbd5e1 #f1f5f9; }
      `}</style>
    </div>
  );
}