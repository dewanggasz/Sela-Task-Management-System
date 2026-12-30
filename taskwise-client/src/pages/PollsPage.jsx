import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import {
  getPolls,
  createPoll,
  votePoll,
  closePoll,
  deletePoll,
  resolveMediaUrl,
} from "../services/api"
import { exportPollToPdf } from "../utils/exportPollPdf"
import SelaLoader from "../components/SelaLoader"
import ImageLightbox from "../components/ImageLightbox"
import {
  BarChart2,
  Plus,
  Search,
  Users,
  Globe,
  Lock,
  Clock,
  CheckCircle2,
  Trophy,
  Download,
  Trash2,
  Eye,
  FileText,
  Image as ImageIcon,
  Upload,
  X,
  Loader2,
  Check,
  ExternalLink,
  ShieldAlert,
} from "lucide-react"

const formatDateTime = (iso) => {
  if (!iso) return "-"
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export default function PollsPage({ currentUser, users = [] }) {
  const [polls, setPolls] = useState([])
  const [canCreate, setCanCreate] = useState(true)
  const [statusFilter, setStatusFilter] = useState("all") // all | open | closed
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [loading, setLoading] = useState(true)
  const [toastMsg, setToastMsg] = useState("")
  const [errorMsg, setErrorMsg] = useState("")

  // Draft selections per poll: { [pollId]: number[] }
  const [draftChoices, setDraftChoices] = useState({})
  const [votingPollId, setVotingPollId] = useState(null)
  const [closingPollId, setClosingPollId] = useState(null)
  const [exportingPollId, setExportingPollId] = useState(null)
  const [pdfRenderPoll, setPdfRenderPoll] = useState(null)
  const pdfContainerRef = useRef(null)

  // Preview Media
  const [lightboxUrl, setLightboxUrl] = useState(null)
  const [previewMedia, setPreviewMedia] = useState(null)

  // Create Poll Modal
  const [createOpen, setCreateOpen] = useState(false)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [allowMultiple, setAllowMultiple] = useState(false)
  const [isAnonymous, setIsAnonymous] = useState(false)
  const [closesAt, setClosesAt] = useState("")
  const [audienceType, setAudienceType] = useState("all") // all | selected
  const [selectedParticipantIds, setSelectedParticipantIds] = useState([])
  const [participantSearch, setParticipantSearch] = useState("")
  const [options, setOptions] = useState([
    { label: "", description: "", file: null, previewUrl: null },
    { label: "", description: "", file: null, previewUrl: null },
  ])
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 260)
    return () => clearTimeout(t)
  }, [search])

  const showToast = (msg) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(""), 4000)
  }

  const loadPolls = useCallback(async () => {
    setLoading(true)
    setErrorMsg("")
    try {
      const res = await getPolls({
        status: statusFilter !== "all" ? statusFilter : undefined,
        q: debouncedSearch || undefined,
      })
      const list = res.data.data || []
      setPolls(list)
      setCanCreate(Boolean(res.data.can_create))
      setDraftChoices((prev) => {
        const next = { ...prev }
        list.forEach((p) => {
          next[p.id] = p.my_option_ids || []
        })
        return next
      })
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Gagal memuat daftar polling.")
    } finally {
      setLoading(false)
    }
  }, [statusFilter, debouncedSearch])

  useEffect(() => {
    loadPolls()
  }, [loadPolls])

  // Jalankan export PDF saat `pdfRenderPoll` selesai ter-render di DOM tersembunyi
  useEffect(() => {
    if (!pdfRenderPoll) return
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        if (!pdfContainerRef.current) return
        const { filename } = await exportPollToPdf(pdfContainerRef.current, pdfRenderPoll.title)
        if (!cancelled) {
          showToast(`Hasil polling berhasil diunduh (${filename}).`)
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err?.message || "Gagal membuat PDF hasil polling.")
        }
      } finally {
        if (!cancelled) {
          setExportingPollId(null)
          setPdfRenderPoll(null)
        }
      }
    }, 180)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [pdfRenderPoll])

  const divisions = useMemo(() => {
    const set = new Set()
    users.forEach((u) => {
      if (u.division) set.add(u.division)
    })
    return Array.from(set).sort()
  }, [users])

  const filteredUsers = useMemo(() => {
    return users
      .filter((u) => Number(u.id) !== Number(currentUser?.id))
      .filter((u) => {
        if (!participantSearch.trim()) return true
        const q = participantSearch.toLowerCase()
        return (
          (u.name || "").toLowerCase().includes(q) ||
          (u.division || "").toLowerCase().includes(q)
        )
      })
  }, [users, currentUser, participantSearch])

  const resetCreateForm = () => {
    options.forEach((o) => {
      if (o.previewUrl) URL.revokeObjectURL(o.previewUrl)
    })
    setTitle("")
    setDescription("")
    setAllowMultiple(false)
    setIsAnonymous(false)
    setClosesAt("")
    setAudienceType("all")
    setSelectedParticipantIds([])
    setParticipantSearch("")
    setOptions([
      { label: "", description: "", file: null, previewUrl: null },
      { label: "", description: "", file: null, previewUrl: null },
    ])
  }

  const handleOptionChange = (idx, field, val) => {
    setOptions((prev) => prev.map((o, i) => (i === idx ? { ...o, [field]: val } : o)))
  }

  const handleOptionFile = (idx, file) => {
    setOptions((prev) =>
      prev.map((o, i) => {
        if (i !== idx) return o
        if (o.previewUrl) URL.revokeObjectURL(o.previewUrl)
        if (!file) return { ...o, file: null, previewUrl: null }
        const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null
        return {
          ...o,
          file,
          previewUrl,
          label: o.label.trim() ? o.label : file.name.replace(/\.[^.]+$/, ""),
        }
      })
    )
  }

  const addOptionRow = () => {
    if (options.length >= 15) return
    setOptions((prev) => [...prev, { label: "", description: "", file: null, previewUrl: null }])
  }

  const removeOptionRow = (idx) => {
    if (options.length <= 2) return
    setOptions((prev) => {
      const target = prev[idx]
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((_, i) => i !== idx)
    })
  }

  const toggleParticipant = (uid) => {
    setSelectedParticipantIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    )
  }

  const selectByDivision = (div) => {
    const ids = users
      .filter((u) => u.division === div && Number(u.id) !== Number(currentUser?.id))
      .map((u) => u.id)
    setSelectedParticipantIds((prev) => Array.from(new Set([...prev, ...ids])))
  }

  const handleCreatePoll = async (e) => {
    e.preventDefault()
    const validOptions = options.filter((o) => o.label.trim() !== "")
    if (!title.trim() || validOptions.length < 2) {
      setErrorMsg("Isi pertanyaan polling dan minimal 2 pilihan.")
      return
    }
    if (audienceType === "selected" && selectedParticipantIds.length === 0) {
      setErrorMsg("Pilih minimal 1 peserta untuk polling terbatas.")
      return
    }

    setCreating(true)
    setErrorMsg("")
    try {
      const fd = new FormData()
      fd.append("title", title.trim())
      if (description.trim()) fd.append("description", description.trim())
      fd.append("allow_multiple", allowMultiple ? "1" : "0")
      fd.append("is_anonymous", isAnonymous ? "1" : "0")
      fd.append("audience_type", audienceType)
      if (audienceType === "selected") {
        fd.append("participant_ids", JSON.stringify(selectedParticipantIds))
      }
      if (closesAt) {
        fd.append("closes_at", closesAt)
      }

      const cleanOptions = validOptions.map((o) => ({
        label: o.label.trim(),
        description: o.description.trim() || null,
      }))
      fd.append("options", JSON.stringify(cleanOptions))

      validOptions.forEach((o, idx) => {
        if (o.file) {
          fd.append(`option_files[${idx}]`, o.file)
        }
      })

      const res = await createPoll(fd)
      const created = res.data.data
      setPolls((prev) => [created, ...prev])
      setDraftChoices((prev) => ({ ...prev, [created.id]: [] }))
      setCreateOpen(false)
      resetCreateForm()
      showToast("Polling berhasil dibuat dan undangan notifikasi telah dikirim.")
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Gagal membuat polling.")
    } finally {
      setCreating(false)
    }
  }

  const toggleChoice = (poll, optionId) => {
    if (!poll.can_vote) return
    setDraftChoices((prev) => {
      const current = prev[poll.id] || []
      if (poll.allow_multiple) {
        const next = current.includes(optionId)
          ? current.filter((id) => id !== optionId)
          : [...current, optionId]
        return { ...prev, [poll.id]: next }
      }
      return { ...prev, [poll.id]: [optionId] }
    })
  }

  const handleVote = async (poll) => {
    const chosen = draftChoices[poll.id] || []
    if (chosen.length === 0) {
      setErrorMsg("Pilih minimal 1 opsi sebelum mengirim suara.")
      return
    }
    setVotingPollId(poll.id)
    setErrorMsg("")
    try {
      const res = await votePoll(poll.id, chosen)
      const updated = res.data.data
      setPolls((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
      setDraftChoices((prev) => ({ ...prev, [updated.id]: updated.my_option_ids || [] }))
      showToast(res.data.message || "Suara Anda berhasil disimpan.")
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Gagal menyimpan suara.")
    } finally {
      setVotingPollId(null)
    }
  }

  const handleClosePoll = async (poll) => {
    if (!window.confirm(`Tutup polling "${poll.title}" sekarang? Hasil akhir akan dikirim ke kotak masuk peserta.`)) return
    setClosingPollId(poll.id)
    setErrorMsg("")
    try {
      const res = await closePoll(poll.id)
      const updated = res.data.data
      setPolls((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
      showToast("Polling ditutup dan notifikasi hasil telah dikirim ke peserta.")
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Gagal menutup polling.")
    } finally {
      setClosingPollId(null)
    }
  }

  const handleDeletePoll = async (poll) => {
    if (!window.confirm(`Hapus polling "${poll.title}" beserta seluruh suaranya?`)) return
    try {
      await deletePoll(poll.id)
      setPolls((prev) => prev.filter((p) => p.id !== poll.id))
      showToast("Polling berhasil dihapus.")
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Gagal menghapus polling.")
    }
  }

  const handleExportPdf = (poll) => {
    setExportingPollId(poll.id)
    setPdfRenderPoll(poll)
  }

  const openOptionMediaPreview = (opt) => {
    const resolved = resolveMediaUrl(opt.media_url)
    if (opt.media_type === "image") {
      setLightboxUrl(resolved)
    } else {
      setPreviewMedia({
        label: opt.label,
        name: opt.media_original_name || opt.label,
        type: opt.media_type,
        url: resolved,
      })
    }
  }

  return (
    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#202B28] tracking-tight">Polling Tim & Polling Media</h1>
          <p className="text-xs text-[#5A6863] mt-1">
            Buat jajak pendapat keputusan kantor, voting desain/dokumen dengan pratinjau media, dan unduh rekap hasil dalam format PDF.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-4 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Buat Polling Baru
          </button>
        )}
      </div>

      {/* Feedback */}
      {toastMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-[#E6F0EA] border border-[#A7C4B2] text-xs font-medium text-[#1F4D3A] flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4" /> {toastMsg}
          </span>
          <button type="button" onClick={() => setToastMsg("")} className="font-bold">
            ×
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#B42318] flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg("")} className="font-bold">
            ×
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white border border-[#E5E1D6] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {[
            { id: "all", label: "Semua Polling" },
            { id: "open", label: "Aktif" },
            { id: "closed", label: "Ditutup" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === tab.id
                  ? "bg-[#1F4D3A] text-white"
                  : "text-[#5A6863] hover:bg-[#F7F5EF]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[#7B8984] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul polling..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E5E1D6] bg-[#FAF9F5] focus:bg-white focus:border-[#1F4D3A] text-xs focus:outline-none"
          />
        </div>
      </div>

      {/* Polls List */}
      {loading ? (
        <div className="py-20 flex items-center justify-center">
          <SelaLoader size={64} variant="light" mode="loader" label="Memuat polling tim..." />
        </div>
      ) : polls.length === 0 ? (
        <div className="bg-white border border-dashed border-[#CFC9BA] rounded-xl py-16 px-6 text-center">
          <BarChart2 className="w-10 h-10 text-[#CFC9BA] mx-auto mb-3" />
          <p className="text-sm font-semibold text-[#202B28]">Belum ada polling</p>
          <p className="text-xs text-[#5A6863] mt-1 max-w-md mx-auto">
            Mulai buat polling pertanyaan outing, pemilihan jadwal, atau voting desain/dokumen dengan media pratinjau.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {polls.map((poll) => {
            const selectedIds = draftChoices[poll.id] || []
            const isChanged =
              selectedIds.length !== (poll.my_option_ids || []).length ||
              selectedIds.some((id) => !(poll.my_option_ids || []).includes(id))

            return (
              <article
                key={poll.id}
                className="bg-white border border-[#E5E1D6] rounded-2xl overflow-hidden shadow-xs"
              >
                {/* Poll Card Header */}
                <div className="px-5 py-4 border-b border-[#EFECE3] flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          poll.status === "open"
                            ? "bg-[#E6F0EA] text-[#1F4D3A]"
                            : "bg-[#EFECE3] text-[#5A6863]"
                        }`}
                      >
                        {poll.status === "open" ? "Aktif" : "Ditutup"}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF9F5] border border-[#E5E1D6] text-[11px] text-[#5A6863]">
                        {poll.audience_type === "selected" ? (
                          <>
                            <Lock className="w-3 h-3 text-[#9A3412]" /> {poll.invited_count} Peserta Terpilih
                          </>
                        ) : (
                          <>
                            <Globe className="w-3 h-3 text-[#1F4D3A]" /> Semua Tim ({poll.invited_count})
                          </>
                        )}
                      </span>
                      {poll.allow_multiple && (
                        <span className="px-2 py-0.5 rounded-full bg-[#EEF4FE] text-[#1E40AF] text-[11px] font-medium">
                          Multi-pilihan
                        </span>
                      )}
                      {poll.is_anonymous && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FDF0E8] text-[#9A3412] text-[11px] font-medium">
                          Anonim
                        </span>
                      )}
                    </div>

                    <h2 className="text-base font-semibold text-[#202B28] leading-snug">{poll.title}</h2>
                    {poll.description && (
                      <p className="text-xs text-[#5A6863] leading-relaxed">{poll.description}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#7B8984] pt-0.5">
                      <span>Oleh: <strong className="text-[#202B28]">{poll.user?.name || "-"}</strong></span>
                      <span>Dibuat: {formatDateTime(poll.created_at)}</span>
                      {poll.closes_at && (
                        <span className="inline-flex items-center gap-1 text-[#9A3412]">
                          <Clock className="w-3 h-3" /> Batas: {formatDateTime(poll.closes_at)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Participation Meter */}
                  <div className="bg-[#FAF9F5] border border-[#E5E1D6] rounded-xl px-3.5 py-2.5 min-w-[165px]">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#202B28]">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#1F4D3A]" /> Partisipasi
                      </span>
                      <span>{poll.participation_rate}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#E5E1D6] mt-1.5 overflow-hidden">
                      <div
                        className="h-full bg-[#1F4D3A] rounded-full transition-all"
                        style={{ width: `${Math.min(100, poll.participation_rate || 0)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#5A6863] mt-1">
                      {poll.total_voters} / {poll.invited_count} peserta ({poll.total_votes} suara)
                    </p>
                  </div>
                </div>

                {/* Options Grid / List */}
                <div className="p-5 space-y-3">
                  {(poll.options || []).map((opt) => {
                    const checked = selectedIds.includes(opt.id)
                    const isMySavedVote = (poll.my_option_ids || []).includes(opt.id)
                    const mediaResolved = opt.media_url ? resolveMediaUrl(opt.media_url) : null

                    return (
                      <div
                        key={opt.id}
                        onClick={() => poll.can_vote && toggleChoice(poll, opt.id)}
                        className={`rounded-xl border p-3.5 transition-all ${
                          poll.can_vote ? "cursor-pointer" : ""
                        } ${
                          checked
                            ? "border-[#1F4D3A] bg-[#E6F0EA]/45 ring-1 ring-[#1F4D3A]/20"
                            : "border-[#E5E1D6] bg-white hover:border-[#A7C4B2]"
                        }`}
                      >
                        <div className="flex flex-wrap sm:flex-nowrap items-start gap-3">
                          {/* Selector indicator */}
                          <div className="pt-0.5 flex-shrink-0">
                            <div
                              className={`w-5 h-5 flex items-center justify-center border-2 transition-colors ${
                                poll.allow_multiple ? "rounded-md" : "rounded-full"
                              } ${
                                checked
                                  ? "border-[#1F4D3A] bg-[#1F4D3A] text-white"
                                  : "border-[#CFC9BA] bg-white"
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" strokeWidth={3} />}
                            </div>
                          </div>

                          {/* Optional Media Thumbnail / Doc Card */}
                          {mediaResolved && (
                            <div
                              onClick={(e) => {
                                e.stopPropagation()
                                openOptionMediaPreview(opt)
                              }}
                              className="flex-shrink-0 group relative"
                            >
                              {opt.media_type === "image" ? (
                                <div className="w-24 h-20 rounded-lg overflow-hidden border border-[#E5E1D6] bg-[#FAF9F5] relative cursor-zoom-in">
                                  <img
                                    src={mediaResolved}
                                    alt={opt.label}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                  />
                                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/65 text-white text-[10px] font-medium inline-flex items-center gap-0.5">
                                    <Eye className="w-2.5 h-2.5" /> Lihat
                                  </span>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className="px-3 py-2 rounded-lg border border-[#CFC9BA] bg-[#FAF9F5] hover:bg-[#E6F0EA] text-left flex items-center gap-2 max-w-[200px]"
                                >
                                  <FileText className="w-5 h-5 text-[#1F4D3A] flex-shrink-0" />
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-semibold text-[#202B28] truncate">
                                      {opt.media_original_name || "Dokumen Opsi"}
                                    </p>
                                    <span className="text-[10px] text-[#1F4D3A] font-semibold inline-flex items-center gap-0.5">
                                      <Eye className="w-2.5 h-2.5" /> Pratinjau
                                    </span>
                                  </div>
                                </button>
                              )}
                            </div>
                          )}

                          {/* Option Label + Progress Bar */}
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-sm font-semibold text-[#202B28]">{opt.label}</p>
                                  {opt.is_winner && poll.total_votes > 0 && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold">
                                      <Trophy className="w-3 h-3" /> Teratas
                                    </span>
                                  )}
                                  {isMySavedVote && (
                                    <span className="px-2 py-0.5 rounded-full bg-[#E6F0EA] text-[#1F4D3A] text-[10px] font-semibold">
                                      Pilihan Anda
                                    </span>
                                  )}
                                </div>
                                {opt.description && (
                                  <p className="text-xs text-[#5A6863] mt-0.5">{opt.description}</p>
                                )}
                              </div>

                              <div className="text-right flex-shrink-0">
                                <span className="text-sm font-bold text-[#1F4D3A]">{opt.percentage}%</span>
                                <p className="text-[11px] text-[#7B8984]">{opt.votes_count} suara</p>
                              </div>
                            </div>

                            <div className="w-full h-2 rounded-full bg-[#EFECE3] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  opt.is_winner && poll.total_votes > 0 ? "bg-[#1F4D3A]" : "bg-[#7DA6F7]"
                                }`}
                                style={{ width: `${Math.min(100, opt.percentage || 0)}%` }}
                              />
                            </div>

                            {/* Voter Names (Non-anonymous) */}
                            {!poll.is_anonymous && opt.voters && opt.voters.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1 pt-1">
                                {opt.voters.slice(0, 8).map((v) => (
                                  <span
                                    key={v.id}
                                    className="px-2 py-0.5 rounded-full bg-[#FAF9F5] border border-[#E5E1D6] text-[10px] font-medium text-[#5A6863]"
                                  >
                                    {v.name}
                                  </span>
                                ))}
                                {opt.voters.length > 8 && (
                                  <span className="text-[10px] font-semibold text-[#7B8984] px-1">
                                    +{opt.voters.length - 8} lainnya
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Poll Card Footer Actions */}
                <div className="px-5 py-3.5 bg-[#FAF9F5] border-t border-[#EFECE3] flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    {poll.can_vote && (
                      <button
                        type="button"
                        onClick={() => handleVote(poll)}
                        disabled={votingPollId === poll.id || selectedIds.length === 0 || (!isChanged && poll.has_voted)}
                        className="px-4 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
                      >
                        {votingPollId === poll.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        {poll.has_voted ? "Perbarui Pilihan" : "Kirim Pilihan"}
                      </button>
                    )}
                    {!poll.can_vote && poll.status === "closed" && (
                      <span className="text-xs font-medium text-[#5A6863]">
                        Polling ditutup pada {formatDateTime(poll.closed_at || poll.closes_at)}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportPdf(poll)}
                      disabled={exportingPollId === poll.id}
                      className="px-3 py-1.5 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-xs font-semibold text-[#202B28] inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {exportingPollId === poll.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1F4D3A]" />
                      ) : (
                        <Download className="w-3.5 h-3.5 text-[#1F4D3A]" />
                      )}
                      Unduh Hasil PDF
                    </button>

                    {poll.can_manage && poll.status === "open" && (
                      <button
                        type="button"
                        onClick={() => handleClosePoll(poll)}
                        disabled={closingPollId === poll.id}
                        className="px-3 py-1.5 rounded-lg border border-[#E8C2B0] bg-[#FDF0E8] hover:bg-[#F7B896] text-xs font-semibold text-[#9A3412] inline-flex items-center gap-1.5"
                      >
                        {closingPollId === poll.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ShieldAlert className="w-3.5 h-3.5" />
                        )}
                        Tutup Polling
                      </button>
                    )}

                    {poll.can_manage && (
                      <button
                        type="button"
                        onClick={() => handleDeletePoll(poll)}
                        title="Hapus polling"
                        className="p-1.5 rounded-lg border border-[#E5E1D6] bg-white hover:bg-[#FEF2F2] text-[#7B8984] hover:text-[#B42318]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Create Poll Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePoll}
            className="bg-white border border-[#E5E1D6] rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-[#E5E1D6] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#202B28]">Buat Polling Baru</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 rounded-md text-[#7B8984] hover:text-[#202B28]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#202B28] mb-1">
                  Pertanyaan / Judul Polling *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Tahun 2027 mau outing ke mana? atau Pilih desain seragam baru"
                  className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-sm focus:outline-none focus:border-[#1F4D3A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#202B28] mb-1">
                  Deskripsi / Konteks (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Jelaskan detail pilihan, budget, atau instruksi voting..."
                  className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-xs focus:outline-none focus:border-[#1F4D3A]"
                />
              </div>

              {/* Pengaturan Polling */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#FAF9F5] p-3.5 rounded-xl border border-[#E5E1D6]">
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-[#202B28] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowMultiple}
                      onChange={(e) => setAllowMultiple(e.target.checked)}
                      className="rounded border-[#CFC9BA] text-[#1F4D3A] focus:ring-[#1F4D3A]"
                    />
                    Boleh pilih lebih dari 1 opsi
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-[#202B28] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isAnonymous}
                      onChange={(e) => setIsAnonymous(e.target.checked)}
                      className="rounded border-[#CFC9BA] text-[#1F4D3A] focus:ring-[#1F4D3A]"
                    />
                    Polling anonim (sembunyikan nama pemilih)
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#202B28] mb-1">
                    Batas Waktu Tutup (Opsional)
                  </label>
                  <input
                    type="datetime-local"
                    value={closesAt}
                    onChange={(e) => setClosesAt(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs focus:outline-none focus:border-[#1F4D3A]"
                  />
                </div>
              </div>

              {/* Pilihan Opsi + Upload Media */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#202B28]">
                    Pilihan Jawaban & Media (Gambar / Dokumen Opsional) *
                  </label>
                  <span className="text-[11px] text-[#7B8984]">{options.length}/15 opsi</span>
                </div>

                <div className="space-y-2.5">
                  {options.map((opt, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-[#E5E1D6] bg-[#FAF9F5] space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#1F4D3A] text-white text-[11px] font-bold flex items-center justify-center flex-shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          required={idx < 2}
                          value={opt.label}
                          onChange={(e) => handleOptionChange(idx, "label", e.target.value)}
                          placeholder={`Pilihan ${idx + 1}...`}
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs font-medium focus:outline-none focus:border-[#1F4D3A]"
                        />
                        {options.length > 2 && (
                          <button
                            type="button"
                            onClick={() => removeOptionRow(idx)}
                            className="p-1.5 rounded-md text-[#7B8984] hover:text-[#B42318]"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pl-7">
                        <input
                          type="text"
                          value={opt.description}
                          onChange={(e) => handleOptionChange(idx, "description", e.target.value)}
                          placeholder="Catatan singkat opsi (opsional)..."
                          className="flex-1 min-w-[160px] px-2.5 py-1 rounded-md border border-[#E5E1D6] bg-white text-[11px] focus:outline-none focus:border-[#1F4D3A]"
                        />

                        {opt.file ? (
                          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-white border border-[#A7C4B2] text-[11px]">
                            {opt.previewUrl ? (
                              <img
                                src={opt.previewUrl}
                                alt="Preview"
                                className="w-5 h-5 rounded object-cover"
                              />
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-[#1F4D3A]" />
                            )}
                            <span className="max-w-[130px] truncate font-medium text-[#202B28]">
                              {opt.file.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOptionFile(idx, null)}
                              className="text-[#B42318]"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#CFC9BA] bg-white hover:bg-[#E6F0EA] text-[11px] font-semibold text-[#1F4D3A] cursor-pointer">
                            <Upload className="w-3 h-3" /> Lampirkan Gambar / PDF
                            <input
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                              onChange={(e) => handleOptionFile(idx, e.target.files?.[0] || null)}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {options.length < 15 && (
                  <button
                    type="button"
                    onClick={addOptionRow}
                    className="px-3 py-1.5 rounded-lg border border-dashed border-[#1F4D3A] text-xs font-semibold text-[#1F4D3A] hover:bg-[#E6F0EA]/60 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Pilihan
                  </button>
                )}
              </div>

              {/* Peserta Polling */}
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-[#202B28]">
                  Peserta Polling (Menerima Undangan & Notifikasi Hasil)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAudienceType("all")}
                    className={`p-2.5 rounded-lg border text-left ${
                      audienceType === "all"
                        ? "border-[#1F4D3A] bg-[#E6F0EA]/60"
                        : "border-[#E5E1D6] bg-white"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#202B28]">
                      <Globe className="w-3.5 h-3.5 text-[#1F4D3A]" /> Semua Pengguna
                    </div>
                    <p className="text-[11px] text-[#5A6863] mt-0.5">Seluruh karyawan dapat ikut voting.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudienceType("selected")}
                    className={`p-2.5 rounded-lg border text-left ${
                      audienceType === "selected"
                        ? "border-[#1F4D3A] bg-[#E6F0EA]/60"
                        : "border-[#E5E1D6] bg-white"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#202B28]">
                      <Lock className="w-3.5 h-3.5 text-[#1F4D3A]" /> Peserta Tertentu
                    </div>
                    <p className="text-[11px] text-[#5A6863] mt-0.5">Hanya orang terpilih yang diundang.</p>
                  </button>
                </div>

                {audienceType === "selected" && (
                  <div className="border border-[#E5E1D6] rounded-xl bg-[#FAF9F5] p-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[#5A6863]">Pilih cepat divisi:</span>
                      {divisions.map((div) => (
                        <button
                          key={div}
                          type="button"
                          onClick={() => selectByDivision(div)}
                          className="px-2 py-0.5 rounded-full bg-white border border-[#CFC9BA] hover:border-[#1F4D3A] text-[10px] font-medium text-[#202B28]"
                        >
                          + {div}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-[#7B8984] absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={participantSearch}
                          onChange={(e) => setParticipantSearch(e.target.value)}
                          placeholder="Cari peserta..."
                          className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-[#E5E1D6] rounded-md focus:outline-none focus:border-[#1F4D3A]"
                        />
                      </div>
                      <span className="text-[11px] font-semibold text-[#1F4D3A]">
                        {selectedParticipantIds.length} dipilih
                      </span>
                    </div>

                    <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1 bg-white p-2 rounded-lg border border-[#E5E1D6]">
                      {filteredUsers.map((u) => {
                        const active = selectedParticipantIds.includes(u.id)
                        return (
                          <label
                            key={u.id}
                            className={`flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer text-xs ${
                              active ? "bg-[#E6F0EA]/70" : "hover:bg-[#FAF9F5]"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() => toggleParticipant(u.id)}
                              className="rounded border-[#CFC9BA] text-[#1F4D3A] focus:ring-[#1F4D3A]"
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-[#202B28] truncate">{u.name}</p>
                              <p className="text-[10px] text-[#7B8984] truncate">{u.division || u.role}</p>
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-[#E5E1D6] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#E5E1D6] text-xs font-semibold text-[#5A6863] hover:bg-[#FAF9F5]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Publikasikan Polling
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Media Preview Modal untuk PDF/Dokumen pada opsi polling */}
      {previewMedia && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setPreviewMedia(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-[#E5E1D6] w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 border-b border-[#E5E1D6] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#202B28] truncate">{previewMedia.label}</p>
                <p className="text-[11px] text-[#7B8984] truncate">{previewMedia.name}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewMedia.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-[#1F4D3A] text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Buka / Unduh
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewMedia(null)}
                  className="p-1.5 rounded-lg text-[#5A6863] hover:bg-[#FAF9F5]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-[#FAF9F5] overflow-auto">
              {previewMedia.type === "pdf" ? (
                <iframe src={previewMedia.url} title={previewMedia.label} className="w-full h-[72vh] border-0" />
              ) : (
                <div className="py-16 px-6 text-center space-y-2">
                  <FileText className="w-10 h-10 text-[#1F4D3A] mx-auto" />
                  <p className="text-sm font-semibold text-[#202B28]">{previewMedia.name}</p>
                  <p className="text-xs text-[#5A6863]">Klik tombol "Buka / Unduh" di kanan atas untuk meninjau dokumen ini.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ImageLightbox imageUrl={lightboxUrl} onClose={() => setLightboxUrl(null)} />

      {/* Offscreen A4 PDF Report Container */}
      {pdfRenderPoll && (
        <div style={{ position: "fixed", left: "-10000px", top: 0, width: "794px", zIndex: -1 }}>
          <div
            ref={pdfContainerRef}
            style={{
              width: "794px",
              backgroundColor: "#FFFFFF",
              color: "#202B28",
              padding: "40px 44px",
              fontFamily: "Manrope, Inter, Arial, sans-serif",
            }}
          >
            {/* Header Laporan */}
            <div style={{ borderBottom: "2px solid #1F4D3A", paddingBottom: "14px", marginBottom: "20px", display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
              <div>
                <div style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#1F4D3A" }}>
                  SELA · LAPORAN HASIL POLLING TIM
                </div>
                <h1 style={{ fontSize: "20px", fontWeight: 700, margin: "6px 0 0 0", color: "#202B28" }}>
                  {pdfRenderPoll.title}
                </h1>
              </div>
              <div style={{ textAlign: "right", fontSize: "11px", color: "#5A6863" }}>
                <div>Status: <strong>{pdfRenderPoll.status === "open" ? "Aktif" : "Ditutup"}</strong></div>
                <div>Dicetak: {formatDateTime(new Date().toISOString())}</div>
              </div>
            </div>

            {pdfRenderPoll.description && (
              <p style={{ fontSize: "12px", color: "#5A6863", marginBottom: "18px", lineHeight: 1.6 }}>
                {pdfRenderPoll.description}
              </p>
            )}

            {/* KPI Ringkasan */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "10px", marginBottom: "22px" }}>
              {[
                { label: "Total Suara", val: String(pdfRenderPoll.total_votes || 0) },
                { label: "Pemilih Hadir", val: `${pdfRenderPoll.total_voters} / ${pdfRenderPoll.invited_count}` },
                { label: "Partisipasi", val: `${pdfRenderPoll.participation_rate}%` },
                { label: "Sifat Polling", val: pdfRenderPoll.is_anonymous ? "Anonim" : "Terbuka" },
              ].map((card) => (
                <div
                  key={card.label}
                  style={{ border: "1px solid #E5E1D6", borderRadius: "10px", padding: "10px 12px", backgroundColor: "#FAF9F5" }}
                >
                  <div style={{ fontSize: "10px", color: "#7B8984", textTransform: "uppercase", fontWeight: 600 }}>
                    {card.label}
                  </div>
                  <div style={{ fontSize: "16px", fontWeight: 700, color: "#1F4D3A", marginTop: "4px" }}>
                    {card.val}
                  </div>
                </div>
              ))}
            </div>

            {/* Rincian Hasil Per Opsi */}
            <div style={{ fontSize: "12px", fontWeight: 700, color: "#202B28", marginBottom: "10px", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Rekapitulasi Perolehan Suara
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {[...(pdfRenderPoll.options || [])]
                .sort((a, b) => b.votes_count - a.votes_count)
                .map((opt, idx) => (
                  <div
                    key={opt.id}
                    style={{
                      border: opt.is_winner && pdfRenderPoll.total_votes > 0 ? "1.5px solid #1F4D3A" : "1px solid #E5E1D6",
                      borderRadius: "10px",
                      padding: "12px 14px",
                      backgroundColor: opt.is_winner && pdfRenderPoll.total_votes > 0 ? "#F2F7F4" : "#FFFFFF",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px" }}>
                      <div style={{ display: "flex", alignItems: "flex-start", gap: "10px", flex: 1 }}>
                        {opt.media_url && opt.media_type === "image" && (
                          <img
                            src={resolveMediaUrl(opt.media_url)}
                            alt={opt.label}
                            style={{ width: "68px", height: "52px", objectFit: "cover", borderRadius: "6px", border: "1px solid #E5E1D6" }}
                          />
                        )}
                        <div>
                          <div style={{ fontSize: "13px", fontWeight: 700, color: "#202B28" }}>
                            #{idx + 1}. {opt.label}
                            {opt.is_winner && pdfRenderPoll.total_votes > 0 ? " (PILIHAN TERATAS)" : ""}
                          </div>
                          {opt.description && (
                            <div style={{ fontSize: "11px", color: "#5A6863", marginTop: "2px" }}>
                              {opt.description}
                            </div>
                          )}
                          {opt.media_original_name && opt.media_type !== "image" && (
                            <div style={{ fontSize: "10px", color: "#1F4D3A", marginTop: "3px" }}>
                              Lampiran: {opt.media_original_name}
                            </div>
                          )}
                        </div>
                      </div>
                      <div style={{ textAlign: "right", minWidth: "74px" }}>
                        <div style={{ fontSize: "15px", fontWeight: 700, color: "#1F4D3A" }}>{opt.percentage}%</div>
                        <div style={{ fontSize: "11px", color: "#5A6863" }}>{opt.votes_count} suara</div>
                      </div>
                    </div>

                    <div style={{ width: "100%", height: "7px", backgroundColor: "#E5E1D6", borderRadius: "999px", overflow: "hidden", marginTop: "8px" }}>
                      <div
                        style={{
                          width: `${Math.min(100, opt.percentage || 0)}%`,
                          height: "100%",
                          backgroundColor: opt.is_winner && pdfRenderPoll.total_votes > 0 ? "#1F4D3A" : "#7DA6F7",
                        }}
                      />
                    </div>

                    {!pdfRenderPoll.is_anonymous && opt.voters && opt.voters.length > 0 && (
                      <div style={{ fontSize: "10px", color: "#5A6863", marginTop: "7px", lineHeight: 1.5 }}>
                        <strong>Pemilih:</strong> {opt.voters.map((v) => v.name).join(", ")}
                      </div>
                    )}
                  </div>
                ))}
            </div>

            {/* Footer */}
            <div style={{ marginTop: "24px", paddingTop: "12px", borderTop: "1px solid #E5E1D6", display: "flex", justifyContent: "space-between", fontSize: "10px", color: "#7B8984" }}>
              <span>Dibuat oleh: {pdfRenderPoll.user?.name || "-"} ({formatDateTime(pdfRenderPoll.created_at)})</span>
              <span>Sela · A calmer way to work.</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
