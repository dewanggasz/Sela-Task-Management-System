import { useState, useEffect, useRef } from "react"
import CollaboratorInput from "./CollaboratorInput"
import { getTasks, uploadAttachment, addLinkAttachment, deleteAttachment, createLabel } from "../services/api"
import {
  Paperclip,
  Link,
  Trash2,
  Loader2,
  ImageIcon,
  FileIcon,
  Zap,
  Share2,
  Target,
  Calendar,
  Clock,
  AlertCircle,
  FolderKanban,
  UserCheck,
  Tag,
  Plus,
  Lock,
  ShieldCheck,
  Repeat,
  Diamond,
  SlidersHorizontal,
} from "lucide-react"

const AttachmentItem = ({ attachment, onDelete, isDeleting }) => {
  const getIcon = () => {
    if (attachment.type === "image") return <ImageIcon className="w-4 h-4 text-[#7c3aed]" aria-hidden="true" />
    if (attachment.type === "link") return <Link className="w-4 h-4 text-[#4573d2]" aria-hidden="true" />
    return <FileIcon className="w-4 h-4 text-[#6d6e6f]" aria-hidden="true" />
  }
  return (
    <div className="flex items-center justify-between p-2.5 bg-[#f9f8f8] border border-[#edeae9] rounded-lg">
      <div className="flex items-center gap-2 min-w-0">
        {getIcon()}
        <a
          href={attachment.file_url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-[#1e1f21] hover:underline truncate font-medium"
          title={attachment.original_name}
        >
          {attachment.original_name}
        </a>
      </div>
      <button
        type="button"
        onClick={() => onDelete(attachment.id)}
        disabled={isDeleting}
        aria-label={`Hapus lampiran ${attachment.original_name}`}
        className="text-[#8b8c8e] hover:text-red-600 p-1 rounded flex-shrink-0 disabled:opacity-50"
      >
        {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
      </button>
    </div>
  )
}

const formatDateTimeLocal = (isoString) => {
  if (!isoString) return { date: "", time: "" }
  const date = new Date(isoString)
  if (isNaN(date.getTime())) return { date: "", time: "" }
  return {
    date: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
    time: `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`,
  }
}

const LABEL_COLORS = ["#1F4D3A", "#7DA6F7", "#D97A4A", "#5A8F73", "#6B5CA5", "#202B28"]

export default function TaskForm({
  onSubmit,
  onCancel,
  task,
  users = [],
  projects = [],
  labels = [],
  onLabelsChanged,
  currentUser,
  onAttachmentUpdate,
  initialParentId = null,
  initialProjectId = null,
  initialColumnId = null,
  isFormOpen,
}) {
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [status, setStatus] = useState("not_started")
  const [startDateValue, setStartDateValue] = useState("")
  const [dueDateValue, setDueDateValue] = useState("")
  const [dueTimeValue, setDueTimeValue] = useState("")
  const [priority, setPriority] = useState("medium")
  const [projectId, setProjectId] = useState("")
  const [columnId, setColumnId] = useState("")
  const [assigneeId, setAssigneeId] = useState("")
  const [requiresApproval, setRequiresApproval] = useState(false)
  const [isMilestone, setIsMilestone] = useState(false)
  const [recurrenceType, setRecurrenceType] = useState("none")
  const [recurrenceInterval, setRecurrenceInterval] = useState("1")
  const [recurrenceEndDate, setRecurrenceEndDate] = useState("")
  const [customFieldMap, setCustomFieldMap] = useState({})
  const [selectedLabelIds, setSelectedLabelIds] = useState([])
  const [collaborators, setCollaborators] = useState([])
  const [updateMessage, setUpdateMessage] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState("")

  const [parentTaskId, setParentTaskId] = useState("")
  const [potentialParents, setPotentialParents] = useState([])
  const [loadingParents, setLoadingParents] = useState(false)
  const [storyPoints, setStoryPoints] = useState("")

  const canManageSchedule = !task || task.can_manage_schedule !== false

  const [newLabelName, setNewLabelName] = useState("")
  const [newLabelColor, setNewLabelColor] = useState(LABEL_COLORS[0])
  const [creatingLabel, setCreatingLabel] = useState(false)

  const [linkUrl, setLinkUrl] = useState("")
  const [isUploading, setIsUploading] = useState(false)
  const [isAddingLink, setIsAddingLink] = useState(false)
  const [deletingAttachmentId, setDeletingAttachmentId] = useState(null)
  const [attachmentError, setAttachmentError] = useState("")
  const fileInputRef = useRef(null)

  useEffect(() => {
    setFormError("")
    if (task) {
      setTitle(task.title || "")
      setDescription(task.description || "")
      setStatus(task.status || "not_started")
      setStartDateValue(formatDateTimeLocal(task.start_date).date)
      const { date, time } = formatDateTimeLocal(task.due_date)
      setDueDateValue(date)
      setDueTimeValue(time)
      setPriority(task.priority || "medium")
      setProjectId(task.project_id ? String(task.project_id) : "")
      setColumnId(task.column_id ? String(task.column_id) : "")
      setAssigneeId(task.assignee_id ? String(task.assignee_id) : "")
      setRequiresApproval(Boolean(task.requires_approval))
      setIsMilestone(Boolean(task.is_milestone))
      setRecurrenceType(task.recurrence_type || "none")
      setRecurrenceInterval(String(task.recurrence_interval || 1))
      setRecurrenceEndDate(task.recurrence_end_date || "")
      const cfObj = {}
      ;(task.custom_field_values || []).forEach((v) => {
        cfObj[v.custom_field_id] = v.value ?? ""
      })
      setCustomFieldMap(cfObj)
      setParentTaskId(task.parent_task_id ? String(task.parent_task_id) : "")
      setStoryPoints(task.story_points !== null && task.story_points !== undefined ? String(task.story_points) : "")
      setSelectedLabelIds((task.labels || []).map((l) => l.id))
      const existingCollaborators =
        task.collaborators
          ?.filter((c) => c.id !== task.user?.id && c.id !== task.assignee_id)
          .map((c) => ({ user_id: c.id, name: c.name, permission: c.permission })) || []
      setCollaborators(existingCollaborators)
    } else {
      setTitle("")
      setDescription("")
      setStatus("not_started")
      setStartDateValue("")
      setDueDateValue("")
      setDueTimeValue("")
      setPriority("medium")
      setProjectId(initialProjectId && initialProjectId !== "all" && initialProjectId !== "none" ? String(initialProjectId) : "")
      setColumnId(initialColumnId ? String(initialColumnId) : "")
      setAssigneeId(currentUser?.id ? String(currentUser.id) : "")
      setRequiresApproval(false)
      setIsMilestone(false)
      setRecurrenceType("none")
      setRecurrenceInterval("1")
      setRecurrenceEndDate("")
      setCustomFieldMap({})
      setParentTaskId(initialParentId ? String(initialParentId) : "")
      setStoryPoints("")
      setSelectedLabelIds([])
      setCollaborators([])
    }
    setUpdateMessage("")
  }, [task, initialParentId, initialProjectId, initialColumnId, currentUser?.id])

  useEffect(() => {
    if (!isFormOpen) return
    let active = true
    setLoadingParents(true)
    getTasks({ is_parent_candidate: true })
      .then((res) => {
        if (active) setPotentialParents((res.data.data || []).filter((p) => p.id !== task?.id))
      })
      .catch(console.error)
      .finally(() => {
        if (active) setLoadingParents(false)
      })
    return () => {
      active = false
    }
  }, [isFormOpen, task?.id])

  const selectedProject = projects.find((p) => String(p.id) === String(projectId))
  const projectColumns = selectedProject?.columns || []
  const projectCustomFields = selectedProject?.custom_fields || []

  const toggleLabel = (id) => {
    setSelectedLabelIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  const handleQuickCreateLabel = async () => {
    if (!newLabelName.trim()) return
    setCreatingLabel(true)
    try {
      const res = await createLabel({
        name: newLabelName.trim(),
        color: newLabelColor,
        project_id: projectId ? Number(projectId) : null,
      })
      setNewLabelName("")
      setSelectedLabelIds((prev) => [...prev, res.data.data.id])
      if (onLabelsChanged) onLabelsChanged()
    } finally {
      setCreatingLabel(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsSubmitting(true)
    setFormError("")
    if (!title.trim()) {
      setFormError("Judul tugas tidak boleh kosong.")
      setIsSubmitting(false)
      return
    }

    let dueDateISO = null
    if (dueDateValue) {
      const localDateTime = new Date(`${dueDateValue}T${dueTimeValue || "17:00"}:00`)
      if (isNaN(localDateTime.getTime())) {
        setFormError("Format tanggal atau waktu tidak valid.")
        setIsSubmitting(false)
        return
      }
      dueDateISO = localDateTime.toISOString()
    }

    let startDateISO = null
    if (startDateValue) {
      const localStart = new Date(`${startDateValue}T08:00:00`)
      if (isNaN(localStart.getTime())) {
        setFormError("Format tanggal mulai tidak valid.")
        setIsSubmitting(false)
        return
      }
      startDateISO = localStart.toISOString()
    }

    if (startDateISO && dueDateISO && new Date(dueDateISO) < new Date(startDateISO)) {
      setFormError("Tanggal tenggat tidak boleh lebih awal dari tanggal mulai.")
      setIsSubmitting(false)
      return
    }

    if (!task && requiresApproval && status === "completed") {
      setFormError("Tugas yang mewajibkan persetujuan tidak dapat langsung dibuat dalam status Selesai.")
      setIsSubmitting(false)
      return
    }

    const payload = {
      title: title.trim(),
      description,
      status,
      priority,
      is_milestone: isMilestone,
      recurrence_type: recurrenceType,
      recurrence_interval: Math.max(1, parseInt(recurrenceInterval || "1", 10) || 1),
      recurrence_end_date: recurrenceType !== "none" && recurrenceEndDate ? recurrenceEndDate : null,
      project_id: projectId ? Number(projectId) : null,
      column_id: projectId && columnId ? Number(columnId) : null,
      assignee_id: assigneeId ? Number(assigneeId) : null,
      parent_task_id: parentTaskId ? Number(parentTaskId) : null,
      label_ids: selectedLabelIds,
      custom_field_values: projectCustomFields.map((cf) => ({
        custom_field_id: cf.id,
        value: customFieldMap[cf.id] ?? "",
      })),
      collaborators: collaborators.map((c) => ({ user_id: c.user_id, permission: c.permission })),
      update_message: updateMessage || null,
    }

    if (canManageSchedule) {
      payload.start_date = startDateISO
      payload.due_date = dueDateISO
      payload.story_points = storyPoints !== "" && !isNaN(parseFloat(storyPoints)) ? parseFloat(storyPoints) : null
      payload.requires_approval = requiresApproval
    }
    if (task?.updated_at) {
      payload.expected_updated_at = task.updated_at
    }

    try {
      await onSubmit(payload)
    } catch (err) {
      const backendErrors = err.response?.data?.errors
      setFormError(
        backendErrors
          ? Object.values(backendErrors).flat().join(" ")
          : err.response?.data?.message || "Gagal menyimpan tugas."
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file || !task?.id) return
    setAttachmentError("")
    setIsUploading(true)
    try {
      await uploadAttachment(task.id, file)
      if (onAttachmentUpdate) onAttachmentUpdate()
    } catch {
      setAttachmentError("Gagal unggah. Maks 5MB.")
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  const handleAddLink = async () => {
    if (!linkUrl.trim() || !task?.id) return
    setAttachmentError("")
    setIsAddingLink(true)
    try {
      await addLinkAttachment(task.id, linkUrl.trim())
      setLinkUrl("")
      if (onAttachmentUpdate) onAttachmentUpdate()
    } catch {
      setAttachmentError("URL tidak valid.")
    } finally {
      setIsAddingLink(false)
    }
  }

  const handleDeleteAttachment = async (attachmentId) => {
    if (!window.confirm("Hapus lampiran ini?")) return
    setDeletingAttachmentId(attachmentId)
    try {
      await deleteAttachment(attachmentId)
      if (onAttachmentUpdate) onAttachmentUpdate()
    } finally {
      setDeletingAttachmentId(null)
    }
  }

  const inputCls =
    "w-full px-3 py-2 border border-[#cfcbca] rounded-lg bg-white text-[13px] text-[#1e1f21] placeholder:text-[#8b8c8e] focus:outline-none focus:border-[#1e1f21]"

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {formError && (
        <div role="alert" className="flex items-start gap-2 p-3 bg-[#fdecec] border border-[#f5c2c2] text-[#b42318] rounded-lg text-xs">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{formError}</span>
        </div>
      )}

      <div>
        <label htmlFor="task-title" className="block text-xs font-medium text-[#1e1f21] mb-1">
          Judul Tugas
        </label>
        <input
          id="task-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={inputCls}
          placeholder="Contoh: Finalisasi proposal klien Q2"
          required
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="task-project" className="block text-xs font-medium text-[#1e1f21] mb-1 flex items-center gap-1.5">
            <FolderKanban className="w-3.5 h-3.5 text-[#6d6e6f]" /> Proyek / Board
          </label>
          <select
            id="task-project"
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value)
              setColumnId("")
            }}
            className={inputCls}
          >
            <option value="">Tanpa Proyek</option>
            {projects.map((proj) => (
              <option key={proj.id} value={proj.id}>
                {proj.name}
              </option>
            ))}
          </select>
        </div>

        {projectColumns.length > 0 ? (
          <div>
            <label htmlFor="task-column" className="block text-xs font-medium text-[#1e1f21] mb-1">
              Bagian / Kolom Board
            </label>
            <select
              id="task-column"
              value={columnId}
              onChange={(e) => {
                const cid = e.target.value
                setColumnId(cid)
                const col = projectColumns.find((c) => String(c.id) === String(cid))
                if (col) setStatus(col.status_mapping)
              }}
              className={inputCls}
            >
              <option value="">Otomatis sesuai status</option>
              {projectColumns.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <label htmlFor="task-status" className="block text-xs font-medium text-[#1e1f21] mb-1">
              Status
            </label>
            <select id="task-status" value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
              <option value="not_started">Belum Dimulai</option>
              <option value="in_progress">Dikerjakan</option>
              <option value="completed">Selesai</option>
              <option value="cancelled">Dibatalkan</option>
            </select>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="task-assignee" className="block text-xs font-medium text-[#1e1f21] mb-1 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-[#6d6e6f]" /> Penanggung Jawab (PIC)
          </label>
          <select id="task-assignee" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={inputCls}>
            <option value="">Belum ditetapkan</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} {u.division ? `(${u.division})` : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="task-parent" className="block text-xs font-medium text-[#1e1f21] mb-1 flex items-center gap-1.5">
            <Share2 className="w-3.5 h-3.5 text-[#6d6e6f]" /> Induk Tugas (Opsional)
          </label>
          <select
            id="task-parent"
            value={parentTaskId}
            onChange={(e) => setParentTaskId(e.target.value)}
            disabled={loadingParents}
            className={inputCls}
          >
            <option value="">(Tugas Utama)</option>
            {potentialParents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="task-priority" className="block text-xs font-medium text-[#1e1f21] mb-1 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-[#6d6e6f]" /> Prioritas
          </label>
          <select id="task-priority" value={priority} onChange={(e) => setPriority(e.target.value)} className={inputCls}>
            <option value="low">Rendah</option>
            <option value="medium">Sedang</option>
            <option value="high">Tinggi</option>
          </select>
        </div>

        <div>
          <label htmlFor="task-weight" className="block text-xs font-medium text-[#1e1f21] mb-1 flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-[#6d6e6f]" /> Bobot Tugas (Poin)
            {!canManageSchedule && <Lock className="w-3 h-3 text-[#8b8c8e]" title="Dikunci oleh pembuat tugas" />}
          </label>
          <input
            id="task-weight"
            type="number"
            step="0.5"
            min="0"
            value={storyPoints}
            disabled={!canManageSchedule}
            onChange={(e) => setStoryPoints(e.target.value)}
            className={`${inputCls} disabled:bg-[#F7F5EF] disabled:text-[#7B8984]`}
            placeholder="Contoh: 3 (1 = ringan, 5 = kompleks)"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div>
          <label htmlFor="task-start-date" className="block text-xs font-medium text-[#1e1f21] mb-1 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#6d6e6f]" /> Tanggal Mulai
            {!canManageSchedule && <Lock className="w-3 h-3 text-[#8b8c8e]" />}
          </label>
          <input
            id="task-start-date"
            type="date"
            value={startDateValue}
            disabled={!canManageSchedule}
            onChange={(e) => setStartDateValue(e.target.value)}
            className={`${inputCls} disabled:bg-[#F7F5EF] disabled:text-[#7B8984]`}
          />
        </div>

        <div>
          <label htmlFor="task-due-date" className="block text-xs font-medium text-[#1e1f21] mb-1 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#6d6e6f]" /> Tenggat
            {!canManageSchedule && <Lock className="w-3 h-3 text-[#8b8c8e]" />}
          </label>
          <input
            id="task-due-date"
            type="date"
            value={dueDateValue}
            disabled={!canManageSchedule}
            onChange={(e) => setDueDateValue(e.target.value)}
            className={`${inputCls} disabled:bg-[#F7F5EF] disabled:text-[#7B8984]`}
          />
        </div>

        <div>
          <label htmlFor="task-due-time" className="block text-xs font-medium text-[#1e1f21] mb-1 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#6d6e6f]" /> Jam Tenggat
          </label>
          <input
            id="task-due-time"
            type="time"
            value={dueTimeValue}
            disabled={!canManageSchedule || !dueDateValue}
            onChange={(e) => setDueTimeValue(e.target.value)}
            className={`${inputCls} disabled:bg-[#F7F5EF] disabled:text-[#7B8984]`}
          />
        </div>
      </div>

      {/* Wajib Review, Milestone & Recurring */}
      <div className="p-3 rounded-lg bg-[#F7F5EF] border border-[#E5E1D6] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={requiresApproval}
              disabled={!canManageSchedule}
              onChange={(e) => setRequiresApproval(e.target.checked)}
              className="mt-0.5 rounded border-[#CFC9BA] accent-[#1F4D3A]"
            />
            <span className="text-xs text-[#202B28]">
              <span className="font-semibold inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#1F4D3A]" /> Wajib Review & Persetujuan Sebelum Selesai
              </span>
              <span className="block text-[11px] text-[#5A6863] mt-0.5">
                PIC mengajukan hasil kerja untuk ditinjau terlebih dahulu.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isMilestone}
              onChange={(e) => setIsMilestone(e.target.checked)}
              className="mt-0.5 rounded border-[#CFC9BA] accent-[#1F4D3A]"
            />
            <span className="text-xs text-[#202B28]">
              <span className="font-semibold inline-flex items-center gap-1">
                <Diamond className="w-3.5 h-3.5 text-[#1F4D3A]" /> Tandai sebagai Milestone
              </span>
              <span className="block text-[11px] text-[#5A6863] mt-0.5">
                Tampil sebagai penanda berlian target utama di Timeline.
              </span>
            </span>
          </label>
        </div>

        {/* Tugas Berulang (Recurring) */}
        <div className="pt-2.5 border-t border-[#E5E1D6] grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label htmlFor="task-recurrence" className="block text-[11px] font-semibold text-[#202B28] mb-1 flex items-center gap-1">
              <Repeat className="w-3 h-3 text-[#1F4D3A]" /> Pengulangan Tugas
            </label>
            <select
              id="task-recurrence"
              value={recurrenceType}
              onChange={(e) => setRecurrenceType(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
            >
              <option value="none">Tidak berulang</option>
              <option value="daily">Harian</option>
              <option value="weekly">Mingguan</option>
              <option value="monthly">Bulanan</option>
            </select>
          </div>
          {recurrenceType !== "none" && (
            <>
              <div>
                <label htmlFor="task-rec-interval" className="block text-[11px] font-semibold text-[#202B28] mb-1">
                  Setiap (Interval)
                </label>
                <input
                  id="task-rec-interval"
                  type="number"
                  min="1"
                  max="365"
                  value={recurrenceInterval}
                  onChange={(e) => setRecurrenceInterval(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
                />
              </div>
              <div>
                <label htmlFor="task-rec-end" className="block text-[11px] font-semibold text-[#202B28] mb-1">
                  Berakhir Tanggal (Opsional)
                </label>
                <input
                  id="task-rec-end"
                  type="date"
                  value={recurrenceEndDate}
                  onChange={(e) => setRecurrenceEndDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
                />
              </div>
            </>
          )}
        </div>

        {!canManageSchedule && (
          <p className="pt-2 border-t border-[#E5E1D6] text-[11px] text-[#6E2E14] flex items-center gap-1.5">
            <Lock className="w-3 h-3 flex-shrink-0" />
            Tanggal, bobot tugas, dan aturan review hanya dapat diubah oleh pembuat tugas atau Admin untuk menjaga objektivitas KPI.
          </p>
        )}
      </div>

      {/* Custom Fields Proyek (Dinamis) */}
      {projectCustomFields.length > 0 && (
        <div className="p-3 rounded-lg bg-[#FAF9F5] border border-[#E5E1D6] space-y-2.5">
          <span className="block text-xs font-semibold text-[#1F4D3A] flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" /> Kolom Data Khusus ({selectedProject?.name})
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {projectCustomFields.map((cf) => (
              <div key={cf.id}>
                <label htmlFor={`cf-${cf.id}`} className="block text-[11px] font-medium text-[#202B28] mb-1">
                  {cf.name}
                </label>
                {cf.field_type === "select" ? (
                  <select
                    id={`cf-${cf.id}`}
                    value={customFieldMap[cf.id] ?? ""}
                    onChange={(e) => setCustomFieldMap((prev) => ({ ...prev, [cf.id]: e.target.value }))}
                    className={inputCls}
                  >
                    <option value="">Pilih {cf.name}...</option>
                    {(cf.options || []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`cf-${cf.id}`}
                    type={cf.field_type === "number" ? "number" : cf.field_type === "date" ? "date" : "text"}
                    value={customFieldMap[cf.id] ?? ""}
                    onChange={(e) => setCustomFieldMap((prev) => ({ ...prev, [cf.id]: e.target.value }))}
                    placeholder={`Isi ${cf.name}...`}
                    className={inputCls}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <span className="block text-xs font-medium text-[#1e1f21] mb-1.5 flex items-center gap-1.5">
          <Tag className="w-3.5 h-3.5 text-[#6d6e6f]" /> Label / Tag
        </span>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {labels.map((lbl) => {
            const active = selectedLabelIds.includes(lbl.id)
            return (
              <button
                key={lbl.id}
                type="button"
                onClick={() => toggleLabel(lbl.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                  active ? "text-white border-transparent" : "bg-white text-[#6d6e6f] border-[#e5e2e1] hover:bg-[#f5f3f3]"
                }`}
                style={active ? { backgroundColor: lbl.color } : undefined}
              >
                {!active && <span className="w-2 h-2 rounded-full" style={{ backgroundColor: lbl.color }} />}
                {lbl.name}
              </button>
            )
          })}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newLabelName}
            onChange={(e) => setNewLabelName(e.target.value)}
            placeholder="Label baru..."
            className="flex-1 px-2.5 py-1.5 border border-[#cfcbca] rounded-lg text-xs"
          />
          <div className="flex items-center gap-1">
            {LABEL_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewLabelColor(c)}
                aria-label={`Warna ${c}`}
                className={`w-4 h-4 rounded-full ${newLabelColor === c ? "ring-2 ring-offset-1 ring-[#1e1f21]" : ""}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={handleQuickCreateLabel}
            disabled={creatingLabel || !newLabelName.trim()}
            className="px-2.5 py-1.5 border border-[#cfcbca] bg-white hover:bg-[#f5f3f3] text-[#1e1f21] rounded-lg text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40"
          >
            <Plus className="w-3 h-3" /> Tambah
          </button>
        </div>
      </div>

      <div>
        <label htmlFor="task-desc" className="block text-xs font-medium text-[#1e1f21] mb-1">
          Deskripsi
        </label>
        <textarea
          id="task-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className={inputCls}
          placeholder="Jelaskan detail pekerjaan..."
        />
      </div>

      <CollaboratorInput
        allUsers={users}
        collaborators={collaborators}
        setCollaborators={setCollaborators}
        currentUser={currentUser}
      />

      {task && (
        <div>
          <label htmlFor="task-update-note" className="block text-xs font-medium text-[#1e1f21] mb-1">
            Catatan Pembaruan (Opsional)
          </label>
          <input
            id="task-update-note"
            type="text"
            value={updateMessage}
            onChange={(e) => setUpdateMessage(e.target.value)}
            placeholder="Catat perubahan di riwayat aktivitas..."
            className={inputCls}
          />
        </div>
      )}

      {task && (
        <div className="pt-3 border-t border-[#edeae9] space-y-2.5">
          <span className="block text-xs font-semibold text-[#1e1f21]">Lampiran</span>
          {attachmentError && <p className="text-xs text-[#b42318]">{attachmentError}</p>}
          <div className="space-y-1.5 max-h-36 overflow-y-auto custom-scrollbar">
            {task.attachments?.length > 0 ? (
              task.attachments.map((att) => (
                <AttachmentItem
                  key={att.id}
                  attachment={att}
                  onDelete={handleDeleteAttachment}
                  isDeleting={deletingAttachmentId === att.id}
                />
              ))
            ) : (
              <p className="text-xs text-[#8b8c8e]">Belum ada lampiran.</p>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1 flex gap-1.5">
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="Tempel tautan (https://...)"
                className="flex-1 px-2.5 py-1.5 border border-[#cfcbca] rounded-lg text-xs"
              />
              <button
                type="button"
                onClick={handleAddLink}
                disabled={isAddingLink}
                className="px-3 py-1.5 bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] rounded-lg text-xs font-medium"
              >
                {isAddingLink ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Tambah"}
              </button>
            </div>
            <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileChange} />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="px-3 py-1.5 border border-[#cfcbca] bg-white hover:bg-[#f5f3f3] text-[#1e1f21] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              {isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Paperclip className="w-3.5 h-3.5" />}
              Unggah File
            </button>
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-3 border-t border-[#edeae9]">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 border border-[#cfcbca] bg-white text-[#1e1f21] rounded-lg hover:bg-[#f5f3f3] text-xs font-medium"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-4 py-2 bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] rounded-lg disabled:opacity-50 text-xs font-medium inline-flex items-center gap-1.5"
        >
          {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {task ? "Simpan Perubahan" : "Buat Tugas"}
        </button>
      </div>
    </form>
  )
}
