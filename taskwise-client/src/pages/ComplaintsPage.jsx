import { useState, useEffect, useCallback, useRef } from "react"
import {
  getComplaints,
  createComplaint,
  respondComplaint,
  deleteComplaint,
  resolveMediaUrl,
} from "../services/api"
import { hasPermission } from "../utils/userPreferences"
import {
  MessageSquareWarning,
  Plus,
  Search,
  Send,
  Loader2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Trash2,
  Paperclip,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"

const CATEGORY_LABELS = {
  technical: "Kendala Teknis / Bug",
  account: "Akses & Akun",
  workflow: "Alur Kerja & Tugas",
  suggestion: "Saran Perbaikan",
  other: "Lainnya",
}

const PRIORITY_STYLES = {
  low: { label: "Rendah", cls: "bg-[#EFECE3] text-[#5A6863]" },
  normal: { label: "Normal", cls: "bg-[#EEF4FE] text-[#1F468E]" },
  urgent: { label: "Mendesak", cls: "bg-[#FDF0E8] text-[#9A3412] border border-[#F7B896]" },
}

const STATUS_STYLES = {
  open: { label: "Menunggu", cls: "bg-[#FDF0E8] text-[#9A3412]", icon: Clock },
  in_progress: { label: "Diproses", cls: "bg-[#EEF4FE] text-[#1F468E]", icon: AlertTriangle },
  resolved: { label: "Selesai", cls: "bg-[#E6F0EA] text-[#1F4D3A]", icon: CheckCircle2 },
  rejected: { label: "Ditolak", cls: "bg-[#fdecec] text-[#b42318]", icon: XCircle },
}

export default function ComplaintsPage({ currentUser }) {
  const isAdmin = currentUser?.role === "admin" || hasPermission(currentUser, "complaints.manage")

  const [items, setItems] = useState([])
  const [counts, setCounts] = useState({ open: 0, in_progress: 0, resolved: 0, rejected: 0 })
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [loading, setLoading] = useState(true)

  // Filters
  const [statusFilter, setStatusFilter] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("")
  const [searchInput, setSearchInput] = useState("")
  const [debouncedQuery, setDebouncedQuery] = useState("")
  const [page, setPage] = useState(1)

  // New Complaint Form
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState("")
  const [category, setCategory] = useState("technical")
  const [priority, setPriority] = useState("normal")
  const [description, setDescription] = useState("")
  const [attachment, setAttachment] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const fileRef = useRef(null)

  // Admin Response state
  const [respondingId, setRespondingId] = useState(null)
  const [respStatus, setRespStatus] = useState("in_progress")
  const [respText, setRespText] = useState("")
  const [savingResp, setSavingResp] = useState(false)

  const [feedback, setFeedback] = useState("")
  const [errorMsg, setErrorMsg] = useState("")

  // Debounce search 350ms to prevent flooding API
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchInput.trim())
      setPage(1)
    }, 350)
    return () => clearTimeout(t)
  }, [searchInput])

  const fetchComplaints = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getComplaints({
        status: statusFilter,
        category: categoryFilter,
        q: debouncedQuery,
        page,
        per_page: 15,
      })
      setItems(res.data.data || [])
      setCounts(res.data.counts || { open: 0, in_progress: 0, resolved: 0, rejected: 0 })
      setMeta(res.data.meta || { current_page: 1, last_page: 1, total: 0 })
    } catch {
      setErrorMsg("Gagal memuat daftar pengajuan keluhan.")
    } finally {
      setLoading(false)
    }
  }, [statusFilter, categoryFilter, debouncedQuery, page])

  useEffect(() => {
    fetchComplaints()
  }, [fetchComplaints])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!title.trim() || description.trim().length < 10) {
      setErrorMsg("Judul dan deskripsi minimal 10 karakter wajib diisi.")
      return
    }
    setSubmitting(true)
    setErrorMsg("")
    setFeedback("")
    try {
      const fd = new FormData()
      fd.append("title", title.trim())
      fd.append("category", category)
      fd.append("priority", priority)
      fd.append("description", description.trim())
      if (attachment) fd.append("attachment", attachment)

      const res = await createComplaint(fd)
      setTitle("")
      setCategory("technical")
      setPriority("normal")
      setDescription("")
      setAttachment(null)
      if (fileRef.current) fileRef.current.value = ""
      setShowForm(false)
      setFeedback(res.data.message || "Pengajuan keluhan berhasil dikirim ke Admin.")
      setPage(1)
      fetchComplaints()
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Gagal mengirim pengajuan keluhan.")
    } finally {
      setSubmitting(false)
    }
  }

  const openRespondBox = (item) => {
    setRespondingId(item.id)
    setRespStatus(item.status === "open" ? "in_progress" : item.status)
    setRespText(item.admin_response || "")
  }

  const handleSaveResponse = async (id) => {
    setSavingResp(true)
    setErrorMsg("")
    try {
      await respondComplaint(id, { status: respStatus, admin_response: respText })
      setRespondingId(null)
      setFeedback("Tanggapan dan status keluhan berhasil diperbarui.")
      fetchComplaints()
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Gagal menyimpan tanggapan.")
    } finally {
      setSavingResp(false)
    }
  }

  const handleDelete = async (item) => {
    if (!window.confirm(`Hapus tiket keluhan ${item.ticket_code}?`)) return
    try {
      await deleteComplaint(item.id)
      setFeedback(`Tiket ${item.ticket_code} berhasil dihapus.`)
      fetchComplaints()
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Gagal menghapus keluhan.")
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="pb-4 border-b border-[#E5E1D6] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <MessageSquareWarning className="w-5 h-5 text-[#1F4D3A]" />
          <div>
            <h1 className="text-xl font-semibold text-[#202B28] tracking-tight">
              {isAdmin ? "Pusat Keluhan & Masukan Tim" : "Pengajuan Keluhan ke Admin"}
            </h1>
            <p className="text-xs text-[#5A6863]">
              {isAdmin
                ? "Tinjau, tanggapi, dan selesaikan laporan kendala atau masukan dari seluruh anggota tim."
                : "Laporkan kendala teknis, masalah akses, atau saran perbaikan langsung kepada Administrator."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="px-3.5 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Ajukan Keluhan Baru
        </button>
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

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { key: "open", label: "Menunggu", count: counts.open, accent: "text-[#9A3412]" },
          { key: "in_progress", label: "Diproses", count: counts.in_progress, accent: "text-[#1F468E]" },
          { key: "resolved", label: "Selesai", count: counts.resolved, accent: "text-[#1F4D3A]" },
          { key: "rejected", label: "Ditolak", count: counts.rejected, accent: "text-[#b42318]" },
        ].map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => {
              setStatusFilter((prev) => (prev === s.key ? "" : s.key))
              setPage(1)
            }}
            className={`text-left p-3.5 rounded-xl border transition-colors ${
              statusFilter === s.key
                ? "bg-[#E6F0EA] border-[#1F4D3A]"
                : "bg-white border-[#E5E1D6] hover:bg-[#FAF9F5]"
            }`}
          >
            <p className="text-[11px] font-semibold text-[#5A6863] uppercase tracking-wider">{s.label}</p>
            <p className={`text-2xl font-bold mt-1 ${s.accent}`}>{s.count}</p>
          </button>
        ))}
      </div>

      {/* Collapsible Create Complaint Form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-[#1F4D3A]/30 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#202B28]">Formulir Pengajuan Keluhan</h2>
            <button type="button" onClick={() => setShowForm(false)} className="text-[#5A6863] hover:text-[#202B28]">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6">
              <label htmlFor="klh-title" className="block text-xs font-medium text-[#202B28] mb-1">
                Judul Keluhan / Laporan
              </label>
              <input
                id="klh-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="Contoh: Tidak bisa mengunduh laporan KPI bulan ini"
                className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="klh-cat" className="block text-xs font-medium text-[#202B28] mb-1">
                Kategori
              </label>
              <select
                id="klh-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>{lbl}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="klh-prio" className="block text-xs font-medium text-[#202B28] mb-1">
                Tingkat Urgensi
              </label>
              <select
                id="klh-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
              >
                <option value="low">Rendah</option>
                <option value="normal">Normal</option>
                <option value="urgent">Mendesak</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="klh-desc" className="block text-xs font-medium text-[#202B28] mb-1">
              Kronologi / Detail Keluhan
            </label>
            <textarea
              id="klh-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              placeholder="Jelaskan secara singkat kendala yang dialami, halaman mana yang terdampak, atau saran perbaikan yang diusulkan..."
              className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28] leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                id="klh-file"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-3 py-1.5 rounded-lg border border-[#CFC9BA] bg-[#F7F5EF] hover:bg-[#EFECE3] text-xs font-medium text-[#202B28] inline-flex items-center gap-1.5"
              >
                <Paperclip className="w-3.5 h-3.5" />
                {attachment ? attachment.name : "Lampirkan Screenshot (Opsional)"}
              </button>
              {attachment && (
                <button
                  type="button"
                  onClick={() => {
                    setAttachment(null)
                    if (fileRef.current) fileRef.current.value = ""
                  }}
                  className="text-xs text-[#b42318] hover:underline"
                >
                  Hapus
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3.5 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs font-medium text-[#202B28]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Kirim ke Admin
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-[#E5E1D6] rounded-xl p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#7B8984] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari kode tiket, judul, atau isi keluhan..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
          />
        </div>

        <select
          aria-label="Filter kategori keluhan"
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
          aria-label="Filter status keluhan"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setPage(1)
          }}
          className="px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
        >
          <option value="">Semua Status</option>
          <option value="open">Menunggu</option>
          <option value="in_progress">Diproses</option>
          <option value="resolved">Selesai</option>
          <option value="rejected">Ditolak</option>
        </select>
      </div>

      {/* Complaints List */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-white border border-[#E5E1D6] rounded-xl p-10 text-center text-xs text-[#7B8984]">
            Memuat daftar keluhan...
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white border border-[#E5E1D6] rounded-xl p-10 text-center text-xs text-[#7B8984]">
            Belum ada pengajuan keluhan pada filter ini.
          </div>
        ) : (
          items.map((item) => {
            const st = STATUS_STYLES[item.status] || STATUS_STYLES.open
            const pr = PRIORITY_STYLES[item.priority] || PRIORITY_STYLES.normal
            const StatusIcon = st.icon
            const canDelete = isAdmin || (item.user_id === currentUser?.id && item.status === "open")

            return (
              <article key={item.id} className="bg-white border border-[#E5E1D6] rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[#F7F5EF] border border-[#E5E1D6] text-[#202B28]">
                        {item.ticket_code}
                      </span>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${st.cls}`}>
                        <StatusIcon className="w-3 h-3" /> {st.label}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${pr.cls}`}>
                        {pr.label}
                      </span>
                      <span className="text-[11px] text-[#5A6863]">
                        {CATEGORY_LABELS[item.category] || item.category}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#202B28]">{item.title}</h3>
                    <p className="text-[11px] text-[#7B8984]">
                      Diajukan oleh <strong className="text-[#202B28]">{item.user?.name || "Pengguna"}</strong>
                      {item.user?.division ? ` (${item.user.division})` : ""} ·{" "}
                      {new Date(item.created_at).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => openRespondBox(item)}
                        className="px-3 py-1.5 rounded-lg bg-[#E6F0EA] hover:bg-[#D5E6DC] text-[#1F4D3A] text-xs font-semibold"
                      >
                        {item.admin_response ? "Perbarui Tanggapan" : "Tanggapi"}
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        aria-label={`Hapus tiket ${item.ticket_code}`}
                        className="p-1.5 rounded-lg text-[#7B8984] hover:text-[#b42318] hover:bg-[#fdecec]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-[#202B28] whitespace-pre-line leading-relaxed bg-[#FAF9F5] border border-[#EFECE3] rounded-lg p-3">
                  {item.description}
                </p>

                {item.attachment_url && (
                  <div>
                    <a
                      href={resolveMediaUrl(item.attachment_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block rounded-lg overflow-hidden border border-[#E5E1D6]"
                    >
                      <img
                        src={resolveMediaUrl(item.attachment_url)}
                        alt="Lampiran keluhan"
                        className="max-h-44 w-auto object-contain"
                      />
                    </a>
                  </div>
                )}

                {item.admin_response && respondingId !== item.id && (
                  <div className="p-3 rounded-lg bg-[#E6F0EA]/70 border border-[#A7C4B2] space-y-1">
                    <p className="text-[11px] font-semibold text-[#1F4D3A]">
                      Tanggapan Admin ({item.handler?.name || "Administrator"})
                    </p>
                    <p className="text-xs text-[#202B28] whitespace-pre-line leading-relaxed">{item.admin_response}</p>
                  </div>
                )}

                {/* Admin Response Inline Editor */}
                {isAdmin && respondingId === item.id && (
                  <div className="p-3.5 rounded-xl bg-[#F7F5EF] border border-[#1F4D3A]/30 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1F4D3A]">Tanggapan Resmi Admin</span>
                      <select
                        value={respStatus}
                        onChange={(e) => setRespStatus(e.target.value)}
                        className="px-2.5 py-1 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
                      >
                        <option value="open">Menunggu</option>
                        <option value="in_progress">Diproses</option>
                        <option value="resolved">Selesai</option>
                        <option value="rejected">Ditolak</option>
                      </select>
                    </div>
                    <textarea
                      rows={3}
                      value={respText}
                      onChange={(e) => setRespText(e.target.value)}
                      placeholder="Tulis penjelasan tindak lanjut atau solusi untuk pengguna..."
                      className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setRespondingId(null)}
                        className="px-3 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs font-medium text-[#202B28]"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={savingResp}
                        onClick={() => handleSaveResponse(item.id)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {savingResp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Simpan Tanggapan
                      </button>
                    </div>
                  </div>
                )}
              </article>
            )
          })
        )}
      </div>

      {/* Pagination */}
      {meta.last_page > 1 && (
        <div className="flex items-center justify-between bg-white border border-[#E5E1D6] rounded-xl px-4 py-2.5 text-xs text-[#5A6863]">
          <span>
            Halaman {meta.current_page} dari {meta.last_page} ({meta.total} tiket)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-[#E5E1D6] disabled:opacity-40 hover:bg-[#F7F5EF]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={page >= meta.last_page}
              onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
              className="p-1.5 rounded-lg border border-[#E5E1D6] disabled:opacity-40 hover:bg-[#F7F5EF]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
