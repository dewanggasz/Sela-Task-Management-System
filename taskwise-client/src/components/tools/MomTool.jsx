import { useState, useEffect, useCallback, useRef } from "react"
import {
  getMeetingNotes,
  createMeetingNote,
  updateMeetingNote,
  deleteMeetingNote,
  getMomLetterheads,
  uploadMomEvidence,
  deleteMomEvidence,
  getMomAiModels,
  generateMomWithAi,
  createTask,
  resolveMediaUrl,
} from "../../services/api"
import MomA4Preview, { MOM_THEMES, MOM_FONTS, hexToRgb, rgbToHex, resolveMomTheme } from "./MomA4Preview"
import MomLetterheadModal from "./MomLetterheadModal"
import { exportMomToPdf } from "../../utils/exportMomPdf"
import {
  FileText,
  Plus,
  Save,
  Trash2,
  CheckCircle2,
  ArrowRightCircle,
  Copy,
  Loader2,
  Calendar,
  Sparkles,
  Printer,
  Download,
  Eye,
  Pencil,
  Upload,
  Image as ImageIcon,
  X,
  FileImage,
  Wand2,
  RefreshCw,
  Palette,
  Type,
} from "lucide-react"

const MOM_DRAFT_KEY = "sela_mom_autosave_draft_v1"

const loadSavedDraft = () => {
  try {
    const raw = localStorage.getItem(MOM_DRAFT_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

const normalizeTopicsList = (rawTopics) => {
  if (!Array.isArray(rawTopics) || rawTopics.length === 0) return [createEmptyTopic()]
  return rawTopics.map((t, idx) => ({
    id: t?.id || `topic-norm-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    topic: t?.topic ?? t?.title ?? "",
    points: Array.isArray(t?.points) && t.points.length > 0 ? t.points : [""],
  }))
}

const normalizeActionItemsList = (rawItems) => {
  if (!Array.isArray(rawItems)) return []
  return rawItems.map((it, idx) => ({
    id: it?.id || `action-norm-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    text: it?.text ?? it?.task ?? "",
    assignee_id: it?.assignee_id ?? null,
    pic_name: it?.pic_name ?? it?.pic ?? null,
    due_date: it?.due_date ?? it?.due ?? null,
    converted_task_id: it?.converted_task_id ?? null,
  }))
}

const createEmptyTopic = () => ({
  id: `topic-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  topic: "",
  points: [""],
})

export default function MomTool({ users = [], projects = [], currentUser, onTaskCreated }) {
  const [notes, setNotes] = useState([])
  const [letterheads, setLetterheads] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [convertingId, setConvertingId] = useState(null)
  const [uploadingEvidence, setUploadingEvidence] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [feedback, setFeedback] = useState("")
  const [errorMsg, setErrorMsg] = useState("")

  // Sub-view & Modals
  const [viewMode, setViewMode] = useState("editor") // editor | preview
  const [showAiPanel, setShowAiPanel] = useState(false)
  const [showAdvancedAi, setShowAdvancedAi] = useState(false)
  const [showLetterheadModal, setShowLetterheadModal] = useState(false)
  const [showRgbPicker, setShowRgbPicker] = useState(false)

  // Asisten AI state
  const [aiStatus, setAiStatus] = useState({ checked: false, available: false, models: [], default_model: "auto" })
  const [aiModel, setAiModel] = useState("")
  const [rawNotes, setRawNotes] = useState("")
  const [generatingAi, setGeneratingAi] = useState(false)

  // Active MoM form state
  const [activeId, setActiveId] = useState(null)
  const [title, setTitle] = useState("")
  const [meetingDate, setMeetingDate] = useState(new Date().toISOString().slice(0, 10))
  const [meetingTime, setMeetingTime] = useState("10:00 WIB")
  const [location, setLocation] = useState("Zoom")
  const [infoHeaderLabel, setInfoHeaderLabel] = useState("Informasi Rapat")
  const [projectId, setProjectId] = useState("")
  const [theme, setTheme] = useState("forest")
  const [fontFamily, setFontFamily] = useState("manrope")
  const [letterheadId, setLetterheadId] = useState("")
  const [showActionItemsInPdf, setShowActionItemsInPdf] = useState(true)
  const [attendees, setAttendees] = useState([])
  const [newAttendeeName, setNewAttendeeName] = useState("")
  const [summary, setSummary] = useState("")
  const [topics, setTopics] = useState([createEmptyTopic()])
  const [actionItems, setActionItems] = useState([])
  const [evidenceImages, setEvidenceImages] = useState([])

  // Quick action item inputs
  const [newActionText, setNewActionText] = useState("")
  const [newActionAssignee, setNewActionAssignee] = useState("")
  const [newActionDue, setNewActionDue] = useState("")
  const [evidenceCaption, setEvidenceCaption] = useState("")
  const [replacingEvidenceId, setReplacingEvidenceId] = useState(null)
  const [draftSavedAt, setDraftSavedAt] = useState(null)
  const evidenceFileRef = useRef(null)
  const replaceEvidenceFileRef = useRef(null)
  const titleInputRef = useRef(null)
  const hydratedRef = useRef(false)

  const selectNote = useCallback((n, defaultLhId = "") => {
    setActiveId(n.id)
    setTitle(n.title || "")
    setMeetingDate(n.meeting_date || new Date().toISOString().slice(0, 10))
    setMeetingTime(n.meeting_time || "")
    setLocation(n.location || "")
    setInfoHeaderLabel(n.info_header_label || "Informasi Rapat")
    setProjectId(n.project_id ? String(n.project_id) : "")
    setTheme(n.theme || "forest")
    setFontFamily(n.font_family || "manrope")
    setLetterheadId(n.letterhead_id ? String(n.letterhead_id) : defaultLhId)
    setShowActionItemsInPdf(n.show_action_items_in_pdf !== false)
    setAttendees(Array.isArray(n.attendees) ? n.attendees : [])
    setSummary(n.summary || "")
    setTopics(normalizeTopicsList(n.topics))
    setActionItems(normalizeActionItemsList(n.action_items))
    setEvidenceImages(Array.isArray(n.evidence_images) ? n.evidence_images : [])
    setFeedback("")
    setErrorMsg("")
  }, [])

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [nRes, lhRes] = await Promise.all([getMeetingNotes(), getMomLetterheads()])
      const list = nRes.data.data || []
      const lhList = lhRes.data.data || []
      setNotes(list)
      setLetterheads(lhList)
      const defLh = lhList.find((x) => x.is_default) || lhList[0]
      const defLhId = defLh ? String(defLh.id) : ""

      // Pulihkan draft yang belum sempat disimpan jika halaman sempat ter-refresh
      const draft = loadSavedDraft()
      const hasDraftContent =
        draft &&
        (draft.title?.trim() ||
          draft.summary?.trim() ||
          draft.rawNotes?.trim() ||
          (draft.attendees || []).length > 0 ||
          (draft.topics || []).some((t) => t.topic?.trim() || (t.points || []).some((p) => p?.trim())) ||
          (draft.actionItems || []).length > 0)

      if (hasDraftContent) {
        setActiveId(draft.activeId ?? null)
        setTitle(draft.title || "")
        setMeetingDate(draft.meetingDate || new Date().toISOString().slice(0, 10))
        setMeetingTime(draft.meetingTime || "10:00 WIB")
        setLocation(draft.location || "Zoom")
        setInfoHeaderLabel(draft.infoHeaderLabel || "Informasi Rapat")
        setProjectId(draft.projectId || "")
        setTheme(draft.theme || "forest")
        setFontFamily(draft.fontFamily || "manrope")
        setLetterheadId(draft.letterheadId || defLhId)
        setShowActionItemsInPdf(draft.showActionItemsInPdf !== false)
        setAttendees(Array.isArray(draft.attendees) ? draft.attendees : [])
        setSummary(draft.summary || "")
        setTopics(normalizeTopicsList(draft.topics))
        setActionItems(normalizeActionItemsList(draft.actionItems))
        setRawNotes(draft.rawNotes || "")
        if (draft.activeId) {
          const matchingServer = list.find((item) => item.id === draft.activeId)
          if (matchingServer) setEvidenceImages(matchingServer.evidence_images || [])
        }
        setDraftSavedAt(draft.savedAt || new Date().toISOString())
        setFeedback("Draft ketikan terakhir Anda berhasil dipulihkan otomatis.")
      } else if (list.length > 0 && !activeId) {
        selectNote(list[0], defLhId)
      } else if (!activeId && defLhId) {
        setLetterheadId(defLhId)
      }
    } finally {
      hydratedRef.current = true
      setLoading(false)
    }
  }, [activeId, selectNote])

  useEffect(() => {
    loadAll()
  }, [])

  // Auto-save draft ke localStorage setiap kali pengguna mengetik (anti-hilang saat ter-refresh!)
  useEffect(() => {
    if (!hydratedRef.current) return
    const timer = setTimeout(() => {
      const hasContent =
        title.trim() ||
        summary.trim() ||
        rawNotes.trim() ||
        attendees.length > 0 ||
        topics.some((t) => (t.topic || "").trim() || (t.points || []).some((p) => (p || "").trim())) ||
        actionItems.length > 0

      if (!hasContent) {
        localStorage.removeItem(MOM_DRAFT_KEY)
        setDraftSavedAt(null)
        return
      }

      const nowIso = new Date().toISOString()
      localStorage.setItem(
        MOM_DRAFT_KEY,
        JSON.stringify({
          activeId,
          title,
          meetingDate,
          meetingTime,
          location,
          infoHeaderLabel,
          projectId,
          theme,
          fontFamily,
          letterheadId,
          showActionItemsInPdf,
          attendees,
          summary,
          topics,
          actionItems,
          rawNotes,
          savedAt: nowIso,
        })
      )
      setDraftSavedAt(nowIso)
    }, 350)
    return () => clearTimeout(timer)
  }, [
    activeId,
    title,
    meetingDate,
    meetingTime,
    location,
    infoHeaderLabel,
    projectId,
    theme,
    fontFamily,
    letterheadId,
    showActionItemsInPdf,
    attendees,
    summary,
    topics,
    actionItems,
    rawNotes,
  ])

  const refreshLetterheads = async () => {
    const res = await getMomLetterheads()
    const lhList = res.data.data || []
    setLetterheads(lhList)
    if (!letterheadId && lhList.length > 0) {
      const defLh = lhList.find((x) => x.is_default) || lhList[0]
      setLetterheadId(String(defLh.id))
    }
  }

  // Cek ketersediaan Asisten AI hanya saat panel dibuka
  useEffect(() => {
    if (!showAiPanel || aiStatus.checked) return
    getMomAiModels()
      .then((res) => {
        const d = res.data
        const defModel = d.default_model || "auto"
        const uniqueModels = Array.from(new Set([defModel, ...(d.models || [])].filter(Boolean)))
        setAiStatus({ checked: true, ...d, models: uniqueModels })
        setAiModel(defModel)
      })
      .catch(() => {
        setAiStatus({ checked: true, available: false, models: [], default_model: "auto" })
      })
  }, [showAiPanel, aiStatus.checked])

  const handleNewMom = () => {
    const hasUnsavedText =
      !activeId &&
      (title.trim() ||
        topics.some((t) => (t.topic || "").trim() || (t.points || []).some((p) => (p || "").trim())) ||
        attendees.length > 0)
    if (hasUnsavedText && !window.confirm("Kosongkan lembar MoM saat ini dan mulai dokumen baru?")) {
      return
    }
    const defLh = letterheads.find((x) => x.is_default) || letterheads[0]
    localStorage.removeItem(MOM_DRAFT_KEY)
    setDraftSavedAt(null)
    setActiveId(null)
    setTitle("")
    setMeetingDate(new Date().toISOString().slice(0, 10))
    setMeetingTime("10:00 WIB")
    setLocation("Zoom")
    setInfoHeaderLabel("Informasi Rapat")
    setProjectId("")
    setTheme("forest")
    setFontFamily("manrope")
    setLetterheadId(defLh ? String(defLh.id) : "")
    setShowActionItemsInPdf(true)
    setAttendees([])
    setSummary("")
    setTopics([createEmptyTopic()])
    setActionItems([])
    setEvidenceImages([])
    setRawNotes("")
    setViewMode("editor")
    setErrorMsg("")
    setFeedback("Lembar MoM baru siap diisi. Mulailah dari Judul MoM atau gunakan Asisten AI.")
    setTimeout(() => {
      titleInputRef.current?.focus()
      titleInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    }, 60)
  }

  const buildPayload = () => ({
    title: title.trim() || `MoM Rapat ${meetingDate}`,
    meeting_date: meetingDate || null,
    meeting_time: meetingTime.trim() || null,
    location: location.trim() || null,
    info_header_label: infoHeaderLabel.trim() || "Informasi Rapat",
    project_id: projectId ? Number(projectId) : null,
    theme,
    font_family: fontFamily,
    letterhead_id: letterheadId ? Number(letterheadId) : null,
    show_action_items_in_pdf: showActionItemsInPdf,
    attendees,
    summary,
    topics: topics
      .map((t) => ({
        ...t,
        topic: (t.topic || "").trim(),
        points: (t.points || []).map((p) => p.trim()).filter(Boolean),
      }))
      .filter((t) => t.topic !== "" || t.points.length > 0),
    action_items: actionItems,
    evidence_images: evidenceImages,
    is_shared: true,
  })

  const saveMomRecord = async (silent = false) => {
    if (!title.trim() && !silent) {
      setErrorMsg("Judul MoM wajib diisi.")
      return null
    }
    setSaving(true)
    setErrorMsg("")
    if (!silent) setFeedback("")
    try {
      const payload = buildPayload()
      if (activeId) {
        const res = await updateMeetingNote(activeId, payload)
        const updated = res.data.data
        setNotes((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
        localStorage.removeItem(MOM_DRAFT_KEY)
        setDraftSavedAt(null)
        if (!silent) setFeedback("MoM berhasil diperbarui.")
        return updated
      } else {
        const res = await createMeetingNote(payload)
        const created = res.data.data
        setNotes((prev) => [created, ...prev])
        setActiveId(created.id)
        setTitle(created.title)
        localStorage.removeItem(MOM_DRAFT_KEY)
        setDraftSavedAt(null)
        if (!silent) setFeedback("MoM tersimpan dan masuk ke daftar Arsip MoM di sebelah kiri.")
        return created
      }
    } catch {
      setErrorMsg("Gagal menyimpan MoM.")
      return null
    } finally {
      setSaving(false)
    }
  }

  const handleGenerateAi = async (useOfflineFallback = false) => {
    if (rawNotes.trim().length < 10) {
      setErrorMsg("Tempelkan catatan rapat mentah minimal 10 karakter terlebih dahulu.")
      return
    }
    setGeneratingAi(true)
    setErrorMsg("")
    setFeedback("")
    try {
      const res = await generateMomWithAi({
        raw_notes: rawNotes.trim(),
        model: aiModel || undefined,
        meeting_date: meetingDate || undefined,
        meeting_time: meetingTime || undefined,
        location: location || undefined,
        use_offline_fallback: useOfflineFallback,
      })
      const d = res.data.data
      if (d.title) setTitle(d.title)
      if (d.meeting_time) setMeetingTime(d.meeting_time)
      if (d.location) setLocation(d.location)
      if (Array.isArray(d.attendees) && d.attendees.length > 0) setAttendees(d.attendees)
      if (d.summary) setSummary(d.summary)
      if (Array.isArray(d.topics) && d.topics.length > 0) setTopics(d.topics)
      if (Array.isArray(d.action_items) && d.action_items.length > 0) {
        setActionItems((prev) => [...prev, ...d.action_items])
      }
      setShowAiPanel(false)
      setFeedback(
        res.data.source === "ai" || res.data.source === "9router"
          ? "MoM berhasil disusun oleh Asisten AI. Silakan periksa atau sesuaikan sebelum menyimpan."
          : "Catatan berhasil dirapikan ke format MoM secara otomatis. Silakan periksa atau sesuaikan."
      )
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message ||
          "Layanan Asisten AI belum dapat dihubungi saat ini. Silakan gunakan tombol Format Otomatis."
      )
    } finally {
      setGeneratingAi(false)
    }
  }

  // Attendees helpers
  const addAttendee = (nameStr) => {
    const clean = nameStr.trim()
    if (!clean || attendees.includes(clean)) return
    setAttendees((prev) => [...prev, clean])
  }

  // Topics & Points helpers
  const updateTopicTitle = (tid, val) => {
    setTopics((prev) => prev.map((t) => (t.id === tid ? { ...t, topic: val } : t)))
  }

  const updateTopicPoint = (tid, pIdx, val) => {
    setTopics((prev) =>
      prev.map((t) => {
        if (t.id !== tid) return t
        const nextPts = [...(t.points || [])]
        nextPts[pIdx] = val
        return { ...t, points: nextPts }
      })
    )
  }

  const addTopicPoint = (tid) => {
    setTopics((prev) =>
      prev.map((t) => (t.id === tid ? { ...t, points: [...(t.points || []), ""] } : t))
    )
  }

  const removeTopicPoint = (tid, pIdx) => {
    setTopics((prev) =>
      prev.map((t) => {
        if (t.id !== tid) return t
        const nextPts = (t.points || []).filter((_, i) => i !== pIdx)
        return { ...t, points: nextPts.length > 0 ? nextPts : [""] }
      })
    )
  }

  const removeTopic = (tid) => {
    setTopics((prev) => {
      const next = prev.filter((t) => t.id !== tid)
      return next.length > 0 ? next : [createEmptyTopic()]
    })
  }

  // Evidence Upload (auto-saves MoM draft if not saved yet!)
  const handleEvidenceUpload = async (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return
    setUploadingEvidence(true)
    setErrorMsg("")
    try {
      let targetId = activeId
      if (!targetId) {
        const saved = await saveMomRecord(true)
        if (!saved) return
        targetId = saved.id
      }
      let latest = null
      for (const file of files) {
        const res = await uploadMomEvidence(targetId, file, evidenceCaption.trim())
        latest = res.data.data
      }
      if (latest) {
        setEvidenceImages(latest.evidence_images || [])
        setNotes((prev) => prev.map((n) => (n.id === latest.id ? latest : n)))
        setEvidenceCaption("")
        setFeedback(`${files.length} gambar Evidence berhasil diunggah.`)
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Gagal mengunggah gambar dokumentasi (PNG/JPG/WEBP maks 8MB).")
    } finally {
      setUploadingEvidence(false)
      if (evidenceFileRef.current) evidenceFileRef.current.value = ""
    }
  }

  const handleDeleteEvidence = async (evId) => {
    if (!activeId) return
    const res = await deleteMomEvidence(activeId, evId)
    const updated = res.data.data
    setEvidenceImages(updated.evidence_images || [])
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)))
    setFeedback("Gambar Evidence dihapus.")
  }

  const handleResizeEvidence = (evId, nextScale) => {
    setEvidenceImages((prev) =>
      prev.map((img) => (img.id === evId ? { ...img, scale: nextScale } : img))
    )
  }

  const handleToggleEvidenceCaption = (evId, enabled) => {
    setEvidenceImages((prev) =>
      prev.map((img) =>
        img.id === evId
          ? { ...img, show_caption: enabled, caption: enabled ? img.caption || "" : img.caption || "" }
          : img
      )
    )
  }

  const handleUpdateEvidenceCaption = (evId, text) => {
    setEvidenceImages((prev) =>
      prev.map((img) =>
        img.id === evId ? { ...img, caption: text, show_caption: true } : img
      )
    )
  }

  const handleReplaceEvidenceFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file || !activeId || !replacingEvidenceId) return
    setUploadingEvidence(true)
    setErrorMsg("")
    try {
      const oldItem = evidenceImages.find((img) => img.id === replacingEvidenceId)
      await deleteMomEvidence(activeId, replacingEvidenceId)
      const res = await uploadMomEvidence(activeId, file, oldItem?.caption || "")
      const updated = res.data.data
      setEvidenceImages(updated.evidence_images || [])
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)))
      setFeedback("Gambar Evidence berhasil diganti.")
    } catch {
      setErrorMsg("Gagal mengganti gambar Evidence.")
    } finally {
      setUploadingEvidence(false)
      setReplacingEvidenceId(null)
      if (replaceEvidenceFileRef.current) replaceEvidenceFileRef.current.value = ""
    }
  }

  // Action Items -> Task Converter
  const handleAddActionItem = (e) => {
    e.preventDefault()
    if (!newActionText.trim()) return
    setActionItems((prev) => [
      ...prev,
      {
        id: Date.now(),
        text: newActionText.trim(),
        assignee_id: newActionAssignee ? Number(newActionAssignee) : null,
        due_date: newActionDue || null,
        converted_task_id: null,
      },
    ])
    setNewActionText("")
  }

  const handleConvertActionToTask = async (item) => {
    if (item.converted_task_id) return
    setConvertingId(item.id)
    setErrorMsg("")
    try {
      const res = await createTask({
        title: item.text,
        description: `Tindak lanjut dari MoM "${title || "Rapat Sela"}" (${meetingDate}).`,
        status: "not_started",
        priority: "medium",
        project_id: projectId ? Number(projectId) : null,
        assignee_id: item.assignee_id || currentUser?.id || null,
        due_date: item.due_date ? new Date(`${item.due_date}T17:00:00`).toISOString() : null,
      })
      const createdTask = res.data.data
      const nextItems = actionItems.map((it) =>
        it.id === item.id ? { ...it, converted_task_id: createdTask.id } : it
      )
      setActionItems(nextItems)
      if (activeId) {
        await updateMeetingNote(activeId, { action_items: nextItems })
        setNotes((prev) => prev.map((n) => (n.id === activeId ? { ...n, action_items: nextItems } : n)))
      }
      if (onTaskCreated) onTaskCreated()
      setFeedback(`Action item "${item.text}" resmi dibuat menjadi Tugas #${createdTask.id}.`)
    } catch {
      setErrorMsg("Gagal mengonversi ke tugas Sela.")
    } finally {
      setConvertingId(null)
    }
  }

  const handleDeleteNote = async (id) => {
    if (!window.confirm("Hapus dokumen MoM ini?")) return
    await deleteMeetingNote(id)
    const next = notes.filter((n) => n.id !== id)
    setNotes(next)
    if (activeId === id) {
      if (next[0]) selectNote(next[0])
      else handleNewMom()
    }
  }

  const handleCopyWa = () => {
    const lines = [
      `*${title || "Minutes of Meeting"}*`,
      `Tanggal: ${meetingDate || "-"} | Waktu: ${meetingTime || "-"} | Lokasi: ${location || "-"}`,
      "",
      "*Peserta:*",
      ...(attendees.length > 0 ? attendees.map((a, i) => `${i + 1}. ${a}`) : ["-"]),
      "",
      "*Pembahasan:*",
      ...topics
        .filter((t) => t.topic || (t.points || []).some(Boolean))
        .flatMap((t, idx) => [
          `${idx + 1}. *${t.topic || "Topik"}*`,
          ...(t.points || []).filter(Boolean).map((p, pi) => `   ${pi + 1}) ${p}`),
        ]),
    ]
    if (actionItems.length > 0) {
      lines.push("", "*Tindak Lanjut:*")
      actionItems.forEach((it, i) => {
        const pic = users.find((u) => u.id === it.assignee_id)?.name || "Belum ditentukan"
        lines.push(`${i + 1}. ${it.text} (PIC: ${pic}${it.due_date ? `, Target: ${it.due_date}` : ""})`)
      })
    }
    navigator.clipboard?.writeText(lines.join("\n"))
    setFeedback("Ringkasan MoM disalin ke clipboard (siap tempel ke WhatsApp).")
  }

  const handleDownloadPdf = async () => {
    setExportingPdf(true)
    setErrorMsg("")
    setFeedback("")
    try {
      if (viewMode !== "preview") {
        setViewMode("preview")
        await new Promise((r) => setTimeout(r, 260))
      } else {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      }
      const container = document.getElementById("mom-a4-export-root")
      const { filename, pageCount } = await exportMomToPdf(container, { title, meetingDate })
      setFeedback(`File PDF "${filename}" berhasil diunduh (${pageCount} halaman A4).`)
    } catch (err) {
      setErrorMsg(err?.message || "Gagal membuat file PDF A4. Silakan coba kembali.")
    } finally {
      setExportingPdf(false)
    }
  }

  const handlePrintA4 = () => {
    setViewMode("preview")
    setTimeout(() => window.print(), 220)
  }

  const selectedLetterhead = letterheads.find((l) => String(l.id) === String(letterheadId)) || null
  const activeProjects = projects.filter((p) => !p.is_template)
  const isCustomRgb = typeof theme === "string" && theme.startsWith("#")
  const activeThemeColor = resolveMomTheme(theme).headerBg
  const activeRgb = hexToRgb(activeThemeColor)

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Saved MoM Archive (hidden on print) */}
        <aside className="lg:col-span-3 bg-white border border-[#E5E1D6] rounded-xl overflow-hidden print:hidden">
          <div className="px-4 py-3 border-b border-[#E5E1D6] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#202B28] flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#1F4D3A]" /> Arsip MoM ({notes.length})
            </h2>
            <button
              type="button"
              onClick={handleNewMom}
              className="px-2.5 py-1 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Baru
            </button>
          </div>

          <div className="divide-y divide-[#EFECE3] max-h-[600px] overflow-y-auto custom-scrollbar">
            {loading ? (
              <p className="p-6 text-xs text-[#7B8984] text-center">Memuat arsip MoM...</p>
            ) : notes.length === 0 ? (
              <p className="p-6 text-xs text-[#7B8984] text-center">
                Belum ada dokumen MoM. Mulai tulis manual atau rapikan catatan kasar dengan AI.
              </p>
            ) : (
              notes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => selectNote(n)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    activeId === n.id ? "bg-[#E6F0EA]" : "hover:bg-[#FAF9F5]"
                  }`}
                >
                  <p className="text-[13px] font-semibold text-[#202B28] truncate">{n.title}</p>
                  <div className="flex items-center justify-between text-[11px] text-[#5A6863] mt-1">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> {n.meeting_date || "-"}
                    </span>
                    <span>{(n.topics || []).length} topik</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Right: MoM Workspace (Editor OR Live A4 Preview) */}
        <div className="lg:col-span-9 space-y-4">
          {/* Top Action Bar (hidden on print) */}
          <div className="bg-white border border-[#E5E1D6] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2.5 print:hidden">
            <div className="inline-flex bg-[#F7F5EF] p-0.5 rounded-lg border border-[#E5E1D6]">
              <button
                type="button"
                onClick={() => setViewMode("editor")}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 ${
                  viewMode === "editor" ? "bg-[#1F4D3A] text-[#F7F5EF]" : "text-[#5A6863] hover:text-[#202B28]"
                }`}
              >
                <Pencil className="w-3.5 h-3.5" /> Editor MoM
              </button>
              <button
                type="button"
                onClick={() => setViewMode("preview")}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 ${
                  viewMode === "preview" ? "bg-[#1F4D3A] text-[#F7F5EF]" : "text-[#5A6863] hover:text-[#202B28]"
                }`}
              >
                <Eye className="w-3.5 h-3.5" /> Preview A4
              </button>
            </div>

            {draftSavedAt && (
              <span
                title="Ketikan Anda otomatis disimpan di browser agar tidak hilang saat halaman dimuat ulang"
                className="text-[11px] font-medium text-[#1F4D3A] bg-[#E6F0EA] px-2.5 py-1 rounded-full"
              >
                Tersimpan otomatis ({new Date(draftSavedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })})
              </span>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setViewMode("editor")
                  setShowAiPanel((v) => !v)
                }}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 ${
                  showAiPanel
                    ? "bg-[#F7B896] border-[#E79E76] text-[#202B28]"
                    : "bg-[#FDF0E8] border-[#F7B896] text-[#6E2E14] hover:bg-[#F7B896] hover:text-[#202B28]"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" /> Asisten AI
              </button>

              <button
                type="button"
                onClick={() => setShowLetterheadModal(true)}
                className="px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-xs font-semibold text-[#202B28] inline-flex items-center gap-1.5"
              >
                <FileImage className="w-3.5 h-3.5 text-[#1F4D3A]" /> Kop A4
              </button>

              <button
                type="button"
                onClick={handleCopyWa}
                className="px-2.5 py-1.5 rounded-lg border border-[#E5E1D6] bg-white hover:bg-[#F7F5EF] text-xs font-medium text-[#202B28] inline-flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" /> Salin Ringkasan
              </button>

              <button
                type="button"
                onClick={() => saveMomRecord(false)}
                disabled={saving}
                className="px-3 py-1.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Simpan
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={exportingPdf}
                className="px-3 py-1.5 rounded-lg bg-[#202B28] hover:bg-[#141C1A] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                {exportingPdf ? "Menyiapkan PDF..." : "Unduh PDF A4"}
              </button>

              <button
                type="button"
                onClick={handlePrintA4}
                aria-label="Cetak ke printer"
                title="Cetak langsung ke printer"
                className="p-1.5 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-[#202B28]"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>

              {activeId && (
                <button
                  type="button"
                  onClick={() => handleDeleteNote(activeId)}
                  aria-label="Hapus MoM"
                  className="p-1.5 rounded-lg border border-[#E5E1D6] hover:bg-[#fdecec] text-[#7B8984] hover:text-[#b42318]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {feedback && (
            <div className="px-3.5 py-2 rounded-lg bg-[#E6F0EA] text-[#1F4D3A] text-xs font-medium flex justify-between print:hidden">
              <span>{feedback}</span>
              <button type="button" onClick={() => setFeedback("")} className="font-bold">
                ×
              </button>
            </div>
          )}

          {errorMsg && (
            <div role="alert" className="px-3.5 py-2 rounded-lg bg-[#fdecec] border border-[#f5c2c2] text-[#b42318] text-xs flex justify-between print:hidden">
              <span>{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg("")} className="font-bold">
                ×
              </button>
            </div>
          )}

          {/* Collapsible Asisten AI Panel */}
          {showAiPanel && viewMode === "editor" && (
            <section className="bg-[#FAF9F5] border border-[#F7B896] rounded-xl p-4 space-y-3 print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-[#202B28] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#D97A4A]" /> Asisten AI Penyusun MoM
                  </h3>
                  <p className="text-[11px] text-[#5A6863] mt-0.5">
                    Tempel catatan rapat mentah, ringkasan chat, atau transkrip diskusi. Asisten AI akan menyusunnya menjadi tabel MoM korporat siap cetak.
                  </p>
                </div>

                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold ${
                    aiStatus.available ? "bg-[#A7C4B2] text-[#202B28]" : "bg-[#FDF0E8] text-[#6E2E14]"
                  }`}
                >
                  {aiStatus.available ? "Asisten AI Siap" : "Asisten AI Belum Aktif"}
                </span>
              </div>

              <textarea
                rows={5}
                value={rawNotes}
                onChange={(e) => setRawNotes(e.target.value)}
                placeholder="Contoh: Rapat Zoom jam 10.00 bersama Pak Rainhard, Cadipa, dan Arga membahas aktivasi 13 akun email korporat, migrasi Exchange Cloud, prosedur backup PST, serta penyelesaian PKS legalitas..."
                className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28] leading-relaxed"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <button
                    type="button"
                    onClick={() => setShowAdvancedAi((v) => !v)}
                    className="text-[11px] font-medium text-[#5A6863] hover:text-[#1F4D3A] underline-offset-2 hover:underline"
                  >
                    {showAdvancedAi ? "Sembunyikan Opsi Lanjutan" : "Opsi Lanjutan"}
                  </button>
                  {showAdvancedAi && (
                    <div className="mt-2 flex items-center gap-2">
                      <label htmlFor="mom-ai-model" className="text-[11px] font-semibold text-[#5A6863]">
                        Profil AI:
                      </label>
                      {aiStatus.models.length > 0 ? (
                        <select
                          id="mom-ai-model"
                          value={aiModel}
                          onChange={(e) => setAiModel(e.target.value)}
                          className="px-2.5 py-1 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28] max-w-[240px]"
                        >
                          {aiStatus.models.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id="mom-ai-model"
                          type="text"
                          value={aiModel}
                          onChange={(e) => setAiModel(e.target.value)}
                          placeholder="Default Perusahaan"
                          className="px-2.5 py-1 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28] w-44"
                        />
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={generatingAi || rawNotes.trim().length < 10}
                    onClick={() => handleGenerateAi(true)}
                    className="px-3 py-1.5 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#EFECE3] text-xs font-semibold text-[#202B28] inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-[#5A6863]" /> Format Otomatis
                  </button>
                  <button
                    type="button"
                    disabled={generatingAi || rawNotes.trim().length < 10}
                    onClick={() => handleGenerateAi(false)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    {generatingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    {generatingAi ? "Menyusun MoM..." : "Susun dengan AI"}
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Document Layout & Theme Bar (visible in both Editor and Preview, hidden on print) */}
          <div className="bg-white border border-[#E5E1D6] rounded-xl px-4 py-3 space-y-2.5 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-[#5A6863]">Kop A4:</span>
                  <select
                    aria-label="Pilih template kop A4"
                    value={letterheadId}
                    onChange={(e) => setLetterheadId(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
                  >
                    <option value="">Polos (Tanpa Kop)</option>
                    {letterheads.map((lh) => (
                      <option key={lh.id} value={lh.id}>
                        {lh.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-[#5A6863] inline-flex items-center gap-1">
                    <Type className="w-3.5 h-3.5" /> Font:
                  </span>
                  <select
                    aria-label="Pilih jenis huruf dokumen MoM"
                    value={fontFamily}
                    onChange={(e) => setFontFamily(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
                  >
                    {Object.values(MOM_FONTS).map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-[#5A6863]">Tema Tabel:</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {Object.values(MOM_THEMES).map((tm) => (
                    <button
                      key={tm.id}
                      type="button"
                      onClick={() => {
                        setTheme(tm.id)
                        setShowRgbPicker(false)
                      }}
                      title={tm.label}
                      aria-label={`Tema ${tm.label}`}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                        theme === tm.id
                          ? "border-[#202B28] bg-[#F7F5EF] text-[#202B28] font-semibold"
                          : "border-[#E5E1D6] bg-white text-[#5A6863] hover:bg-[#FAF9F5]"
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: tm.swatch }} />
                      <span className="hidden sm:inline">{tm.label}</span>
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setShowRgbPicker((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      isCustomRgb || showRgbPicker
                        ? "border-[#202B28] bg-[#F7F5EF] text-[#202B28]"
                        : "border-[#E5E1D6] bg-white text-[#5A6863] hover:bg-[#FAF9F5]"
                    }`}
                  >
                    <Palette className="w-3 h-3" style={{ color: activeThemeColor }} />
                    Custom RGB
                  </button>
                </div>
              </div>
            </div>

            {showRgbPicker && (
              <div className="pt-2.5 border-t border-[#EFECE3] flex flex-wrap items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-[#202B28]">
                  <span>Pilih Warna:</span>
                  <input
                    type="color"
                    value={activeThemeColor}
                    onChange={(e) => setTheme(e.target.value.toUpperCase())}
                    aria-label="Color picker tema tabel"
                    className="w-8 h-7 rounded border border-[#CFC9BA] cursor-pointer bg-white p-0.5"
                  />
                </label>

                <div className="flex items-center gap-2">
                  {[
                    { key: "r", label: "R", val: activeRgb.r },
                    { key: "g", label: "G", val: activeRgb.g },
                    { key: "b", label: "B", val: activeRgb.b },
                  ].map((ch) => (
                    <label key={ch.key} className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5A6863]">
                      <span>{ch.label}</span>
                      <input
                        type="number"
                        min="0"
                        max="255"
                        value={ch.val}
                        onChange={(e) => {
                          const next = { ...activeRgb, [ch.key]: Number(e.target.value) }
                          setTheme(rgbToHex(next.r, next.g, next.b))
                        }}
                        aria-label={`Nilai ${ch.label} (0-255)`}
                        className="w-14 px-2 py-1 rounded-md border border-[#CFC9BA] text-xs text-[#202B28] text-center"
                      />
                    </label>
                  ))}
                </div>

                <span className="px-2 py-1 rounded bg-[#F7F5EF] border border-[#E5E1D6] font-mono text-[11px] text-[#202B28]">
                  rgb({activeRgb.r}, {activeRgb.g}, {activeRgb.b}) · {activeThemeColor}
                </span>
              </div>
            )}
          </div>

          {/* MAIN CONTENT: EDITOR vs LIVE A4 PREVIEW */}
          {viewMode === "preview" ? (
            <div className="overflow-x-auto pb-6 print:overflow-visible print:pb-0">
              <MomA4Preview
                title={title}
                meetingDate={meetingDate}
                meetingTime={meetingTime}
                location={location}
                infoHeaderLabel={infoHeaderLabel}
                attendees={attendees}
                summary={summary}
                topics={topics}
                actionItems={actionItems}
                showActionItemsInPdf={showActionItemsInPdf}
                evidenceImages={evidenceImages}
                onResizeEvidence={handleResizeEvidence}
                themeKey={theme}
                fontKey={fontFamily}
                letterhead={selectedLetterhead}
                users={users}
              />
            </div>
          ) : (
            <div className="bg-white border border-[#E5E1D6] rounded-xl p-5 space-y-5 print:hidden">
              {/* Section 1: Informasi Rapat */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-[#1F4D3A] uppercase tracking-wider">1. Informasi Rapat</h3>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <label htmlFor="mom-title" className="block text-[11px] font-semibold text-[#5A6863] mb-1">
                      Judul MoM
                    </label>
                    <input
                      ref={titleInputRef}
                      id="mom-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Contoh: MoM CAR x NPS 28 Desember 2026"
                      className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor="mom-date" className="block text-[11px] font-semibold text-[#5A6863] mb-1">
                      Hari / Tanggal
                    </label>
                    <input
                      id="mom-date"
                      type="date"
                      value={meetingDate}
                      onChange={(e) => setMeetingDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor="mom-time" className="block text-[11px] font-semibold text-[#5A6863] mb-1">
                      Waktu
                    </label>
                    <input
                      id="mom-time"
                      type="text"
                      value={meetingTime}
                      onChange={(e) => setMeetingTime(e.target.value)}
                      placeholder="10:00 WIB"
                      className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label htmlFor="mom-loc" className="block text-[11px] font-semibold text-[#5A6863] mb-1">
                      Lokasi / Area
                    </label>
                    <input
                      id="mom-loc"
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Zoom / Ruang Rapat Lt. 2"
                      className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label htmlFor="mom-proj" className="block text-[11px] font-semibold text-[#5A6863] mb-1">
                      Proyek Terkait (Opsional)
                    </label>
                    <select
                      id="mom-proj"
                      value={projectId}
                      onChange={(e) => setProjectId(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
                    >
                      <option value="">Umum</option>
                      {activeProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor="mom-info-lbl" className="block text-[11px] font-semibold text-[#5A6863] mb-1">
                      Judul Kolom Info
                    </label>
                    <input
                      id="mom-info-lbl"
                      type="text"
                      value={infoHeaderLabel}
                      onChange={(e) => setInfoHeaderLabel(e.target.value)}
                      placeholder="Informasi Rapat"
                      className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
                    />
                  </div>
                </div>

                {/* Attendees Picker (Internal + External) */}
                <div className="p-3 rounded-lg bg-[#FAF9F5] border border-[#E5E1D6] space-y-2.5">
                  <span className="block text-[11px] font-semibold text-[#202B28]">
                    Daftar Peserta ({attendees.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {attendees.map((person, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#CFC9BA] text-xs text-[#202B28]"
                      >
                        <span className="text-[10px] font-bold text-[#1F4D3A]">{idx + 1}.</span>
                        <span>{person}</span>
                        <button
                          type="button"
                          onClick={() => setAttendees((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`Hapus peserta ${person}`}
                          className="text-[#7B8984] hover:text-[#b42318]"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label="Tambah peserta dari tim Sela"
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) addAttendee(e.target.value)
                        e.target.value = ""
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
                    >
                      <option value="">+ Pilih anggota tim Sela...</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.name}>
                          {u.name} {u.jabatan ? `(${u.jabatan})` : ""}
                        </option>
                      ))}
                    </select>
                    <div className="flex-1 flex gap-1.5 min-w-[200px]">
                      <input
                        type="text"
                        value={newAttendeeName}
                        onChange={(e) => setNewAttendeeName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            addAttendee(newAttendeeName)
                            setNewAttendeeName("")
                          }
                        }}
                        placeholder="Ketik peserta eksternal / klien lalu Enter..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          addAttendee(newAttendeeName)
                          setNewAttendeeName("")
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#1F4D3A] text-[#F7F5EF] text-xs font-semibold"
                      >
                        Tambah
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Tabel Pembahasan (No | Topik | Poin Bernomor) */}
              <div className="pt-4 border-t border-[#EFECE3] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#1F4D3A] uppercase tracking-wider">
                    2. Pembahasan ({topics.length} Topik)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTopics((prev) => [...prev, createEmptyTopic()])}
                    className="px-3 py-1.5 rounded-lg bg-[#E6F0EA] hover:bg-[#D5E6DC] text-[#1F4D3A] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Topik
                  </button>
                </div>

                <div className="space-y-3">
                  {topics.map((t, idx) => (
                    <div key={t.id || `topic-${idx}`} className="p-3.5 rounded-xl border border-[#E5E1D6] bg-[#FAF9F5] space-y-2.5">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-md bg-[#1F4D3A] text-[#F7F5EF] text-xs font-bold flex items-center justify-center flex-shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={t.topic}
                          onChange={(e) => updateTopicTitle(t.id, e.target.value)}
                          placeholder="Judul Topik (contoh: Aktivasi Akun Email)"
                          className="flex-1 px-3 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs font-semibold text-[#202B28]"
                        />
                        <button
                          type="button"
                          onClick={() => removeTopic(t.id)}
                          aria-label={`Hapus topik ${idx + 1}`}
                          className="p-1.5 rounded text-[#7B8984] hover:text-[#b42318]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="pl-8 space-y-1.5">
                        {(t.points || [""]).map((pt, pIdx) => (
                          <div key={pIdx} className="flex items-start gap-2">
                            <span className="text-xs font-semibold text-[#5A6863] pt-1.5 w-5">{pIdx + 1}.</span>
                            <textarea
                              rows={2}
                              value={pt}
                              onChange={(e) => updateTopicPoint(t.id, pIdx, e.target.value)}
                              placeholder="Tulis detail poin pembahasan..."
                              className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#E5E1D6] bg-white text-xs text-[#202B28] leading-relaxed"
                            />
                            <button
                              type="button"
                              onClick={() => removeTopicPoint(t.id, pIdx)}
                              aria-label="Hapus poin"
                              className="p-1.5 text-[#7B8984] hover:text-[#b42318]"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => addTopicPoint(t.id)}
                          className="text-xs font-semibold text-[#1F4D3A] hover:underline inline-flex items-center gap-1 pt-0.5"
                        >
                          <Plus className="w-3.5 h-3.5" /> Tambah poin pembahasan
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section 3: Tindak Lanjut (Action Items -> Tugas Sela) */}
              <div className="pt-4 border-t border-[#EFECE3] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-[#1F4D3A] uppercase tracking-wider">
                      3. Tindak Lanjut (Action Items / Tugas Sela)
                    </h3>
                    <p className="text-[11px] text-[#5A6863]">
                      Ubah hasil rapat menjadi Tugas resmi di Sela dalam 1 klik.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#202B28] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showActionItemsInPdf}
                      onChange={(e) => setShowActionItemsInPdf(e.target.checked)}
                      className="accent-[#1F4D3A]"
                    />
                    <span>Tampilkan di PDF A4</span>
                  </label>
                </div>

                <form onSubmit={handleAddActionItem} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={newActionText}
                    onChange={(e) => setNewActionText(e.target.value)}
                    placeholder="Tugas tindak lanjut baru..."
                    className="sm:col-span-5 px-3 py-1.5 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
                  />
                  <select
                    value={newActionAssignee}
                    onChange={(e) => setNewActionAssignee(e.target.value)}
                    aria-label="PIC tindak lanjut"
                    className="sm:col-span-3 px-2 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
                  >
                    <option value="">Pilih PIC...</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={newActionDue}
                    onChange={(e) => setNewActionDue(e.target.value)}
                    aria-label="Tenggat tindak lanjut"
                    className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 px-3 py-1.5 rounded-lg bg-[#F7F5EF] border border-[#E5E1D6] hover:bg-[#EFECE3] text-xs font-semibold text-[#202B28]"
                  >
                    + Tambah
                  </button>
                </form>

                {actionItems.length > 0 && (
                  <div className="divide-y divide-[#EFECE3] border border-[#E5E1D6] rounded-lg">
                    {actionItems.map((it, idx) => {
                      const picName = users.find((u) => u.id === it.assignee_id)?.name || it.pic_name
                      return (
                        <div key={it.id || `action-${idx}`} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-[#202B28]">{it.text}</p>
                            <p className="text-[11px] text-[#7B8984]">
                              PIC: {picName || "Belum ditentukan"}
                              {it.due_date ? ` · Target: ${it.due_date}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            {it.converted_task_id ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6F0EA] text-[#1F4D3A] text-[11px] font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Tugas #{it.converted_task_id}
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={convertingId === it.id}
                                onClick={() => handleConvertActionToTask(it)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-[11px] font-semibold disabled:opacity-50"
                              >
                                <ArrowRightCircle className="w-3.5 h-3.5" />
                                {convertingId === it.id ? "Membuat..." : "Jadikan Tugas"}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setActionItems((prev) => prev.filter((x) => x.id !== it.id))}
                              aria-label="Hapus action item"
                              className="text-[#7B8984] hover:text-[#b42318] p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Section 4: Evidence / Dokumentasi Rapat (Halaman 2+ A4) */}
              <div className="pt-4 border-t border-[#EFECE3] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-[#1F4D3A] uppercase tracking-wider flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5" /> 4. Evidence / Dokumentasi Rapat ({evidenceImages.length})
                    </h3>
                    <p className="text-[11px] text-[#5A6863]">
                      Unggah tangkapan layar Zoom atau foto rapat. Otomatis tampil rapi di halaman A4 berikutnya dengan kop yang sama.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={evidenceCaption}
                    onChange={(e) => setEvidenceCaption(e.target.value)}
                    placeholder="Keterangan gambar (opsional)..."
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
                  />
                  <input
                    ref={evidenceFileRef}
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleEvidenceUpload}
                  />
                  <button
                    type="button"
                    disabled={uploadingEvidence}
                    onClick={() => evidenceFileRef.current?.click()}
                    className="px-3.5 py-1.5 rounded-lg bg-[#E6F0EA] hover:bg-[#D5E6DC] text-[#1F4D3A] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {uploadingEvidence ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    Unggah Evidence
                  </button>
                  <input
                    ref={replaceEvidenceFileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleReplaceEvidenceFile}
                  />
                </div>

                {evidenceImages.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {evidenceImages.map((img, idx) => {
                      const showCaption = img.show_caption !== undefined ? Boolean(img.show_caption) : Boolean(img.caption)
                      return (
                        <div key={img.id || `ev-${idx}`} className="relative rounded-lg border border-[#E5E1D6] bg-[#FAF9F5] p-2.5 space-y-2">
                          <button
                            type="button"
                            onClick={() => handleDeleteEvidence(img.id)}
                            aria-label="Hapus gambar evidence"
                            title="Hapus gambar"
                            className="absolute top-3.5 right-3.5 w-6 h-6 rounded-full bg-[#202B28]/80 hover:bg-[#b42318] text-white flex items-center justify-center shadow-sm z-10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <img
                            src={resolveMediaUrl(img.url)}
                            alt={img.caption || `Dokumentasi ${idx + 1}`}
                            className="w-full h-36 object-cover rounded"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#202B28] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={showCaption}
                                onChange={(e) => handleToggleEvidenceCaption(img.id, e.target.checked)}
                                className="accent-[#1F4D3A]"
                              />
                              <span>Tampilkan keterangan kecil</span>
                            </label>
                            <button
                              type="button"
                              disabled={uploadingEvidence}
                              onClick={() => {
                                setReplacingEvidenceId(img.id)
                                replaceEvidenceFileRef.current?.click()
                              }}
                              className="px-2 py-1 rounded border border-[#CFC9BA] bg-white hover:bg-[#E6F0EA] text-[11px] font-semibold text-[#1F4D3A] inline-flex items-center gap-1 flex-shrink-0"
                            >
                              <RefreshCw className="w-3 h-3" /> Ganti
                            </button>
                          </div>
                          {showCaption && (
                            <input
                              type="text"
                              value={img.caption || ""}
                              onChange={(e) => handleUpdateEvidenceCaption(img.id, e.target.value)}
                              placeholder={`Tulis keterangan kecil untuk gambar ${idx + 1}...`}
                              className="w-full px-2.5 py-1.5 rounded-md border border-[#CFC9BA] bg-white text-[11.5px] text-[#202B28]"
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* A4 Letterhead Upload Modal */}
      <MomLetterheadModal
        isOpen={showLetterheadModal}
        onClose={() => setShowLetterheadModal(false)}
        letterheads={letterheads}
        onChanged={refreshLetterheads}
      />
    </>
  )
}
