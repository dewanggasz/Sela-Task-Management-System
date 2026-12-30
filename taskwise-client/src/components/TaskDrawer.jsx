import React, { useState, useEffect, useCallback, useRef } from "react"
import gsap from "gsap"
import ImageLightbox from "./ImageLightbox"
import CommentSection from "./CommentSection"
import TaskRichEditor, { formatTaskDescriptionHtml } from "./TaskRichEditor"
import SelaSelect from "./SelaSelect"
import {
  getTask,
  getTaskActivities,
  updateTask,
  createTask,
  deleteTask,
  toggleTaskStatus,
  archiveTask,
  unarchiveTask,
  uploadAttachment,
  addLinkAttachment,
  deleteAttachment,
  submitTaskReview,
  reviewTask,
  addTaskDependency,
  removeTaskDependency,
  duplicateTask,
  resolveMediaUrl,
} from "../services/api"
import {
  CheckCircle2,
  ArrowRightToLine,
  Archive,
  ArchiveRestore,
  Trash2,
  Pencil,
  Paperclip,
  Link as LinkIcon,
  ImageIcon,
  FileIcon,
  Plus,
  Loader2,
  Share2,
  Clock,
  Calendar,
  FolderKanban,
  UserCheck,
  Tag,
  Zap,
  Target,
  Users,
  Activity,
  Lock,
  ShieldCheck,
  ClipboardCheck,
  RotateCcw,
  GitBranch,
  X,
  RefreshCw,
  AlertTriangle,
  Copy,
  Repeat,
  Diamond,
  SlidersHorizontal,
} from "lucide-react"

export default function TaskDrawer({
  taskId,
  onClose,
  currentUser,
  users = [],
  projects = [],
  labels = [],
  availableTasks = [],
  onSelectTask,
  onOpenFullEdit,
  onMutated,
}) {
  const [task, setTask] = useState(null)
  const [activities, setActivities] = useState([])
  const [loading, setLoading] = useState(false)
  const [savingField, setSavingField] = useState(false)
  const [error, setError] = useState("")
  const [conflictDetected, setConflictDetected] = useState(false)

  // Review & approval state
  const [showSubmitBox, setShowSubmitBox] = useState(false)
  const [submitNote, setSubmitNote] = useState("")
  const [reviewNoteDraft, setReviewNoteDraft] = useState("")
  const [reviewSubmitting, setReviewSubmitting] = useState(false)

  // Dependencies state
  const [selectedDepId, setSelectedDepId] = useState("")
  const [depBusy, setDepBusy] = useState(false)

  // Inline title & description editing
  const [titleDraft, setTitleDraft] = useState("")
  const [descDraft, setDescDraft] = useState("")

  // Inline quick subtask creation
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("")
  const [addingSubtask, setAddingSubtask] = useState(false)
  const [togglingSubtaskId, setTogglingSubtaskId] = useState(null)

  // Inline attachments
  const [showLinkInput, setShowLinkInput] = useState(false)
  const [linkUrl, setLinkUrl] = useState("")
  const [uploadingFile, setUploadingFile] = useState(false)
  const [lightboxImage, setLightboxImage] = useState(null)
  const [showActivities, setShowActivities] = useState(false)

  const drawerRef = useRef(null)
  const fileInputRef = useRef(null)
  const inFlightPatchRef = useRef(null)
  const loadSeqRef = useRef(0)

  const loadData = useCallback(async () => {
    if (!taskId) return
    const seq = ++loadSeqRef.current
    setLoading(true)
    setError("")
    setConflictDetected(false)
    try {
      // Tunggu mutasi terakhir selesai dulu agar data yang diambil tidak basi (stale)
      if (inFlightPatchRef.current) {
        try {
          await inFlightPatchRef.current
        } catch {
          // lanjut muat data terbaru
        }
      }
      const [tRes, aRes] = await Promise.all([getTask(taskId), getTaskActivities(taskId)])
      if (seq !== loadSeqRef.current) return
      const loaded = tRes.data.data
      setTask(loaded)
      setTitleDraft(loaded.title || "")
      setDescDraft(loaded.description || "")
      setActivities(aRes.data.data || [])
    } catch {
      if (seq === loadSeqRef.current) onClose()
    } finally {
      if (seq === loadSeqRef.current) setLoading(false)
    }
  }, [taskId, onClose])

  useEffect(() => {
    if (taskId) {
      setTask((prev) => (prev && prev.id !== taskId ? null : prev))
      loadData()
    } else {
      setTask(null)
    }
  }, [taskId, loadData])

  const navigateToRelatedTask = async (targetTask) => {
    if (!targetTask || !onSelectTask) return
    if (inFlightPatchRef.current) {
      try {
        await inFlightPatchRef.current
      } catch {
        // lanjut navigasi
      }
    }
    onSelectTask(targetTask)
  }

  // Subtle GSAP slide-in from right
  useEffect(() => {
    if (!taskId || !drawerRef.current) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const ctx = gsap.context(() => {
      gsap.fromTo(
        drawerRef.current,
        { x: 36, opacity: 0.9 },
        { x: 0, opacity: 1, duration: 0.22, ease: "power2.out", clearProps: "transform" }
      )
    })
    return () => ctx.revert()
  }, [taskId])

  useEffect(() => {
    if (!taskId) return
    const onKey = (e) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [taskId, onClose])

  if (!taskId) return null

  const canModify =
    task &&
    (currentUser?.role === "admin" ||
      task.user?.id === currentUser?.id ||
      task.assignee_id === currentUser?.id ||
      (currentUser?.role === "semi_admin" && task.user?.role === "employee") ||
      (task.collaborators || []).some((c) => c.id === currentUser?.id && c.permission === "edit"))

  const canDelete =
    task &&
    (currentUser?.role === "admin" ||
      task.user?.id === currentUser?.id ||
      (currentUser?.role === "semi_admin" && task.user?.role === "employee"))

  const canManageSchedule = task ? task.can_manage_schedule !== false : false
  const canApprove = Boolean(task?.can_approve)

  const patchTask = async (payload) => {
    if (!task || !canModify || savingField) return
    const prevTask = task
    setSavingField(true)
    setError("")
    setConflictDetected(false)
    // Optimistic update agar UI langsung responsif dan mencegah klik ganda
    setTask((curr) => (curr ? { ...curr, ...payload } : curr))

    const runPromise = (async () => {
      try {
        const body = prevTask.updated_at ? { ...payload, expected_updated_at: prevTask.updated_at } : payload
        const res = await updateTask(prevTask.id, body)
        setTask(res.data.data)
        if (onMutated) onMutated()
      } catch (err) {
        setTask(prevTask)
        if (err.response?.status === 409) {
          setConflictDetected(true)
          setError(err.response?.data?.message || "Tugas ini baru saja diperbarui oleh anggota lain.")
        } else {
          setError(
            err.response?.data?.errors?.status?.[0] ||
              err.response?.data?.message ||
              "Gagal memperbarui tugas."
          )
        }
      } finally {
        setSavingField(false)
      }
    })()

    inFlightPatchRef.current = runPromise
    await runPromise
    if (inFlightPatchRef.current === runPromise) {
      inFlightPatchRef.current = null
    }
  }

  const handleSubmitForReview = async (e) => {
    e.preventDefault()
    if (!task) return
    setReviewSubmitting(true)
    setError("")
    try {
      const res = await submitTaskReview(task.id, { note: submitNote.trim() || null })
      setTask(res.data.data)
      setSubmitNote("")
      setShowSubmitBox(false)
      if (onMutated) onMutated()
    } catch (err) {
      setError(
        err.response?.data?.errors?.status?.[0] ||
          err.response?.data?.message ||
          "Gagal mengajukan review."
      )
    } finally {
      setReviewSubmitting(false)
    }
  }

  const handleReviewDecision = async (decision) => {
    if (!task) return
    if (decision === "request_changes" && !reviewNoteDraft.trim()) {
      setError("Tuliskan catatan revisi terlebih dahulu agar PIC tahu apa yang perlu diperbaiki.")
      return
    }
    setReviewSubmitting(true)
    setError("")
    try {
      const res = await reviewTask(task.id, {
        action: decision,
        note: reviewNoteDraft.trim() || null,
      })
      setTask(res.data.data)
      setReviewNoteDraft("")
      if (onMutated) onMutated()
    } catch (err) {
      setError(
        err.response?.data?.errors?.status?.[0] ||
          err.response?.data?.message ||
          "Gagal memproses keputusan review."
      )
    } finally {
      setReviewSubmitting(false)
    }
  }

  const handleAddDependency = async () => {
    if (!task || !selectedDepId) return
    setDepBusy(true)
    setError("")
    try {
      const res = await addTaskDependency(task.id, Number(selectedDepId))
      setTask(res.data.data)
      setSelectedDepId("")
      if (onMutated) onMutated()
    } catch (err) {
      setError(err.response?.data?.message || "Gagal menambahkan dependensi.")
    } finally {
      setDepBusy(false)
    }
  }

  const handleRemoveDependency = async (depId) => {
    if (!task) return
    setDepBusy(true)
    setError("")
    try {
      const res = await removeTaskDependency(task.id, depId)
      setTask(res.data.data)
      if (onMutated) onMutated()
    } catch (err) {
      setError(err.response?.data?.message || "Gagal menghapus dependensi.")
    } finally {
      setDepBusy(false)
    }
  }

  const handleToggleComplete = async () => {
    if (!task || !canModify) return
    setSavingField(true)
    setError("")
    try {
      const res = await toggleTaskStatus(task.id)
      setTask(res.data.data)
      if (onMutated) onMutated()
    } catch (err) {
      setError(err.response?.data?.errors?.status?.[0] || err.response?.data?.message || "Selesaikan semua subtask terlebih dahulu.")
    } finally {
      setSavingField(false)
    }
  }

  const handleToggleSubtask = async (child) => {
    if (!canModify) return
    setTogglingSubtaskId(child.id)
    setError("")
    try {
      await toggleTaskStatus(child.id)
      await loadData()
      if (onMutated) onMutated()
    } catch (err) {
      setError(err.response?.data?.message || "Gagal mengubah status subtask.")
    } finally {
      setTogglingSubtaskId(null)
    }
  }

  const handleInlineAddSubtask = async (e) => {
    e.preventDefault()
    if (!newSubtaskTitle.trim() || !task) return
    setAddingSubtask(true)
    setError("")
    try {
      await createTask({
        title: newSubtaskTitle.trim(),
        status: "not_started",
        priority: "medium",
        parent_task_id: task.id,
        project_id: task.project_id,
        assignee_id: task.assignee_id || currentUser?.id,
      })
      setNewSubtaskTitle("")
      await loadData()
      if (onMutated) onMutated()
    } catch (err) {
      setError(err.response?.data?.message || "Gagal menambahkan subtask.")
    } finally {
      setAddingSubtask(false)
    }
  }

  const handleToggleLabel = (labelId) => {
    if (!task || !canModify) return
    const existing = (task.labels || []).map((l) => l.id)
    const next = existing.includes(labelId) ? existing.filter((id) => id !== labelId) : [...existing, labelId]
    patchTask({ label_ids: next })
  }

  const handleDuplicate = async () => {
    if (!task) return
    setSavingField(true)
    setError("")
    try {
      const res = await duplicateTask(task.id)
      const cloned = res.data.data
      if (onMutated) onMutated()
      if (onSelectTask && cloned?.id) onSelectTask(cloned)
    } catch (err) {
      setError(err.response?.data?.message || "Gagal menduplikat tugas.")
    } finally {
      setSavingField(false)
    }
  }

  const handleSaveCustomField = (fieldId, value) => {
    if (!task || !canModify) return
    const currentVals = (task.custom_field_values || []).reduce((acc, item) => {
      acc[item.custom_field_id] = item.value ?? ""
      return acc
    }, {})
    if ((currentVals[fieldId] ?? "") === value) return
    currentVals[fieldId] = value
    const payloadArr = Object.entries(currentVals).map(([k, v]) => ({
      custom_field_id: Number(k),
      value: v,
    }))
    patchTask({ custom_field_values: payloadArr })
  }

  const handleArchive = async () => {
    if (!task) return
    setSavingField(true)
    try {
      if (task.archived_at) {
        await unarchiveTask(task.id)
      } else {
        await archiveTask(task.id)
      }
      if (onMutated) onMutated()
      onClose()
    } finally {
      setSavingField(false)
    }
  }

  const handleDelete = async () => {
    if (!task || !window.confirm("Pindahkan tugas ini ke Sampah?")) return
    await deleteTask(task.id)
    if (onMutated) onMutated()
    onClose()
  }

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file || !task) return
    setUploadingFile(true)
    try {
      await uploadAttachment(task.id, file)
      await loadData()
      if (onMutated) onMutated()
    } catch {
      setError("Gagal mengunggah file (maks 5MB).")
    } finally {
      setUploadingFile(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  const handleAddLink = async (e) => {
    e.preventDefault()
    if (!linkUrl.trim() || !task) return
    try {
      await addLinkAttachment(task.id, linkUrl.trim())
      setLinkUrl("")
      setShowLinkInput(false)
      await loadData()
    } catch {
      setError("URL tidak valid.")
    }
  }

  const handleDeleteAttachment = async (attId) => {
    if (!window.confirm("Hapus lampiran ini?")) return
    await deleteAttachment(attId)
    await loadData()
  }

  const startDateInputValue = task?.start_date ? new Date(task.start_date).toISOString().split("T")[0] : ""
  const dueDateInputValue = task?.due_date ? new Date(task.due_date).toISOString().split("T")[0] : ""
  const isCompleted = task?.status === "completed"
  const activeTaskProject = projects.find((p) => p.id === task?.project_id)
  const activeCustomFields = activeTaskProject?.custom_fields || []
  const cfValueMap = (task?.custom_field_values || []).reduce((acc, item) => {
    acc[item.custom_field_id] = item.value ?? ""
    return acc
  }, {})
  const existingDepIds = new Set((task?.dependencies || []).map((d) => d.id))
  const depCandidates = (availableTasks || []).filter(
    (t) => t.id !== task?.id && t.id !== task?.parent_task_id && !existingDepIds.has(t.id)
  )

  return (
    <>
      <div className="fixed inset-0 z-40 pointer-events-none flex justify-end">
        {/* Subtle click-outside backdrop on smaller screens */}
        <div
          className="fixed inset-0 bg-black/20 lg:bg-transparent pointer-events-auto"
          onClick={onClose}
        />

        {/* 540px Right Slide-Over Pane (Asana signature!) */}
        <aside
          ref={drawerRef}
          role="dialog"
          aria-label="Detail tugas"
          className="relative pointer-events-auto w-full max-w-[540px] h-full bg-white border-l border-[#e5e2e1] shadow-[-8px_0_24px_rgba(0,0,0,0.08)] flex flex-col z-10"
        >
          {/* Sticky Top Action Bar */}
          <div className="h-12 px-4 border-b border-[#edeae9] flex items-center justify-between gap-2 flex-shrink-0 bg-white">
            {task?.requires_approval && !isCompleted ? (
              task.review_status === "pending_review" ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#EEF4FE] text-[#1F468E] border border-[#C6DAFC]">
                  <ClipboardCheck className="w-4 h-4" />
                  Menunggu Review
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSubmitBox((v) => !v)}
                  disabled={!canModify || savingField || !task}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] transition-colors disabled:opacity-40"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  Ajukan Review
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={handleToggleComplete}
                disabled={!canModify || savingField || !task}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  isCompleted
                    ? "bg-[#A7C4B2] border-[#8FB29C] text-[#202B28]"
                    : "bg-white border-[#CFC9BA] text-[#202B28] hover:bg-[#F7F5EF] hover:border-[#1F4D3A]"
                }`}
              >
                <CheckCircle2 className={`w-4 h-4 ${isCompleted ? "text-[#1F4D3A]" : "text-[#5A6863]"}`} />
                {isCompleted ? "Selesai" : "Tandai selesai"}
              </button>
            )}

            <div className="flex items-center gap-1">
              {canModify && task && (
                <>
                  <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileUpload} />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Unggah lampiran"
                    title="Unggah lampiran"
                    className="p-1.5 rounded-md text-[#6d6e6f] hover:bg-[#f5f3f3] hover:text-[#1e1f21]"
                  >
                    {uploadingFile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLinkInput((v) => !v)}
                    aria-label="Tambah tautan"
                    title="Tambah tautan"
                    className="p-1.5 rounded-md text-[#6d6e6f] hover:bg-[#f5f3f3] hover:text-[#1e1f21]"
                  >
                    <LinkIcon className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenFullEdit && onOpenFullEdit(task)}
                    aria-label="Edit lengkap"
                    title="Edit lengkap & kolaborator"
                    className="p-1.5 rounded-md text-[#6d6e6f] hover:bg-[#f5f3f3] hover:text-[#1e1f21]"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDuplicate}
                    disabled={savingField}
                    aria-label="Duplikat tugas"
                    title="Duplikat tugas beserta subtask"
                    className="p-1.5 rounded-md text-[#6d6e6f] hover:bg-[#f5f3f3] hover:text-[#1e1f21]"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleArchive}
                    aria-label={task.archived_at ? "Keluarkan dari arsip" : "Arsipkan tugas"}
                    title={task.archived_at ? "Keluarkan dari arsip" : "Arsipkan tugas"}
                    className="p-1.5 rounded-md text-[#6d6e6f] hover:bg-[#f5f3f3] hover:text-[#1e1f21]"
                  >
                    {task.archived_at ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                  </button>
                </>
              )}
              {canDelete && task && (
                <button
                  type="button"
                  onClick={handleDelete}
                  aria-label="Pindahkan ke sampah"
                  title="Pindahkan ke sampah"
                  className="p-1.5 rounded-md text-[#6d6e6f] hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup panel tugas"
                title="Tutup panel (Esc)"
                className="p-1.5 rounded-md text-[#6d6e6f] hover:bg-[#f5f3f3] hover:text-[#1e1f21]"
              >
                <ArrowRightToLine className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto custom-scrollbar px-6 py-5 space-y-6">
            {loading && !task ? (
              <div className="py-20 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#4573d2]" />
              </div>
            ) : task ? (
              <>
                {error && (
                  <div className="p-3 rounded-lg bg-[#fdecec] border border-[#f5c2c2] text-xs text-[#b42318] flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                    {conflictDetected && (
                      <button
                        type="button"
                        onClick={loadData}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-[#f5c2c2] text-[#b42318] font-semibold flex-shrink-0 hover:bg-[#fff5f5]"
                      >
                        <RefreshCw className="w-3 h-3" /> Muat Ulang
                      </button>
                    )}
                  </div>
                )}

                {/* Submit for Review Inline Form */}
                {showSubmitBox && task.requires_approval && !isCompleted && task.review_status !== "pending_review" && (
                  <form
                    onSubmit={handleSubmitForReview}
                    className="p-3.5 rounded-xl bg-[#F7F5EF] border border-[#A7C4B2] space-y-2.5"
                  >
                    <p className="text-xs font-semibold text-[#1F4D3A] flex items-center gap-1.5">
                      <ClipboardCheck className="w-4 h-4" /> Ajukan Hasil Kerja untuk Review
                    </p>
                    <textarea
                      rows={2}
                      value={submitNote}
                      onChange={(e) => setSubmitNote(e.target.value)}
                      placeholder="Catatan pengumpulan atau ringkasan hasil kerja (opsional)..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28] focus:outline-none focus:border-[#1F4D3A]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSubmitBox(false)}
                        className="px-2.5 py-1 text-xs text-[#5A6863] hover:text-[#202B28]"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={reviewSubmitting}
                        className="px-3 py-1.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {reviewSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Kirim untuk Review
                      </button>
                    </div>
                  </form>
                )}

                {/* Pending Review / Changes Requested Banner */}
                {task.review_status === "pending_review" && !isCompleted && (
                  <div className="p-3.5 rounded-xl bg-[#EEF4FE] border border-[#C6DAFC] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1F468E] flex items-center gap-1.5">
                        <ClipboardCheck className="w-4 h-4" /> Menunggu Persetujuan Review
                      </span>
                      {task.submitted_at && (
                        <span className="text-[11px] text-[#3B5B99]">
                          Diajukan {new Date(task.submitted_at).toLocaleDateString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                        </span>
                      )}
                    </div>
                    {task.submitter && (
                      <p className="text-xs text-[#202B28]">
                        Diajukan oleh <strong>{task.submitter.name}</strong>
                        {task.review_note ? `: "${task.review_note}"` : "."}
                      </p>
                    )}
                    {canApprove ? (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows={2}
                          value={reviewNoteDraft}
                          onChange={(e) => setReviewNoteDraft(e.target.value)}
                          placeholder="Catatan persetujuan atau poin revisi..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#C6DAFC] bg-white text-xs text-[#202B28] focus:outline-none focus:border-[#1F4D3A]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={reviewSubmitting}
                            onClick={() => handleReviewDecision("approve")}
                            className="px-3 py-1.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Setujui & Selesaikan
                          </button>
                          <button
                            type="button"
                            disabled={reviewSubmitting}
                            onClick={() => handleReviewDecision("request_changes")}
                            className="px-3 py-1.5 rounded-lg bg-[#F7B896] hover:bg-[#F2A67E] text-[#202B28] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Minta Revisi
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#3B5B99]">
                        Menunggu tinjauan dari pembuat tugas atau Admin. Ketepatan waktu Anda tercatat sesuai waktu pengajuan.
                      </p>
                    )}
                  </div>
                )}

                {task.review_status === "changes_requested" && !isCompleted && (
                  <div className="p-3.5 rounded-xl bg-[#FDF0E8] border border-[#F7B896] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#6E2E14] flex items-center gap-1.5">
                        <RotateCcw className="w-4 h-4" /> Perlu Revisi (Revisi ke-{task.revision_count || 1})
                      </span>
                      {task.reviewer && (
                        <span className="text-[11px] text-[#6E2E14]">oleh {task.reviewer.name}</span>
                      )}
                    </div>
                    {task.review_note && (
                      <p className="text-xs text-[#202B28] leading-relaxed">{task.review_note}</p>
                    )}
                  </div>
                )}

                {task.parent && (
                  <button
                    type="button"
                    disabled={savingField}
                    onClick={() => navigateToRelatedTask(task.parent)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5A6863] hover:text-[#1F4D3A] disabled:opacity-50"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{savingField ? "Menyimpan perubahan..." : task.parent.title}</span>
                  </button>
                )}

                {/* Inline Editable Title */}
                <input
                  type="text"
                  value={titleDraft}
                  disabled={!canModify}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={() => {
                    if (titleDraft.trim() && titleDraft.trim() !== task.title) {
                      patchTask({ title: titleDraft.trim() })
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur()
                  }}
                  aria-label="Judul tugas"
                  className="w-full text-xl font-semibold text-[#1e1f21] bg-transparent border border-transparent hover:border-[#edeae9] focus:border-[#4573d2] focus:bg-white rounded-md px-2 py-1 -mx-2 focus:outline-none"
                />

                {/* Asana Two-Column Properties Grid dengan garis pemisah tipis per baris */}
                <div className="divide-y divide-[#EFECE3] border-y border-[#EFECE3] text-[13px]">
                  {/* Status Tugas / Subtask */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2.5">
                    <span className="col-span-4 text-xs text-[#5A6863] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Status
                    </span>
                    <div className="col-span-8 flex flex-wrap items-center gap-2">
                      <SelaSelect
                        ariaLabel="Status tugas"
                        size="sm"
                        className="min-w-[180px]"
                        value={task.status || "not_started"}
                        disabled={!canModify || savingField}
                        searchable={false}
                        onChange={(val) => {
                          if (val !== task.status) patchTask({ status: val })
                        }}
                        options={[
                          { value: "not_started", label: "Belum Dimulai", dotColor: "#8b8c8e" },
                          { value: "in_progress", label: "Sedang Dikerjakan", dotColor: "#4573d2" },
                          {
                            value: "completed",
                            label: "Selesai",
                            dotColor: "#1F4D3A",
                            disabled: task.requires_approval && !canApprove && task.status !== "completed",
                            hint: task.requires_approval && !canApprove && task.status !== "completed" ? "Gunakan tombol Ajukan Review" : undefined,
                          },
                          { value: "cancelled", label: "Dibatalkan", dotColor: "#D97A4A" },
                        ]}
                      />
                      {savingField && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#5A6863]">
                          <Loader2 className="w-3 h-3 animate-spin" /> Menyimpan...
                        </span>
                      )}
                      {!savingField && task.status === "in_progress" && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EEF4FE] text-[#1F468E]">
                          Aktif dikerjakan
                        </span>
                      )}
                    </div>
                  </div>

                  {/* PIC (Assignee) */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2.5">
                    <span className="col-span-4 text-xs text-[#5A6863] flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5" /> Penanggung Jawab
                    </span>
                    <div className="col-span-8">
                      <SelaSelect
                        ariaLabel="Penanggung Jawab"
                        size="sm"
                        className="w-full"
                        value={task.assignee_id ? String(task.assignee_id) : ""}
                        disabled={!canModify || savingField}
                        onChange={(val) => patchTask({ assignee_id: val ? Number(val) : null })}
                        options={[
                          { value: "", label: "Belum ditugaskan" },
                          ...users.map((u) => ({
                            value: String(u.id),
                            label: u.name,
                            sublabel: u.division || u.jabatan || undefined,
                          })),
                        ]}
                      />
                    </div>
                  </div>

                  {/* Tanggal Mulai */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2.5">
                    <span className="col-span-4 text-xs text-[#5A6863] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" /> Tanggal Mulai
                      {!canManageSchedule && <Lock className="w-3 h-3 text-[#8b8c8e]" title="Dikunci oleh pembuat tugas" />}
                    </span>
                    <div className="col-span-8">
                      <input
                        type="date"
                        value={startDateInputValue}
                        disabled={!canModify || !canManageSchedule}
                        onChange={(e) =>
                          patchTask({ start_date: e.target.value ? new Date(`${e.target.value}T08:00:00`).toISOString() : null })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-[#E5E1D6] hover:border-[#1F4D3A]/60 focus:border-[#1F4D3A] bg-white text-xs text-[#202B28] focus:outline-none disabled:bg-[#F7F5EF] disabled:text-[#7B8984]"
                      />
                    </div>
                  </div>

                  {/* Tenggat */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2.5">
                    <span className="col-span-4 text-xs text-[#5A6863] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" /> Tenggat
                      {!canManageSchedule && <Lock className="w-3 h-3 text-[#8b8c8e]" title="Dikunci oleh pembuat tugas" />}
                    </span>
                    <div className="col-span-8">
                      <input
                        type="date"
                        value={dueDateInputValue}
                        disabled={!canModify || !canManageSchedule}
                        onChange={(e) =>
                          patchTask({ due_date: e.target.value ? new Date(`${e.target.value}T17:00:00`).toISOString() : null })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-[#E5E1D6] hover:border-[#1F4D3A]/60 focus:border-[#1F4D3A] bg-white text-xs text-[#202B28] focus:outline-none disabled:bg-[#F7F5EF] disabled:text-[#7B8984]"
                      />
                    </div>
                  </div>

                  {/* Proyek */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2.5">
                    <span className="col-span-4 text-xs text-[#5A6863] flex items-center gap-1.5">
                      <FolderKanban className="w-3.5 h-3.5" /> Proyek
                    </span>
                    <div className="col-span-8">
                      <SelaSelect
                        ariaLabel="Proyek"
                        size="sm"
                        className="w-full"
                        value={task.project_id ? String(task.project_id) : ""}
                        disabled={!canModify || savingField}
                        onChange={(val) => patchTask({ project_id: val ? Number(val) : null })}
                        options={[
                          { value: "", label: "Tanpa Proyek" },
                          ...projects.map((p) => ({
                            value: String(p.id),
                            label: p.name,
                            dotColor: p.color || "#1F4D3A",
                          })),
                        ]}
                      />
                    </div>
                  </div>

                  {/* Prioritas & Bobot Tugas */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2.5">
                    <span className="col-span-4 text-xs text-[#5A6863] flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5" /> Prioritas & Bobot
                    </span>
                    <div className="col-span-8 flex flex-wrap items-center gap-2.5">
                      <SelaSelect
                        ariaLabel="Prioritas"
                        size="sm"
                        className="min-w-[116px]"
                        value={task.priority || "medium"}
                        disabled={!canModify || savingField}
                        searchable={false}
                        onChange={(val) => patchTask({ priority: val })}
                        options={[
                          { value: "low", label: "Rendah", dotColor: "#A7C4B2" },
                          { value: "medium", label: "Sedang", dotColor: "#7DA6F7" },
                          { value: "high", label: "Tinggi", dotColor: "#D97A4A" },
                        ]}
                      />
                      <div className="flex items-center gap-1.5 text-xs text-[#5A6863]">
                        <Target className="w-3.5 h-3.5" />
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          disabled={!canModify || !canManageSchedule}
                          defaultValue={task.story_points ?? ""}
                          key={`weight-${task.id}-${task.story_points}`}
                          onBlur={(e) => {
                            const val = e.target.value === "" ? null : parseFloat(e.target.value)
                            if (val !== task.story_points) patchTask({ story_points: val })
                          }}
                          placeholder="Bobot"
                          aria-label="Bobot tugas dalam poin"
                          className="w-16 px-2 py-1 rounded-md border border-[#edeae9] text-xs text-[#1e1f21] disabled:bg-[#F7F5EF] disabled:text-[#7B8984]"
                        />
                        <span>Poin</span>
                        {!canManageSchedule && <Lock className="w-3 h-3 text-[#8b8c8e]" title="Bobot dikunci oleh pembuat tugas" />}
                      </div>
                    </div>
                  </div>

                  {/* Wajib Review & Milestone */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2.5">
                    <span className="col-span-4 text-xs text-[#5A6863] flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" /> Persetujuan
                    </span>
                    <div className="col-span-8 flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-2 text-xs text-[#202B28]">
                        <input
                          type="checkbox"
                          checked={Boolean(task.requires_approval)}
                          disabled={!canModify || !canManageSchedule}
                          onChange={(e) => patchTask({ requires_approval: e.target.checked })}
                          className="rounded border-[#CFC9BA] accent-[#1F4D3A]"
                        />
                        <span>Wajib review</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs text-[#202B28]">
                        <input
                          type="checkbox"
                          checked={Boolean(task.is_milestone)}
                          disabled={!canModify}
                          onChange={(e) => patchTask({ is_milestone: e.target.checked })}
                          className="rounded border-[#CFC9BA] accent-[#1F4D3A]"
                        />
                        <Diamond className="w-3 h-3 text-[#1F4D3A]" />
                        <span>Milestone</span>
                      </label>
                    </div>
                  </div>

                  {/* Pengulangan (Recurring) */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2.5">
                    <span className="col-span-4 text-xs text-[#5A6863] flex items-center gap-1.5">
                      <Repeat className="w-3.5 h-3.5" /> Pengulangan
                    </span>
                    <div className="col-span-8 flex flex-wrap items-center gap-2">
                      <SelaSelect
                        ariaLabel="Pengulangan"
                        size="sm"
                        className="min-w-[150px]"
                        value={task.recurrence_type || "none"}
                        disabled={!canModify || savingField}
                        searchable={false}
                        onChange={(val) => patchTask({ recurrence_type: val })}
                        options={[
                          { value: "none", label: "Tidak berulang" },
                          { value: "daily", label: "Harian" },
                          { value: "weekly", label: "Mingguan" },
                          { value: "monthly", label: "Bulanan" },
                        ]}
                      />
                      {task.recurrence_type && task.recurrence_type !== "none" && (
                        <span className="text-[11px] text-[#5A6863]">
                          (otomatis buat jadwal baru saat selesai)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Custom Fields Proyek (Dinamis) */}
                  {activeCustomFields.length > 0 && (
                    <div className="py-2.5 space-y-2">
                      <span className="text-[11px] font-semibold text-[#1F4D3A] flex items-center gap-1.5">
                        <SlidersHorizontal className="w-3 h-3" /> Kolom Data Khusus
                      </span>
                      {activeCustomFields.map((cf) => (
                        <div key={cf.id} className="grid grid-cols-12 items-center gap-2">
                          <span className="col-span-4 text-xs text-[#5A6863] truncate" title={cf.name}>
                            {cf.name}
                          </span>
                          <div className="col-span-8">
                            {cf.field_type === "select" ? (
                              <SelaSelect
                                ariaLabel={cf.name}
                                size="sm"
                                className="w-full"
                                value={cfValueMap[cf.id] ?? ""}
                                disabled={!canModify}
                                searchable={false}
                                onChange={(val) => handleSaveCustomField(cf.id, val)}
                                options={[
                                  { value: "", label: "-" },
                                  ...(cf.options || []).map((opt) => ({ value: opt, label: opt })),
                                ]}
                              />
                            ) : (
                              <input
                                key={`dcf-${task.id}-${cf.id}-${cfValueMap[cf.id] ?? ""}`}
                                type={cf.field_type === "number" ? "number" : cf.field_type === "date" ? "date" : "text"}
                                defaultValue={cfValueMap[cf.id] ?? ""}
                                disabled={!canModify}
                                onBlur={(e) => handleSaveCustomField(cf.id, e.target.value)}
                                placeholder={`Isi ${cf.name}...`}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E1D6] bg-white text-xs text-[#202B28] focus:border-[#1F4D3A] focus:outline-none"
                              />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Label / Tag */}
                  <div className="grid grid-cols-12 items-start gap-2 py-2.5">
                    <span className="col-span-4 text-xs text-[#5A6863] flex items-center gap-1.5 pt-0.5">
                      <Tag className="w-3.5 h-3.5" /> Label
                    </span>
                    <div className="col-span-8 flex flex-wrap gap-1.5">
                      {labels.length > 0 ? (
                        labels.map((lbl) => {
                          const active = (task.labels || []).some((l) => l.id === lbl.id)
                          return (
                            <button
                              key={lbl.id}
                              type="button"
                              disabled={!canModify}
                              onClick={() => handleToggleLabel(lbl.id)}
                              className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                                active
                                  ? "text-white border-transparent"
                                  : "bg-white text-[#6d6e6f] border-[#e5e2e1] hover:bg-[#f5f3f3]"
                              }`}
                              style={active ? { backgroundColor: lbl.color } : undefined}
                            >
                              {lbl.name}
                            </button>
                          )
                        })
                      ) : (
                        <span className="text-xs text-[#8b8c8e] italic">Belum ada label</span>
                      )}
                    </div>
                  </div>

                  {/* Kolaborator / Watchers */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2.5">
                    <span className="col-span-4 text-xs text-[#5A6863] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" /> Kolaborator
                    </span>
                    <div className="col-span-8 flex items-center flex-wrap gap-1.5">
                      {(task.collaborators || []).map((c) => (
                        <img
                          key={c.id}
                          src={c.profile_photo_url}
                          alt={c.name}
                          title={`${c.name} (${c.permission})`}
                          width={24}
                          height={24}
                          className="w-6 h-6 rounded-full object-cover border border-[#e5e2e1]"
                        />
                      ))}
                      {canModify && (
                        <button
                          type="button"
                          onClick={() => onOpenFullEdit && onOpenFullEdit(task)}
                          className="text-xs text-[#4573d2] hover:underline ml-1"
                        >
                          Kelola
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Deskripsi (Rich Text + Sanitasi DOMPurify) */}
                <div>
                  <span className="block text-xs font-semibold text-[#6d6e6f] mb-1.5">
                    Deskripsi
                  </span>
                  {canModify ? (
                    <TaskRichEditor
                      value={descDraft}
                      onChange={setDescDraft}
                      onBlur={(latestHtml) => {
                        if (latestHtml !== (task.description || "")) {
                          patchTask({ description: latestHtml })
                        }
                      }}
                      placeholder="Tambahkan detail pekerjaan..."
                      minHeight="96px"
                    />
                  ) : task.description ? (
                    <div
                      className="prose prose-sm max-w-none px-3 py-2.5 rounded-lg border border-[#edeae9] bg-[#FAF9F5] text-[13px] text-[#202B28] leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                      dangerouslySetInnerHTML={{ __html: formatTaskDescriptionHtml(task.description) }}
                    />
                  ) : (
                    <p className="text-xs text-[#8b8c8e] italic">Tidak ada deskripsi.</p>
                  )}
                </div>

                {/* Inline Subtasks Checklist (Asana signature!) */}
                {!task.parent_task_id && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#6d6e6f]">
                        Subtasks ({(task.children || []).filter((c) => c.status === "completed").length}/
                        {(task.children || []).length})
                      </span>
                      <span className="text-xs font-semibold text-[#25a26b]">{task.progress_percent ?? 0}%</span>
                    </div>

                    <div className="border-t border-b border-[#edeae9] divide-y divide-[#edeae9]">
                      {(task.children || []).map((child) => {
                        const done = child.status === "completed"
                        return (
                          <div key={child.id} className="flex items-center gap-2.5 py-2 hover:bg-[#f9f8f8] px-1">
                            <button
                              type="button"
                              disabled={!canModify || togglingSubtaskId === child.id}
                              onClick={() => handleToggleSubtask(child)}
                              aria-label={done ? `Buka kembali ${child.title}` : `Selesaikan ${child.title}`}
                              className="flex-shrink-0"
                            >
                              {togglingSubtaskId === child.id ? (
                                <Loader2 className="w-4 h-4 animate-spin text-[#4573d2]" />
                              ) : (
                                <CheckCircle2
                                  className={`w-4 h-4 transition-colors ${
                                    done ? "text-[#25a26b] fill-[#e7f7ef]" : "text-[#a9a5a4] hover:text-[#25a26b]"
                                  }`}
                                />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => navigateToRelatedTask(child)}
                              className={`flex-1 text-left text-[13px] truncate ${
                                done ? "line-through text-[#8b8c8e]" : "text-[#1e1f21] hover:text-[#1F4D3A]"
                              }`}
                            >
                              {child.title}
                            </button>
                            {child.assignee && (
                              <img
                                src={child.assignee.profile_photo_url}
                                alt={child.assignee.name}
                                title={child.assignee.name}
                                width={20}
                                height={20}
                                className="w-5 h-5 rounded-full object-cover flex-shrink-0"
                              />
                            )}
                          </div>
                        )
                      })}

                      {canModify && (
                        <form onSubmit={handleInlineAddSubtask} className="flex items-center gap-2 py-2 px-1">
                          <Plus className="w-4 h-4 text-[#8b8c8e] flex-shrink-0" />
                          <input
                            type="text"
                            value={newSubtaskTitle}
                            onChange={(e) => setNewSubtaskTitle(e.target.value)}
                            placeholder="Tambah subtask lalu tekan Enter..."
                            disabled={addingSubtask}
                            className="flex-1 text-[13px] bg-transparent focus:outline-none text-[#1e1f21] placeholder:text-[#8b8c8e]"
                          />
                          {newSubtaskTitle.trim() && (
                            <button
                              type="submit"
                              disabled={addingSubtask}
                              className="px-2.5 py-1 rounded bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold"
                            >
                              Tambah
                            </button>
                          )}
                        </form>
                      )}
                    </div>
                  </div>
                )}

                {/* Dependensi Tugas (Blocked By / Syarat Tugas Lain) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#5A6863] flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5" /> Dependensi (Menunggu Tugas Lain)
                    </span>
                    {task.is_blocked && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FDF0E8] text-[#9A3412]">
                        Terhalang
                      </span>
                    )}
                  </div>

                  {(task.dependencies || []).length > 0 ? (
                    <div className="border border-[#E5E1D6] rounded-lg divide-y divide-[#E5E1D6] bg-[#FAF9F5]">
                      {task.dependencies.map((dep) => {
                        const depDone = dep.status === "completed"
                        return (
                          <div key={dep.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                            <button
                              type="button"
                              onClick={() => onSelectTask && onSelectTask(dep)}
                              className="flex items-center gap-2 min-w-0 text-left hover:text-[#1F4D3A]"
                            >
                              <CheckCircle2
                                className={`w-3.5 h-3.5 flex-shrink-0 ${
                                  depDone ? "text-[#1F4D3A]" : "text-[#D97A4A]"
                                }`}
                              />
                              <span className={`truncate ${depDone ? "line-through text-[#7B8984]" : "text-[#202B28] font-medium"}`}>
                                {dep.title}
                              </span>
                            </button>
                            {canModify && (
                              <button
                                type="button"
                                disabled={depBusy}
                                onClick={() => handleRemoveDependency(dep.id)}
                                aria-label={`Hapus dependensi ${dep.title}`}
                                className="text-[#7B8984] hover:text-[#B42318] p-0.5 flex-shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-[#7B8984]">Belum ada tugas pendahulu yang menjadi syarat.</p>
                  )}

                  {canModify && depCandidates.length > 0 && (
                    <div className="flex items-center gap-2 pt-1">
                      <SelaSelect
                        ariaLabel="Pilih tugas pendahulu"
                        size="sm"
                        className="flex-1"
                        value={selectedDepId}
                        placeholder="Tambah syarat tugas pendahulu..."
                        onChange={(val) => setSelectedDepId(val)}
                        options={depCandidates.map((cand) => ({
                          value: String(cand.id),
                          label: cand.title,
                        }))}
                      />
                      <button
                        type="button"
                        disabled={!selectedDepId || depBusy}
                        onClick={handleAddDependency}
                        className="px-2.5 py-1.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold disabled:opacity-40"
                      >
                        Tambah
                      </button>
                    </div>
                  )}

                  {(task.dependents || []).length > 0 && (
                    <p className="text-[11px] text-[#5A6863] pt-1">
                      Menjadi syarat bagi:{" "}
                      {task.dependents.map((d, i) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => onSelectTask && onSelectTask(d)}
                          className="font-semibold text-[#1F4D3A] hover:underline mr-1.5"
                        >
                          {d.title}
                          {i < task.dependents.length - 1 ? "," : ""}
                        </button>
                      ))}
                    </p>
                  )}
                </div>

                {/* Link input & Attachments */}
                {showLinkInput && (
                  <form onSubmit={handleAddLink} className="flex gap-2">
                    <input
                      type="url"
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      placeholder="https://..."
                      required
                      className="flex-1 px-3 py-1.5 border border-[#cfcbca] rounded-md text-xs"
                    />
                    <button type="submit" className="px-3 py-1.5 bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] rounded-md text-xs font-semibold">
                      Simpan
                    </button>
                  </form>
                )}

                {task.attachments?.length > 0 && (
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-[#6d6e6f]">Lampiran</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {task.attachments.map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between gap-2 p-2 rounded-lg border border-[#edeae9] bg-[#f9f8f8]"
                        >
                          {att.type === "image" ? (
                            <button
                              type="button"
                              onClick={() => setLightboxImage(resolveMediaUrl(att.file_url))}
                              className="flex items-center gap-2 min-w-0 text-left text-xs font-medium text-[#1e1f21] hover:text-[#1F4D3A]"
                            >
                              <ImageIcon className="w-3.5 h-3.5 text-[#1F4D3A] flex-shrink-0" />
                              <span className="truncate">{att.original_name}</span>
                            </button>
                          ) : (
                            <a
                              href={resolveMediaUrl(att.file_url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 min-w-0 text-xs font-medium text-[#1e1f21] hover:text-[#1F4D3A]"
                            >
                              {att.type === "link" ? (
                                <LinkIcon className="w-3.5 h-3.5 text-[#4573d2] flex-shrink-0" />
                              ) : (
                                <FileIcon className="w-3.5 h-3.5 text-[#6d6e6f] flex-shrink-0" />
                              )}
                              <span className="truncate">{att.original_name}</span>
                            </a>
                          )}
                          {canModify && (
                            <button
                              type="button"
                              onClick={() => handleDeleteAttachment(att.id)}
                              aria-label="Hapus lampiran"
                              className="text-[#8b8c8e] hover:text-red-600 p-0.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Comments & Activity Toggle */}
                <div className="pt-3 border-t border-[#edeae9]">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold text-[#6d6e6f]">
                      {showActivities ? "Riwayat Aktivitas" : "Diskusi & Komentar"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowActivities((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1F4D3A] hover:underline"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      {showActivities ? "Lihat Komentar" : `Riwayat (${activities.length})`}
                    </button>
                  </div>

                  {showActivities ? (
                    <ul className="space-y-2.5">
                      {activities.map((a) => (
                        <li key={a.id} className="text-xs text-[#6d6e6f] flex justify-between gap-2 py-1 border-b border-[#f5f3f3]">
                          <span>
                            <strong className="text-[#1e1f21]">{a.user?.name}</strong> {a.description}
                          </span>
                          <span className="text-[#8b8c8e] flex-shrink-0">{a.created_at}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <CommentSection taskId={task.id} currentUser={currentUser} task={task} users={users} />
                  )}
                </div>
              </>
            ) : null}
          </div>
        </aside>
      </div>

      <ImageLightbox imageUrl={lightboxImage} onClose={() => setLightboxImage(null)} />
    </>
  )
}
