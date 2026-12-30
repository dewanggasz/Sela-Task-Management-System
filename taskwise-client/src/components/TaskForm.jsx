import { useState, useEffect, useRef, useMemo } from "react"
import CollaboratorInput from "./CollaboratorInput"
import TaskRichEditor from "./TaskRichEditor"
import SelaSelect from "./SelaSelect"
import {
  getTasks,
  uploadAttachment,
  addLinkAttachment,
  deleteAttachment,
  createLabel,
  getTaskTemplates,
  createTaskTemplate,
  deleteTaskTemplate,
  resolveMediaUrl,
} from "../services/api"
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
  ListChecks,
  Link2,
  Sparkles,
  BookmarkPlus,
  X,
  Upload,
  CheckCircle2,
} from "lucide-react"

const AttachmentItem = ({ attachment, onDelete, isDeleting }) => {
  const getIcon = () => {
    if (attachment.type === "image") return <ImageIcon className="w-4 h-4 text-[#1F4D3A]" aria-hidden="true" />
    if (attachment.type === "link") return <Link className="w-4 h-4 text-[#4573d2]" aria-hidden="true" />
    return <FileIcon className="w-4 h-4 text-[#6d6e6f]" aria-hidden="true" />
  }
  const href = attachment.type === "link" ? attachment.file_url : resolveMediaUrl(attachment.file_url)
  return (
    <div className="flex items-center justify-between p-2.5 bg-[#FAF9F5] border border-[#E5E1D6] rounded-lg">
      <div className="flex items-center gap-2 min-w-0">
        {getIcon()}
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-[#202B28] hover:underline truncate font-medium"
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
        className="text-[#7B8984] hover:text-[#b42318] p-1 rounded flex-shrink-0 disabled:opacity-50"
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

const formatBytes = (bytes) => {
  if (!bytes) return "0 KB"
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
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
  const [submitStatusText, setSubmitStatusText] = useState("")
  const [formError, setFormError] = useState("")

  const [parentTaskId, setParentTaskId] = useState("")
  const [potentialParents, setPotentialParents] = useState([])
  const [loadingParents, setLoadingParents] = useState(false)
  const [storyPoints, setStoryPoints] = useState("")

  // Subtask / Checklist awal saat buat tugas baru
  const [initialSubtasks, setInitialSubtasks] = useState([])
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("")
  const [newSubtaskAssignee, setNewSubtaskAssignee] = useState("")

  // Tugas Prasyarat / Dependencies saat buat tugas baru
  const [selectedDependencyIds, setSelectedDependencyIds] = useState([])

  // Template Tugas Satuan
  const [templates, setTemplates] = useState([])
  const [selectedTemplateId, setSelectedTemplateId] = useState("")
  const [showSaveTemplateBox, setShowSaveTemplateBox] = useState(false)
  const [templateName, setTemplateName] = useState("")
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [templateNotice, setTemplateNotice] = useState("")

  // Antrean Lampiran saat Buat Tugas Baru (file & tautan langsung diunggah otomatis setelah POST /tasks)
  const [queuedFiles, setQueuedFiles] = useState([])
  const [queuedLinks, setQueuedLinks] = useState([])
  const [isDragOverFiles, setIsDragOverFiles] = useState(false)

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

  // Cleanup object URLs untuk thumbnail preview file antrean
  useEffect(() => {
    return () => {
      queuedFiles.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
      })
    }
  }, [queuedFiles])

  useEffect(() => {
    setFormError("")
    setAttachmentError("")
    setTemplateNotice("")
    setShowSaveTemplateBox(false)
    setTemplateName("")
    setSelectedTemplateId("")
    setSubmitStatusText("")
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
      setInitialSubtasks([])
      setSelectedDependencyIds([])
      setQueuedFiles([])
      setQueuedLinks([])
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
      setInitialSubtasks([])
      setNewSubtaskTitle("")
      setNewSubtaskAssignee("")
      setSelectedDependencyIds([])
      setQueuedFiles([])
      setQueuedLinks([])
    }
    setUpdateMessage("")
    setLinkUrl("")
  }, [task, initialParentId, initialProjectId, initialColumnId, currentUser?.id])

  useEffect(() => {
    if (!isFormOpen) return
    let active = true
    setLoadingParents(true)
    Promise.all([
      getTasks({ is_parent_candidate: true }),
      !task ? getTaskTemplates() : Promise.resolve({ data: { data: [] } }),
    ])
      .then(([tasksRes, tplRes]) => {
        if (!active) return
        setPotentialParents((tasksRes.data.data || []).filter((p) => p.id !== task?.id))
        if (!task) {
          setTemplates(tplRes.data.data || [])
        }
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

  // Smart Filter PIC: prioritaskan anggota proyek terpilih di bagian atas dropdown
  const { projectMemberUsers, otherUsers } = useMemo(() => {
    if (!selectedProject) {
      return { projectMemberUsers: [], otherUsers: users }
    }
    const memberIdSet = new Set(
      [selectedProject.owner_id, ...(selectedProject.members || []).map((m) => m.id)].filter(Boolean).map(Number)
    )
    if (memberIdSet.size === 0) {
      return { projectMemberUsers: [], otherUsers: users }
    }
    const members = []
    const others = []
    users.forEach((u) => {
      if (memberIdSet.has(Number(u.id))) members.push(u)
      else others.push(u)
    })
    return { projectMemberUsers: members, otherUsers: others }
  }, [selectedProject, users])

  // Smart Filter Induk Tugas & Kandidat Dependency sesuai proyek yang dipilih
  const filteredParents = useMemo(() => {
    if (!projectId) return potentialParents
    const pid = Number(projectId)
    return potentialParents.filter((p) => Number(p.project_id) === pid)
  }, [potentialParents, projectId])

  const filteredDepCandidates = useMemo(() => {
    const base = projectId
      ? potentialParents.filter((p) => Number(p.project_id) === Number(projectId))
      : potentialParents
    return base.filter((p) => String(p.id) !== String(parentTaskId) && !selectedDependencyIds.includes(p.id))
  }, [potentialParents, projectId, parentTaskId, selectedDependencyIds])

  // Reset induk tugas jika ganti proyek dan induk sebelumnya berasal dari proyek berbeda
  const handleProjectChange = (nextPid) => {
    setProjectId(nextPid)
    setColumnId("")
    if (nextPid && parentTaskId) {
      const currentParent = potentialParents.find((p) => String(p.id) === String(parentTaskId))
      if (currentParent && Number(currentParent.project_id) !== Number(nextPid)) {
        setParentTaskId("")
      }
    }
  }

  // Terapkan Template Tugas dalam 1 klik
  const handleApplyTemplate = (tplId) => {
    setSelectedTemplateId(tplId)
    setTemplateNotice("")
    if (!tplId) return
    const tpl = templates.find((t) => String(t.id) === String(tplId))
    if (!tpl) return

    setTitle(tpl.title_template || tpl.name || "")
    setDescription(tpl.description || "")
    setPriority(tpl.priority || "medium")
    setStoryPoints(tpl.story_points !== null && tpl.story_points !== undefined ? String(tpl.story_points) : "")
    setRequiresApproval(Boolean(tpl.requires_approval))
    setIsMilestone(Boolean(tpl.is_milestone))
    setRecurrenceType(tpl.recurrence_type || "none")
    if (Array.isArray(tpl.default_label_ids) && tpl.default_label_ids.length > 0) {
      setSelectedLabelIds(tpl.default_label_ids)
    }
    if (Array.isArray(tpl.default_subtasks)) {
      setInitialSubtasks(
        tpl.default_subtasks
          .filter((s) => (s?.title || "").trim() !== "")
          .map((s, idx) => ({
            id: `tpl-sub-${Date.now()}-${idx}`,
            title: s.title,
            assignee_id: "",
          }))
      )
    }
    setTemplateNotice(`Template "${tpl.name}" diterapkan. Silakan sesuaikan judul, PIC, & tenggat.`)
  }

  const handleSaveAsTemplate = async () => {
    if (!templateName.trim() || !title.trim()) {
      setFormError("Isi nama template dan judul tugas terlebih dahulu.")
      return
    }
    setSavingTemplate(true)
    setFormError("")
    try {
      const res = await createTaskTemplate({
        name: templateName.trim(),
        title_template: title.trim(),
        description,
        priority,
        story_points: storyPoints !== "" && !isNaN(parseFloat(storyPoints)) ? parseFloat(storyPoints) : null,
        requires_approval: requiresApproval,
        is_milestone: isMilestone,
        recurrence_type: recurrenceType,
        project_id: projectId ? Number(projectId) : null,
        default_subtasks: initialSubtasks.map((s) => ({ title: s.title })),
        default_label_ids: selectedLabelIds,
        is_shared: true,
      })
      const created = res.data.data
      setTemplates((prev) => [created, ...prev])
      setShowSaveTemplateBox(false)
      setTemplateName("")
      setTemplateNotice(`Template "${created.name}" berhasil disimpan untuk digunakan tim.`)
    } catch (err) {
      setFormError(err.response?.data?.message || "Gagal menyimpan template tugas.")
    } finally {
      setSavingTemplate(false)
    }
  }

  const handleDeleteTemplate = async (tplId) => {
    if (!window.confirm("Hapus template tugas ini?")) return
    try {
      await deleteTaskTemplate(tplId)
      setTemplates((prev) => prev.filter((t) => t.id !== tplId))
      if (String(selectedTemplateId) === String(tplId)) setSelectedTemplateId("")
    } catch (err) {
      setFormError(err.response?.data?.message || "Gagal menghapus template.")
    }
  }

  const handleAddInitialSubtask = () => {
    const clean = newSubtaskTitle.trim()
    if (!clean) return
    setInitialSubtasks((prev) => [
      ...prev,
      {
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: clean,
        assignee_id: newSubtaskAssignee || "",
      },
    ])
    setNewSubtaskTitle("")
    setNewSubtaskAssignee("")
  }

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

  const enqueueFilesForCreate = (fileList) => {
    setAttachmentError("")
    const incoming = Array.from(fileList || [])
    if (incoming.length === 0) return

    const rejected = []
    const valid = []
    incoming.forEach((file) => {
      if (file.size > 5 * 1024 * 1024) {
        rejected.push(`${file.name} (> 5MB)`)
        return
      }
      const isImage = file.type.startsWith("image/")
      valid.push({
        id: `qf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        isImage,
        previewUrl: isImage ? URL.createObjectURL(file) : null,
      })
    })
    if (rejected.length > 0) {
      setAttachmentError(`File melebihi batas 5MB: ${rejected.join(", ")}`)
    }
    if (valid.length > 0) {
      setQueuedFiles((prev) => [...prev, ...valid])
    }
  }

  const handleFileChange = async (e) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    if (!task?.id) {
      enqueueFilesForCreate(files)
      if (fileInputRef.current) fileInputRef.current.value = ""
      return
    }

    const file = files[0]
    setAttachmentError("")
    setIsUploading(true)
    try {
      await uploadAttachment(task.id, file)
      if (onAttachmentUpdate) onAttachmentUpdate()
    } catch (err) {
      setAttachmentError(err.response?.data?.message || "Gagal unggah. Maks 5MB.")
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  const handleAddLink = async () => {
    const cleanUrl = linkUrl.trim()
    if (!cleanUrl) return
    if (!/^https?:\/\//i.test(cleanUrl)) {
      setAttachmentError("Tautan harus diawali http:// atau https://")
      return
    }
    setAttachmentError("")

    if (!task?.id) {
      setQueuedLinks((prev) => (prev.includes(cleanUrl) ? prev : [...prev, cleanUrl]))
      setLinkUrl("")
      return
    }

    setIsAddingLink(true)
    try {
      await addLinkAttachment(task.id, cleanUrl)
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

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsSubmitting(true)
    setSubmitStatusText("Menyimpan tugas...")
    setFormError("")
    if (!title.trim()) {
      setFormError("Judul tugas tidak boleh kosong.")
      setIsSubmitting(false)
      setSubmitStatusText("")
      return
    }

    let dueDateISO = null
    if (dueDateValue) {
      const localDateTime = new Date(`${dueDateValue}T${dueTimeValue || "17:00"}:00`)
      if (isNaN(localDateTime.getTime())) {
        setFormError("Format tanggal atau waktu tidak valid.")
        setIsSubmitting(false)
        setSubmitStatusText("")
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
        setSubmitStatusText("")
        return
      }
      startDateISO = localStart.toISOString()
    }

    if (startDateISO && dueDateISO && new Date(dueDateISO) < new Date(startDateISO)) {
      setFormError("Tanggal tenggat tidak boleh lebih awal dari tanggal mulai.")
      setIsSubmitting(false)
      setSubmitStatusText("")
      return
    }

    if (!task && requiresApproval && status === "completed") {
      setFormError("Tugas yang mewajibkan persetujuan tidak dapat langsung dibuat dalam status Selesai.")
      setIsSubmitting(false)
      setSubmitStatusText("")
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

    if (!task) {
      if (!parentTaskId && initialSubtasks.length > 0) {
        payload.initial_subtasks = initialSubtasks.map((s) => ({
          title: s.title,
          assignee_id: s.assignee_id ? Number(s.assignee_id) : null,
        }))
      }
      if (selectedDependencyIds.length > 0) {
        payload.dependency_ids = selectedDependencyIds
      }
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
      const createdOrUpdated = await onSubmit(payload, {
        queuedFiles: !task ? queuedFiles.map((q) => q.file) : [],
        queuedLinks: !task ? queuedLinks : [],
        onUploadProgress: (msg) => setSubmitStatusText(msg),
      })
      return createdOrUpdated
    } catch (err) {
      const backendErrors = err.response?.data?.errors
      setFormError(
        backendErrors
          ? Object.values(backendErrors).flat().join(" ")
          : err.response?.data?.message || "Gagal menyimpan tugas."
      )
    } finally {
      setIsSubmitting(false)
      setSubmitStatusText("")
    }
  }

  const inputCls =
    "w-full px-3 py-2 border border-[#cfcbca] rounded-lg bg-white text-[13px] text-[#202B28] placeholder:text-[#8b8c8e] focus:outline-none focus:border-[#1F4D3A]"

  const activeTemplateObj = templates.find((t) => String(t.id) === String(selectedTemplateId))

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {formError && (
        <div role="alert" className="flex items-start gap-2 p-3 bg-[#fdecec] border border-[#f5c2c2] text-[#b42318] rounded-lg text-xs">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{formError}</span>
        </div>
      )}

      {/* Template Tugas Satuan (hanya saat buat tugas baru) */}
      {!task && (
        <div className="p-3 rounded-lg bg-[#F7F5EF] border border-[#E5E1D6] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="task-template-select" className="text-xs font-semibold text-[#1F4D3A] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Mulai dari Template Tugas (Opsional)
            </label>
            <button
              type="button"
              onClick={() => setShowSaveTemplateBox((v) => !v)}
              className="text-[11px] font-semibold text-[#1F4D3A] hover:underline inline-flex items-center gap-1"
            >
              <BookmarkPlus className="w-3.5 h-3.5" /> Simpan isian ini jadi Template
            </button>
          </div>
          <div className="flex items-center gap-2">
            <SelaSelect
              id="task-template-select"
              ariaLabel="Mulai dari Template Tugas"
              size="sm"
              className="flex-1"
              value={selectedTemplateId}
              onChange={(val) => handleApplyTemplate(val)}
              options={[
                { value: "", label: "Tulis manual dari awal" },
                ...templates.map((tpl) => ({
                  value: String(tpl.id),
                  label: tpl.name,
                  sublabel: tpl.default_subtasks?.length ? `${tpl.default_subtasks.length} subtask standar` : undefined,
                })),
              ]}
            />
            {activeTemplateObj && (activeTemplateObj.user_id === currentUser?.id || currentUser?.role === "admin") && (
              <button
                type="button"
                onClick={() => handleDeleteTemplate(activeTemplateObj.id)}
                title="Hapus template terpilih"
                aria-label="Hapus template terpilih"
                className="p-1.5 rounded-lg border border-[#E5E1D6] bg-white text-[#7B8984] hover:text-[#b42318]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {showSaveTemplateBox && (
            <div className="flex items-center gap-2 pt-1.5 border-t border-[#E5E1D6]">
              <input
                type="text"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="Nama template (contoh: SOP Pengadaan Laptop)"
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
              />
              <button
                type="button"
                onClick={handleSaveAsTemplate}
                disabled={savingTemplate || !templateName.trim() || !title.trim()}
                className="px-3 py-1.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold disabled:opacity-40"
              >
                {savingTemplate ? "Menyimpan..." : "Simpan Template"}
              </button>
            </div>
          )}

          {templateNotice && (
            <p className="text-[11px] font-medium text-[#1F4D3A] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" /> {templateNotice}
            </p>
          )}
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
          <SelaSelect
            id="task-project"
            ariaLabel="Proyek / Board"
            className="w-full"
            value={projectId}
            onChange={(val) => handleProjectChange(val)}
            options={[
              { value: "", label: "Tanpa Proyek" },
              ...projects.map((proj) => ({
                value: String(proj.id),
                label: proj.name,
                dotColor: proj.color || "#1F4D3A",
              })),
            ]}
          />
        </div>

        {projectColumns.length > 0 ? (
          <div>
            <label htmlFor="task-column" className="block text-xs font-medium text-[#1e1f21] mb-1">
              Bagian / Kolom Board
            </label>
            <SelaSelect
              id="task-column"
              ariaLabel="Bagian / Kolom Board"
              className="w-full"
              searchable={false}
              value={columnId}
              onChange={(cid) => {
                setColumnId(cid)
                const col = projectColumns.find((c) => String(c.id) === String(cid))
                if (col) setStatus(col.status_mapping)
              }}
              options={[
                { value: "", label: "Otomatis sesuai status" },
                ...projectColumns.map((col) => ({
                  value: String(col.id),
                  label: col.name,
                  dotColor: col.color || "#1F4D3A",
                })),
              ]}
            />
          </div>
        ) : (
          <div>
            <label htmlFor="task-status" className="block text-xs font-medium text-[#1e1f21] mb-1">
              Status
            </label>
            <SelaSelect
              id="task-status"
              ariaLabel="Status"
              className="w-full"
              searchable={false}
              value={status}
              onChange={(val) => setStatus(val)}
              options={[
                { value: "not_started", label: "Belum Dimulai", dotColor: "#8b8c8e" },
                { value: "in_progress", label: "Sedang Dikerjakan", dotColor: "#4573d2" },
                { value: "completed", label: "Selesai", dotColor: "#1F4D3A", disabled: !task && requiresApproval },
                { value: "cancelled", label: "Dibatalkan", dotColor: "#D97A4A" },
              ]}
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="task-assignee" className="block text-xs font-medium text-[#1e1f21] mb-1 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-[#6d6e6f]" /> Penanggung Jawab (PIC)
          </label>
          <SelaSelect
            id="task-assignee"
            ariaLabel="Penanggung Jawab (PIC)"
            className="w-full"
            value={assigneeId}
            onChange={(val) => setAssigneeId(val)}
            groups={
              projectMemberUsers.length > 0
                ? [
                    { label: "Umum", options: [{ value: "", label: "Belum ditetapkan" }] },
                    {
                      label: `Anggota ${selectedProject?.name || "Proyek"}`,
                      options: projectMemberUsers.map((u) => ({
                        value: String(u.id),
                        label: u.name,
                        sublabel: u.division || u.jabatan || undefined,
                      })),
                    },
                    ...(otherUsers.length > 0
                      ? [
                          {
                            label: "Anggota Tim Lainnya",
                            options: otherUsers.map((u) => ({
                              value: String(u.id),
                              label: u.name,
                              sublabel: u.division || u.jabatan || undefined,
                            })),
                          },
                        ]
                      : []),
                  ]
                : null
            }
            options={
              projectMemberUsers.length === 0
                ? [
                    { value: "", label: "Belum ditetapkan" },
                    ...users.map((u) => ({
                      value: String(u.id),
                      label: u.name,
                      sublabel: u.division || u.jabatan || undefined,
                    })),
                  ]
                : []
            }
          />
        </div>

        <div>
          <label htmlFor="task-parent" className="block text-xs font-medium text-[#1e1f21] mb-1 flex items-center gap-1.5">
            <Share2 className="w-3.5 h-3.5 text-[#6d6e6f]" /> Induk Tugas (Opsional)
          </label>
          <SelaSelect
            id="task-parent"
            ariaLabel="Induk Tugas"
            className="w-full"
            disabled={loadingParents}
            value={parentTaskId}
            onChange={(val) => setParentTaskId(val)}
            options={[
              { value: "", label: "(Tugas Utama)" },
              ...filteredParents.map((p) => ({
                value: String(p.id),
                label: p.title,
              })),
            ]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="task-priority" className="block text-xs font-medium text-[#1e1f21] mb-1 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-[#6d6e6f]" /> Prioritas
          </label>
          <SelaSelect
            id="task-priority"
            ariaLabel="Prioritas"
            className="w-full"
            searchable={false}
            value={priority}
            onChange={(val) => setPriority(val)}
            options={[
              { value: "low", label: "Rendah", dotColor: "#A7C4B2" },
              { value: "medium", label: "Sedang", dotColor: "#7DA6F7" },
              { value: "high", label: "Tinggi", dotColor: "#D97A4A" },
            ]}
          />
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
            <SelaSelect
              id="task-recurrence"
              ariaLabel="Pengulangan Tugas"
              size="sm"
              className="w-full"
              searchable={false}
              value={recurrenceType}
              onChange={(val) => setRecurrenceType(val)}
              options={[
                { value: "none", label: "Tidak berulang" },
                { value: "daily", label: "Harian" },
                { value: "weekly", label: "Mingguan" },
                { value: "monthly", label: "Bulanan" },
              ]}
            />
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

      {/* Rich Text Deskripsi */}
      <div>
        <span className="block text-xs font-medium text-[#1e1f21] mb-1">Deskripsi Tugas</span>
        <TaskRichEditor
          value={description}
          onChange={setDescription}
          placeholder="Tulis detail pekerjaan, poin checklist, atau catatan penting..."
          minHeight="105px"
        />
      </div>

      {/* Checklist / Subtask Awal (Saat Buat Tugas Baru) */}
      {!task && !parentTaskId && (
        <div className="p-3 rounded-lg bg-[#FAF9F5] border border-[#E5E1D6] space-y-2.5">
          <span className="block text-xs font-semibold text-[#1F4D3A] flex items-center gap-1.5">
            <ListChecks className="w-3.5 h-3.5" /> Checklist / Subtask Awal ({initialSubtasks.length})
          </span>
          {initialSubtasks.length > 0 && (
            <div className="space-y-1.5">
              {initialSubtasks.map((sub, idx) => {
                const subUser = users.find((u) => String(u.id) === String(sub.assignee_id))
                return (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E1D6] text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[11px] font-bold text-[#1F4D3A]">{idx + 1}.</span>
                      <span className="text-[#202B28] truncate">{sub.title}</span>
                      {subUser && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E6F0EA] text-[#1F4D3A] flex-shrink-0">
                          {subUser.name.split(" ")[0]}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setInitialSubtasks((prev) => prev.filter((item) => item.id !== sub.id))}
                      aria-label={`Hapus subtask ${sub.title}`}
                      className="text-[#7B8984] hover:text-[#b42318] p-0.5 flex-shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newSubtaskTitle}
              onChange={(e) => setNewSubtaskTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  handleAddInitialSubtask()
                }
              }}
              placeholder="Ketik poin subtask lalu tekan Enter..."
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
            />
            <SelaSelect
              ariaLabel="PIC Subtask"
              size="sm"
              className="sm:w-48"
              value={newSubtaskAssignee}
              onChange={(val) => setNewSubtaskAssignee(val)}
              options={[
                { value: "", label: "PIC sama dgn induk" },
                ...(projectMemberUsers.length > 0 ? projectMemberUsers : users).map((u) => ({
                  value: String(u.id),
                  label: u.name,
                  sublabel: u.division || undefined,
                })),
              ]}
            />
            <button
              type="button"
              onClick={handleAddInitialSubtask}
              disabled={!newSubtaskTitle.trim()}
              className="px-3 py-1.5 rounded-lg bg-[#E6F0EA] hover:bg-[#D5E6DC] text-[#1F4D3A] text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah
            </button>
          </div>
        </div>
      )}

      {/* Tugas Prasyarat / Dependencies (Saat Buat Tugas Baru) */}
      {!task && (
        <div className="space-y-2">
          <label htmlFor="task-dep-picker" className="block text-xs font-medium text-[#1e1f21] flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5 text-[#6d6e6f]" /> Tugas Prasyarat / Menunggu Tugas Lain (Opsional)
          </label>
          {selectedDependencyIds.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selectedDependencyIds.map((depId) => {
                const depTask = potentialParents.find((p) => p.id === depId)
                return (
                  <span
                    key={depId}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FDF0E8] border border-[#F7B896] text-[11px] font-medium text-[#6E2E14]"
                  >
                    <Lock className="w-3 h-3" />
                    <span className="max-w-[240px] truncate">{depTask?.title || `Tugas #${depId}`}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedDependencyIds((prev) => prev.filter((id) => id !== depId))}
                      aria-label="Hapus prasyarat"
                      className="hover:text-[#b42318]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )
              })}
            </div>
          )}
          <SelaSelect
            id="task-dep-picker"
            ariaLabel="Tugas Prasyarat"
            className="w-full"
            value=""
            placeholder="+ Pilih tugas yang harus selesai terlebih dahulu..."
            onChange={(val) => {
              const id = Number(val)
              if (id && !selectedDependencyIds.includes(id)) {
                setSelectedDependencyIds((prev) => [...prev, id])
              }
            }}
            options={filteredDepCandidates.map((p) => ({
              value: String(p.id),
              label: p.title,
            }))}
          />
        </div>
      )}

      {/* Label / Tag */}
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

      {/* Lampiran File & Tautan (Tersedia langsung saat BUAT TUGAS BARU maupun EDIT!) */}
      <div className="pt-3 border-t border-[#edeae9] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#1e1f21] flex items-center gap-1.5">
            <Paperclip className="w-3.5 h-3.5 text-[#1F4D3A]" />
            Lampiran & Dokumen {!task && "(Gambar pertama otomatis jadi Cover Kartu Kanban)"}
          </span>
        </div>

        {attachmentError && <p className="text-xs text-[#b42318]">{attachmentError}</p>}

        {/* Drag & Drop Zone untuk Buat Tugas Baru */}
        {!task && (
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragOverFiles(true)
            }}
            onDragLeave={() => setIsDragOverFiles(false)}
            onDrop={(e) => {
              e.preventDefault()
              setIsDragOverFiles(false)
              enqueueFilesForCreate(e.dataTransfer.files)
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-lg border border-dashed p-3.5 text-center transition-colors ${
              isDragOverFiles
                ? "border-[#1F4D3A] bg-[#E6F0EA]"
                : "border-[#CFC9BA] bg-[#FAF9F5] hover:border-[#1F4D3A]"
            }`}
          >
            <Upload className="w-4 h-4 text-[#1F4D3A] mx-auto mb-1" />
            <p className="text-xs font-medium text-[#202B28]">
              Klik atau seret file ke sini (PDF, DOCX, XLSX, PNG, JPG · maks 5MB/file)
            </p>
          </div>
        )}

        {/* Daftar File/Link Antrean (Mode Create) */}
        {!task && (queuedFiles.length > 0 || queuedLinks.length > 0) && (
          <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
            {queuedFiles.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 p-2 bg-[#FAF9F5] border border-[#E5E1D6] rounded-lg"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="w-9 h-9 rounded object-cover border border-[#E5E1D6] flex-shrink-0"
                    />
                  ) : (
                    <FileIcon className="w-4 h-4 text-[#5A6863] flex-shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#202B28] truncate">{item.file.name}</p>
                    <p className="text-[10.5px] text-[#7B8984]">{formatBytes(item.file.size)} · Siap diunggah</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQueuedFiles((prev) => prev.filter((q) => q.id !== item.id))}
                  aria-label={`Hapus ${item.file.name}`}
                  className="text-[#7B8984] hover:text-[#b42318] p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {queuedLinks.map((url) => (
              <div
                key={url}
                className="flex items-center justify-between gap-2 p-2 bg-[#FAF9F5] border border-[#E5E1D6] rounded-lg"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Link className="w-3.5 h-3.5 text-[#4573d2] flex-shrink-0" />
                  <span className="text-xs text-[#202B28] truncate">{url}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setQueuedLinks((prev) => prev.filter((u) => u !== url))}
                  aria-label="Hapus tautan"
                  className="text-[#7B8984] hover:text-[#b42318] p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Daftar Lampiran Tersimpan (Mode Edit) */}
        {task && (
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
        )}

        {/* Input Tautan + Tombol Pilih File */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 flex gap-1.5">
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="Tempel tautan dokumen (https://...)"
              className="flex-1 px-2.5 py-1.5 border border-[#cfcbca] rounded-lg text-xs"
            />
            <button
              type="button"
              onClick={handleAddLink}
              disabled={isAddingLink || !linkUrl.trim()}
              className="px-3 py-1.5 bg-[#E6F0EA] hover:bg-[#D5E6DC] text-[#1F4D3A] rounded-lg text-xs font-semibold disabled:opacity-40"
            >
              {isAddingLink ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "+ Tautan"}
            </button>
          </div>
          <input
            type="file"
            ref={fileInputRef}
            multiple={!task}
            accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="px-3 py-1.5 border border-[#cfcbca] bg-white hover:bg-[#f5f3f3] text-[#202B28] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5"
          >
            {isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Paperclip className="w-3.5 h-3.5" />}
            {task ? "Unggah File" : "Pilih File"}
          </button>
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-3 border-t border-[#edeae9]">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-xs font-medium text-[#6d6e6f] bg-white border border-[#cfcbca] hover:bg-[#f5f3f3] rounded-lg"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-4 py-2 text-xs font-semibold text-[#F7F5EF] bg-[#1F4D3A] hover:bg-[#173B2C] rounded-lg disabled:opacity-50 inline-flex items-center gap-1.5"
        >
          {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {isSubmitting ? submitStatusText || "Menyimpan..." : task ? "Simpan Perubahan" : "Buat Tugas"}
        </button>
      </div>
    </form>
  )
}
