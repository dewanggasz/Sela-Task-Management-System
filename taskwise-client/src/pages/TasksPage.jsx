import React, { useState, useEffect, useCallback, useMemo } from "react"
import {
  getBoardTasks,
  createTask,
  updateTask,
  deleteTask,
  reorderTasks,
  toggleTaskStatus,
  archiveTask,
  unarchiveTask,
  getTrashedTasks,
  restoreTask,
  forceDeleteTask,
  getLabels,
  bulkTaskAction,
  reorderProjectColumns,
  exportTasksCsv,
  toggleProjectFavorite,
  uploadAttachment,
  addLinkAttachment,
  resolveMediaUrl,
} from "../services/api"
import { hasPermission, loadCachedPreferences } from "../utils/userPreferences"
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  useDroppable,
} from "@dnd-kit/core"
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  horizontalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import Modal from "../components/Modal"
import TaskForm from "../components/TaskForm"
import TaskDrawer from "../components/TaskDrawer"
import TaskCalendarView from "../components/TaskCalendarView"
import TaskTimelineView from "../components/TaskTimelineView"
import SelaLoader from "../components/SelaLoader"
import {
  Plus,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  Calendar,
  List,
  LayoutGrid,
  GanttChart,
  Settings,
  Archive,
  Trash2,
  RotateCcw,
  RefreshCw,
  AlertTriangle,
  GitFork,
  FolderKanban,
  GripVertical,
  GripHorizontal,
  ArchiveRestore,
  Lock,
  ClipboardCheck,
  Repeat,
  Diamond,
  Download,
  Star,
  X,
  Paperclip,
} from "lucide-react"

function useDebounce(value, delay) {
  const [debouncedValue, setDebouncedValue] = useState(value)
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay)
    return () => clearTimeout(handler)
  }, [value, delay])
  return debouncedValue
}

const canModifyTask = (task, currentUser) => {
  if (!currentUser || !task) return false
  if (currentUser.role === "admin") return true
  if (task.user?.id === currentUser.id || task.assignee_id === currentUser.id) return true
  if ((hasPermission(currentUser, "tasks.edit_all") || currentUser.role === "semi_admin") && task.user?.role !== "admin") return true
  return (task.collaborators || []).some((c) => c.id === currentUser.id && c.permission === "edit")
}

// Sela calm priority pills (dark charcoal text on soft tints for WCAG readability)
const PriorityPill = ({ priority }) => {
  const styles = {
    high: { label: "Tinggi", cls: "bg-[#F7B896] text-[#202B28]" },
    medium: { label: "Sedang", cls: "bg-[#FDF0E8] text-[#6E2E14]" },
    low: { label: "Rendah", cls: "bg-[#E6F0EA] text-[#1F4D3A]" },
  }
  const s = styles[priority] || styles.medium
  return <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${s.cls}`}>{s.label}</span>
}

const formatAsanaDate = (dateStr, status) => {
  if (!dateStr) return { text: "", cls: "text-[#7B8984]" }
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return { text: "", cls: "text-[#7B8984]" }
  const now = new Date()
  const isDone = status === "completed" || status === "cancelled"
  const todayStr = now.toDateString()
  const isToday = d.toDateString() === todayStr
  const isOverdue = !isDone && d < now && !isToday
  const text = isToday
    ? "Hari ini"
    : d.toLocaleDateString("id-ID", { day: "numeric", month: "short" })
  const cls = isOverdue ? "text-[#9A3412] font-semibold" : isToday ? "text-[#1F4D3A] font-semibold" : "text-[#5A6863]"
  return { text, cls }
}

// --- ASANA BOARD CARD (Clean white card, circular checkmark, pastel pills, no AI stripe) ---
const AsanaBoardCard = React.forwardRef(
  ({ task, onSelect, onToggle, canModify, style, isDragging, ...dragProps }, ref) => {
    const done = task.status === "completed"
    const totalSub = task.children?.length || 0
    const doneSub = task.children?.filter((c) => c.status === "completed").length || 0
    const due = formatAsanaDate(task.due_date, task.status)

    return (
      <div
        ref={ref}
        style={style}
        className={`group bg-white rounded-xl border overflow-hidden transition-colors select-none ${
          isDragging
            ? "border-[#1F4D3A] shadow-[0_8px_24px_rgba(31,77,58,0.14)]"
            : "border-[#E5E1D6] hover:border-[#A7C4B2]"
        }`}
      >
        {/* Card Cover Image (Trello-style visual thumbnail untuk gambar lampiran pertama) */}
        {task.cover_image_url && (
          <button
            type="button"
            onClick={() => onSelect(task)}
            className="block w-full h-28 bg-[#FAF9F5] border-b border-[#EFECE3] overflow-hidden"
            aria-label={`Lihat cover ${task.title}`}
          >
            <img
              src={resolveMediaUrl(task.cover_image_url)}
              alt={`Cover ${task.title}`}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
            />
          </button>
        )}

        <div className="p-3.5">
        {/* Top Row: Title + Circular Checkmark + Drag Handle */}
        <div className="flex items-start gap-2">
          <button
            type="button"
            disabled={!canModify}
            onClick={(e) => {
              e.stopPropagation()
              onToggle(task)
            }}
            aria-label={done ? `Buka kembali ${task.title}` : `Tandai ${task.title} selesai`}
            className="mt-0.5 flex-shrink-0 disabled:opacity-40"
          >
            <CheckCircle2
              className={`w-4 h-4 transition-colors ${
                done ? "text-[#1F4D3A] fill-[#A7C4B2]" : "text-[#A7C4B2] hover:text-[#1F4D3A]"
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => onSelect(task)}
            className={`flex-1 text-left text-[13px] font-medium leading-snug break-words flex items-start gap-1.5 ${
              done ? "line-through text-[#7B8984]" : "text-[#202B28] hover:text-[#1F4D3A]"
            }`}
          >
            {task.is_milestone && (
              <Diamond className="w-3.5 h-3.5 text-[#1F4D3A] fill-[#A7C4B2] mt-0.5 flex-shrink-0" title="Milestone" />
            )}
            <span>{task.title}</span>
          </button>

          {canModify && (
            <div
              {...dragProps}
              aria-label="Seret kartu"
              className="opacity-0 group-hover:opacity-100 p-0.5 text-[#a9a5a4] hover:text-[#6d6e6f] cursor-grab active:cursor-grabbing transition-opacity flex-shrink-0"
            >
              <GripVertical className="w-3.5 h-3.5" />
            </div>
          )}
        </div>

        {/* Tags / Priority / Review / Blocker Pills */}
        <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
          <PriorityPill priority={task.priority} />
          {task.review_status === "pending_review" && !done && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#EEF4FE] text-[#1F468E]">
              <ClipboardCheck className="w-3 h-3" /> Review
            </span>
          )}
          {task.review_status === "changes_requested" && !done && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F7B896] text-[#202B28]">
              <RotateCcw className="w-3 h-3" /> Revisi
            </span>
          )}
          {task.is_blocked && !done && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FDF0E8] text-[#9A3412]">
              <Lock className="w-3 h-3" /> Terhalang
            </span>
          )}
          {task.recurrence_type && task.recurrence_type !== "none" && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#E6F0EA] text-[#1F4D3A]">
              <Repeat className="w-3 h-3" /> Berulang
            </span>
          )}
          {(task.custom_field_values || [])
            .filter((v) => v.value && v.field_name)
            .slice(0, 2)
            .map((cfv) => (
              <span
                key={cfv.custom_field_id}
                className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#F7F5EF] border border-[#E5E1D6] text-[#5A6863] max-w-[140px] truncate"
                title={`${cfv.field_name}: ${cfv.value}`}
              >
                {cfv.field_name}: {cfv.value}
              </span>
            ))}
          {(task.labels || []).slice(0, 3).map((lbl) => (
            <span
              key={lbl.id}
              className="px-2 py-0.5 rounded-full text-[11px] font-medium text-white"
              style={{ backgroundColor: lbl.color }}
            >
              {lbl.name}
            </span>
          ))}
        </div>

        {/* Bottom Metadata Row: Assignee Avatar + Due Date + Subtasks + Bobot */}
        <div className="flex items-center justify-between gap-2 mt-3 pt-1">
          <div className="flex items-center gap-2 min-w-0">
            {task.assignee ? (
              <img
                src={task.assignee.profile_photo_url}
                alt={task.assignee.name}
                title={`PIC: ${task.assignee.name}`}
                width={24}
                height={24}
                className="w-6 h-6 rounded-full object-cover border border-[#e5e2e1] flex-shrink-0"
              />
            ) : (
              <span
                title="Belum ada PIC"
                className="w-6 h-6 rounded-full border border-dashed border-[#cfcbca] flex items-center justify-center text-[10px] text-[#8b8c8e] flex-shrink-0"
              >
                ?
              </span>
            )}
            {due.text && <span className={`text-xs ${due.cls}`}>{due.text}</span>}
          </div>

          <div className="flex items-center gap-2 text-xs text-[#6d6e6f]">
            {(task.attachment_count || 0) > 0 && (
              <span className="inline-flex items-center gap-0.5 text-[#5A6863]" title={`${task.attachment_count} lampiran`}>
                <Paperclip className="w-3 h-3" />
                {task.attachment_count}
              </span>
            )}
            {totalSub > 0 && (
              <span
                className={`inline-flex items-center gap-1 ${doneSub === totalSub ? "text-[#1F4D3A] font-medium" : ""}`}
                title={`${doneSub} dari ${totalSub} subtask selesai`}
              >
                <GitFork className="w-3 h-3" />
                {doneSub}/{totalSub}
              </span>
            )}
            {task.story_points != null && (
              <span className="text-[11px] font-medium text-[#5A6863] bg-[#F7F5EF] border border-[#E5E1D6] px-1.5 py-0.5 rounded">
                {task.story_points} Poin
              </span>
            )}
          </div>
        </div>
        </div>
      </div>
    )
  }
)

const SortableAsanaCard = (props) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.task.id,
    data: { type: "task", task: props.task },
    disabled: !props.canModify,
  })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  }
  return <AsanaBoardCard ref={setNodeRef} style={style} isDragging={isDragging} {...props} {...attributes} {...listeners} />
}

const AsanaBoardColumn = ({ section, canReorderColumns, onSelectTask, onToggleTask, onQuickInlineAdd, currentUser }) => {
  const {
    attributes: colAttrs,
    listeners: colListeners,
    setNodeRef: setSortRef,
    transform: colTransform,
    transition: colTransition,
    isDragging: isColDragging,
  } = useSortable({
    id: section.key,
    data: { type: "column", section },
    disabled: !canReorderColumns,
  })
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `drop-${section.key}`,
    data: { type: "column-drop", sectionKey: section.key },
  })
  const [adding, setAdding] = useState(false)
  const [draftTitle, setDraftTitle] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const colStyle = {
    transform: CSS.Transform.toString(colTransform),
    transition: colTransition,
    opacity: isColDragging ? 0.5 : 1,
  }

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!draftTitle.trim()) return
    setSubmitting(true)
    try {
      await onQuickInlineAdd(draftTitle.trim(), section)
      setDraftTitle("")
      setAdding(false)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      ref={setSortRef}
      style={colStyle}
      className={`w-[296px] flex-shrink-0 flex flex-col rounded-xl px-2 py-2 transition-colors max-h-full ${
        isOver ? "bg-[#E6F0EA]" : "bg-transparent"
      }`}
    >
      {/* Column Header (Asana borderless clean style + drag handle for project columns) */}
      <div className="flex items-center justify-between px-1.5 pb-2.5 mb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          {canReorderColumns && (
            <button
              type="button"
              {...colAttrs}
              {...colListeners}
              aria-label={`Geser urutan kolom ${section.title}`}
              title="Geser untuk ubah urutan kolom"
              className="p-0.5 text-[#A7C4B2] hover:text-[#1F4D3A] cursor-grab active:cursor-grabbing flex-shrink-0"
            >
              <GripHorizontal className="w-3.5 h-3.5" />
            </button>
          )}
          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: section.color || "#6d6e6f" }} />
          <h3 className="text-[14px] font-semibold text-[#1e1f21] truncate">{section.title}</h3>
          <span className="text-xs font-medium text-[#8b8c8e]">{section.tasks.length}</span>
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          aria-label={`Tambah tugas di ${section.title}`}
          className="p-1 rounded hover:bg-[#ebe8e7] text-[#6d6e6f]"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Cards Stack */}
      <SortableContext items={section.tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div ref={setDropRef} className="flex-1 overflow-y-auto custom-scrollbar space-y-2.5 px-0.5 pb-2 min-h-[100px]">
          {section.tasks.map((task) => (
            <SortableAsanaCard
              key={task.id}
              task={task}
              onSelect={onSelectTask}
              onToggle={onToggleTask}
              canModify={canModifyTask(task, currentUser)}
            />
          ))}

          {adding ? (
            <form onSubmit={handleAdd} className="bg-white rounded-xl border border-[#1F4D3A] p-2.5 space-y-2">
              <input
                type="text"
                autoFocus
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setAdding(false)
                    setDraftTitle("")
                  }
                }}
                placeholder="Nama tugas..."
                className="w-full text-[13px] text-[#202B28] focus:outline-none"
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAdding(false)
                    setDraftTitle("")
                  }}
                  className="px-2 py-1 text-xs text-[#5A6863] hover:bg-[#F7F5EF] rounded"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || !draftTitle.trim()}
                  className="px-2.5 py-1 text-xs font-semibold bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] rounded disabled:opacity-40"
                >
                  Tambah
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="w-full py-2 px-2 rounded-lg text-xs font-medium text-[#6d6e6f] hover:text-[#1e1f21] hover:bg-[#ebe8e7]/70 flex items-center justify-center gap-1 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah tugas
            </button>
          )}
        </div>
      </SortableContext>
    </div>
  )
}

// --- ASANA SECTION-GROUPED LIST VIEW (with Bulk Selection Checkboxes) ---
const AsanaListSection = ({
  section,
  selectedIds = [],
  onToggleSelect,
  onToggleSelectSection,
  onSelectTask,
  onToggleTask,
  onArchiveTask,
  onQuickInlineAdd,
  currentUser,
}) => {
  const [open, setOpen] = useState(true)
  const [expandedIds, setExpandedIds] = useState({})
  const [inlineTitle, setInlineTitle] = useState("")
  const [adding, setAdding] = useState(false)

  const sectionTaskIds = section.tasks.map((t) => t.id)
  const allSelectedInSection =
    sectionTaskIds.length > 0 && sectionTaskIds.every((id) => selectedIds.includes(id))

  const toggleExpand = (id) => setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))

  const handleQuickAdd = async (e) => {
    e.preventDefault()
    if (!inlineTitle.trim()) return
    setAdding(true)
    try {
      await onQuickInlineAdd(inlineTitle.trim(), section)
      setInlineTitle("")
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="mb-2">
      {/* Section Header */}
      <div className="w-full flex items-center gap-2 px-6 py-2.5 hover:bg-[#f9f8f8] transition-colors">
        {sectionTaskIds.length > 0 && (
          <input
            type="checkbox"
            checked={allSelectedInSection}
            onChange={() => onToggleSelectSection && onToggleSelectSection(sectionTaskIds)}
            aria-label={`Pilih semua tugas di ${section.title}`}
            className="accent-[#1F4D3A] flex-shrink-0"
          />
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 flex-1 text-left"
        >
          {open ? (
            <ChevronDown className="w-4 h-4 text-[#6d6e6f]" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[#6d6e6f]" />
          )}
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: section.color || "#6d6e6f" }} />
          <span className="text-[14px] font-semibold text-[#1e1f21]">{section.title}</span>
          <span className="text-xs text-[#8b8c8e] ml-1">{section.tasks.length}</span>
        </button>
      </div>

      {open && (
        <div className="border-t border-[#edeae9]">
          {section.tasks.map((task) => {
            const done = task.status === "completed"
            const canMod = canModifyTask(task, currentUser)
            const due = formatAsanaDate(task.due_date, task.status)
            const subCount = task.children?.length || 0
            const isExp = !!expandedIds[task.id]
            const isChecked = selectedIds.includes(task.id)

            return (
              <React.Fragment key={task.id}>
                <div
                  className={`grid grid-cols-12 items-center border-b border-[#edeae9] px-6 min-h-[38px] text-[13px] group ${
                    isChecked ? "bg-[#E6F0EA]/60" : "hover:bg-[#f9f8f8]"
                  }`}
                >
                  {/* Task Name Column */}
                  <div className="col-span-12 sm:col-span-5 flex items-center gap-2 py-1.5 pr-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => onToggleSelect && onToggleSelect(task.id)}
                      aria-label={`Pilih tugas ${task.title}`}
                      className="accent-[#1F4D3A] flex-shrink-0"
                    />
                    {subCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => toggleExpand(task.id)}
                        aria-label="Tampilkan subtask"
                        className="p-0.5 text-[#8b8c8e] hover:text-[#1e1f21] flex-shrink-0"
                      >
                        {isExp ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      </button>
                    ) : (
                      <span className="w-4 flex-shrink-0" />
                    )}

                    <button
                      type="button"
                      disabled={!canMod}
                      onClick={() => onToggleTask(task)}
                      aria-label={done ? `Buka kembali ${task.title}` : `Selesaikan ${task.title}`}
                      className="flex-shrink-0 disabled:opacity-40"
                    >
                      <CheckCircle2
                        className={`w-4 h-4 transition-colors ${
                          done ? "text-[#1F4D3A] fill-[#A7C4B2]" : "text-[#a9a5a4] hover:text-[#1F4D3A]"
                        }`}
                      />
                    </button>

                    {task.is_milestone && (
                      <Diamond className="w-3.5 h-3.5 text-[#1F4D3A] fill-[#A7C4B2] flex-shrink-0" title="Milestone" />
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectTask(task)}
                      className={`truncate text-left flex-1 ${
                        done ? "line-through text-[#8b8c8e]" : "text-[#1e1f21] hover:text-[#1F4D3A]"
                      }`}
                      title={task.title}
                    >
                      {task.title}
                    </button>

                    {task.recurrence_type && task.recurrence_type !== "none" && (
                      <Repeat className="w-3 h-3 text-[#5A6863] flex-shrink-0" title="Tugas berulang" />
                    )}

                    {subCount > 0 && (
                      <span className="text-[11px] text-[#8b8c8e] inline-flex items-center gap-0.5 flex-shrink-0">
                        <GitFork className="w-3 h-3" /> {subCount}
                      </span>
                    )}
                    {task.review_status === "pending_review" && !done && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#EEF4FE] text-[#1F468E] flex-shrink-0">
                        Review
                      </span>
                    )}
                    {task.review_status === "changes_requested" && !done && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#F7B896] text-[#202B28] flex-shrink-0">
                        Revisi
                      </span>
                    )}
                    {task.is_blocked && !done && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#FDF0E8] text-[#9A3412] flex-shrink-0">
                        Terhalang
                      </span>
                    )}
                  </div>

                  {/* PIC Column */}
                  <div className="hidden sm:flex col-span-2 items-center gap-1.5 px-2 border-l border-[#f2efee] h-full min-w-0">
                    {task.assignee ? (
                      <>
                        <img
                          src={task.assignee.profile_photo_url}
                          alt=""
                          width={22}
                          height={22}
                          className="w-5 h-5 rounded-full object-cover flex-shrink-0"
                        />
                        <span className="text-xs text-[#1e1f21] truncate">{task.assignee.name}</span>
                      </>
                    ) : (
                      <span className="text-xs text-[#a9a5a4]">-</span>
                    )}
                  </div>

                  {/* Due Date Column */}
                  <div className="hidden sm:flex col-span-1 items-center px-2 border-l border-[#f2efee] h-full">
                    <span className={`text-xs truncate ${due.cls}`}>{due.text || "-"}</span>
                  </div>

                  {/* Priority Column */}
                  <div className="hidden sm:flex col-span-1 items-center px-2 border-l border-[#f2efee] h-full">
                    <PriorityPill priority={task.priority} />
                  </div>

                  {/* Labels / Project Column */}
                  <div className="hidden sm:flex col-span-2 items-center gap-1 px-2 border-l border-[#f2efee] h-full overflow-hidden">
                    {(task.labels || []).slice(0, 2).map((lbl) => (
                      <span
                        key={lbl.id}
                        className="px-1.5 py-0.5 rounded-full text-[10px] font-medium text-white truncate"
                        style={{ backgroundColor: lbl.color }}
                      >
                        {lbl.name}
                      </span>
                    ))}
                  </div>

                  {/* Quick Archive Action */}
                  <div className="hidden sm:flex col-span-1 items-center justify-end gap-1 pl-2 border-l border-[#f2efee] h-full">
                    {canMod && (
                      <button
                        type="button"
                        onClick={() => onArchiveTask(task)}
                        title={task.archived_at ? "Keluarkan dari arsip" : "Arsipkan"}
                        aria-label={task.archived_at ? "Keluarkan dari arsip" : "Arsipkan"}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[#ebe8e7] text-[#6d6e6f] transition-opacity"
                      >
                        {task.archived_at ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Subtasks */}
                {isExp &&
                  (task.children || []).map((child) => {
                    const cDone = child.status === "completed"
                    const cDue = formatAsanaDate(child.due_date, child.status)
                    return (
                      <div
                        key={child.id}
                        className="grid grid-cols-12 items-center border-b border-[#f2efee] bg-[#fcfbfb] hover:bg-[#f5f3f3] px-6 min-h-[34px] text-[12px]"
                      >
                        <div className="col-span-12 sm:col-span-5 flex items-center gap-2 pl-9 pr-3 min-w-0">
                          <button
                            type="button"
                            disabled={!canMod}
                            onClick={() => onToggleTask(child)}
                            className="flex-shrink-0"
                            aria-label={`Toggle ${child.title}`}
                          >
                            <CheckCircle2
                              className={`w-3.5 h-3.5 ${
                                cDone ? "text-[#25a26b] fill-[#e7f7ef]" : "text-[#a9a5a4] hover:text-[#25a26b]"
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectTask(child)}
                            className={`truncate text-left flex-1 ${
                              cDone ? "line-through text-[#8b8c8e]" : "text-[#1e1f21] hover:text-[#4573d2]"
                            }`}
                          >
                            {child.title}
                          </button>
                        </div>
                        <div className="hidden sm:flex col-span-2 items-center px-2 text-xs text-[#6d6e6f] truncate">
                          {child.assignee?.name || "-"}
                        </div>
                        <div className={`hidden sm:flex col-span-1 items-center px-2 text-xs ${cDue.cls}`}>
                          {cDue.text || "-"}
                        </div>
                        <div className="hidden sm:flex col-span-4 items-center px-2 text-[11px] text-[#8b8c8e]">
                          {child.story_points != null ? `${child.story_points} Poin` : ""}
                        </div>
                      </div>
                    )
                  })}
              </React.Fragment>
            )
          })}

          {/* Inline "+ Tambah tugas..." Row (Asana signature!) */}
          <form
            onSubmit={handleQuickAdd}
            className="flex items-center gap-2 px-6 pl-12 py-2 border-b border-[#edeae9] hover:bg-[#f9f8f8]"
          >
            <Plus className="w-3.5 h-3.5 text-[#8b8c8e] flex-shrink-0" />
            <input
              type="text"
              value={inlineTitle}
              onChange={(e) => setInlineTitle(e.target.value)}
              disabled={adding}
              placeholder="Tambah tugas lalu tekan Enter..."
              className="flex-1 text-[13px] bg-transparent text-[#1e1f21] placeholder:text-[#8b8c8e] focus:outline-none"
            />
            {inlineTitle.trim() && (
              <button
                type="submit"
                disabled={adding}
                className="px-2.5 py-1 rounded bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold"
              >
                Tambah
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  )
}

export default function TasksPage({
  currentUser,
  workspaceMode = "myTasks", // 'myTasks' | 'allTasks' | 'project'
  projectId = "all",
  projects = [],
  users = [],
  globalSearch = "",
  externalTaskId,
  onClearExternalTaskId,
  quickCreateCounter = 0,
  onEditProject,
  onRefreshProjects,
}) {
  const [viewMode, setViewMode] = useState(
    () => currentUser?.preferences?.default_task_view || loadCachedPreferences().default_task_view || "board"
  ) // 'list' | 'board' | 'timeline' | 'calendar'
  const [sections, setSections] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [bannerError, setBannerError] = useState("")

  // Filters
  const [labels, setLabels] = useState([])
  const [priorityFilter, setPriorityFilter] = useState("all")
  const [divisionFilter, setDivisionFilter] = useState("all")
  const [labelFilter, setLabelFilter] = useState("all")
  const [reviewFilter, setReviewFilter] = useState("all")
  const [selectedUserId, setSelectedUserId] = useState("all")
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const debouncedSearch = useDebounce(globalSearch, 300)

  // Drawer & Modals
  const [selectedTaskId, setSelectedTaskId] = useState(null)
  const [isFormModalOpen, setIsFormModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState(null)
  const [isTrashOpen, setIsTrashOpen] = useState(false)
  const [trashedTasks, setTrashedTasks] = useState([])
  const [loadingTrash, setLoadingTrash] = useState(false)

  const [activeDragTask, setActiveDragTask] = useState(null)
  const [refreshTick, setRefreshTick] = useState(0)
  const [silentTick, setSilentTick] = useState(0)
  const lastSilentTickRef = React.useRef(0)

  // Bulk Actions & Export state
  const [selectedTaskIds, setSelectedTaskIds] = useState([])
  const [bulkBusy, setBulkBusy] = useState(false)
  const [exportingCsv, setExportingCsv] = useState(false)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const refresh = useCallback(() => setRefreshTick((t) => t + 1), [])

  const fetchLabels = useCallback(async () => {
    try {
      const res = await getLabels()
      setLabels(res.data.data || [])
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    fetchLabels()
  }, [fetchLabels])

  useEffect(() => {
    if (externalTaskId) {
      setSelectedTaskId(externalTaskId)
      if (onClearExternalTaskId) onClearExternalTaskId()
    }
  }, [externalTaskId, onClearExternalTaskId])

  useEffect(() => {
    if (quickCreateCounter > 0) {
      setEditingTask(null)
      setIsFormModalOpen(true)
    }
  }, [quickCreateCounter])

  // Silent auto-sync polling every 45s (tanpa memicu kedip loading)
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden && !isFormModalOpen && !activeDragTask) {
        setSilentTick((t) => t + 1)
      }
    }, 45000)
    return () => clearInterval(timer)
  }, [isFormModalOpen, activeDragTask])

  const activeProject = projects.find((p) => String(p.id) === String(projectId))

  const divisions = useMemo(() => {
    const set = new Set(users.map((u) => u.division).filter(Boolean))
    return Array.from(set).sort()
  }, [users])

  const queryParams = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      project_id: workspaceMode === "project" && projectId !== "all" ? projectId : undefined,
      my_tasks: workspaceMode === "myTasks" ? 1 : undefined,
      user_id: selectedUserId !== "all" ? selectedUserId : undefined,
      priority: priorityFilter !== "all" ? priorityFilter : undefined,
      division: divisionFilter !== "all" ? divisionFilter : undefined,
      label_id: labelFilter !== "all" ? labelFilter : undefined,
      review_status: reviewFilter !== "all" ? reviewFilter : undefined,
      overdue: overdueOnly ? 1 : undefined,
      archived: showArchived ? 1 : undefined,
    }),
    [debouncedSearch, workspaceMode, projectId, selectedUserId, priorityFilter, divisionFilter, labelFilter, reviewFilter, overdueOnly, showArchived]
  )

  const availableTasks = useMemo(
    () => sections.flatMap((s) => s.tasks || []),
    [sections]
  )

  // Fetch grouped sections (powers List, Board, AND Timeline seamlessly; silent on background poll!)
  useEffect(() => {
    if (!currentUser || viewMode === "calendar") return
    let active = true
    const isSilent = silentTick !== lastSilentTickRef.current
    lastSilentTickRef.current = silentTick

    const loadSections = async () => {
      if (!isSilent) setLoading(true)
      setError("")
      try {
        const res = await getBoardTasks(queryParams)
        if (!active) return
        const payload = res.data
        if (payload.mode === "project" && Array.isArray(payload.columns)) {
          setSections(
            payload.columns.map((c) => ({
              key: `col-${c.id}`,
              columnId: c.id,
              status: c.status_mapping,
              title: c.name,
              color: c.color,
              tasks: Array.isArray(c.tasks) ? c.tasks : [],
            }))
          )
        } else {
          setSections([
            { key: "not_started", columnId: null, status: "not_started", title: "Belum Dimulai", color: "#8b8c8e", tasks: payload.not_started || [] },
            { key: "in_progress", columnId: null, status: "in_progress", title: "Sedang Dikerjakan", color: "#4573d2", tasks: payload.in_progress || [] },
            { key: "completed", columnId: null, status: "completed", title: "Selesai", color: "#25a26b", tasks: payload.completed || [] },
            { key: "cancelled", columnId: null, status: "cancelled", title: "Dibatalkan", color: "#f06a6a", tasks: payload.cancelled || [] },
          ])
        }
      } catch {
        if (active && !isSilent) setError("Gagal memuat data tugas.")
      } finally {
        if (active && !isSilent) setLoading(false)
      }
    }
    loadSections()
    return () => {
      active = false
    }
  }, [queryParams, currentUser, viewMode, refreshTick, silentTick])

  // Inline Quick Add Task in Section / Column
  const handleQuickInlineAdd = async (title, section) => {
    setBannerError("")
    try {
      await createTask({
        title,
        status: section.status,
        priority: "medium",
        project_id: workspaceMode === "project" && projectId !== "all" ? Number(projectId) : null,
        column_id: section.columnId || null,
        assignee_id: workspaceMode === "myTasks" ? currentUser?.id : null,
      })
      refresh()
      if (workspaceMode === "project" && projectId !== "all" && onRefreshProjects) onRefreshProjects()
    } catch (err) {
      setBannerError(err.response?.data?.message || "Gagal menambah tugas.")
    }
  }

  const handleToggleQuick = async (task) => {
    setBannerError("")
    try {
      await toggleTaskStatus(task.id)
      refresh()
      if (task.project_id && onRefreshProjects) onRefreshProjects()
    } catch (err) {
      setBannerError(err.response?.data?.errors?.status?.[0] || err.response?.data?.message || "Selesaikan semua subtask terlebih dahulu.")
    }
  }

  const handleArchiveToggle = async (task) => {
    try {
      if (task.archived_at) await unarchiveTask(task.id)
      else await archiveTask(task.id)
      refresh()
      if (task.project_id && onRefreshProjects) onRefreshProjects()
    } catch (err) {
      setBannerError(err.response?.data?.message || "Gagal mengubah arsip.")
    }
  }

  // Board Drag & Drop (Supports both Task Cards & Horizontal Project Column Reordering)
  const findSectionById = (id) => {
    const cleanKey = typeof id === "string" && id.startsWith("drop-") ? id.replace("drop-", "") : id
    return sections.find((s) => s.key === cleanKey) || sections.find((s) => s.tasks.some((t) => t.id === id))
  }

  const handleDragStart = (event) => {
    if (event.active.data.current?.type === "column") {
      setActiveDragTask(null)
      setBannerError("")
      return
    }
    const sec = findSectionById(event.active.id)
    setActiveDragTask(sec?.tasks.find((t) => t.id === event.active.id) || null)
    setBannerError("")
  }

  const handleDragEnd = async (event) => {
    const { active, over } = event
    setActiveDragTask(null)
    if (!over) return

    // Horizontal Column Drag in Project Mode
    if (active.data.current?.type === "column") {
      const targetSec = findSectionById(over.id)
      if (!targetSec || targetSec.key === active.id) return
      const oldIdx = sections.findIndex((s) => s.key === active.id)
      const newIdx = sections.findIndex((s) => s.key === targetSec.key)
      if (oldIdx < 0 || newIdx < 0 || oldIdx === newIdx) return

      const prevSections = sections
      const reorderedCols = arrayMove(sections, oldIdx, newIdx)
      setSections(reorderedCols)

      try {
        await reorderProjectColumns(
          Number(projectId),
          reorderedCols.map((c) => c.columnId).filter(Boolean)
        )
        if (onRefreshProjects) onRefreshProjects()
      } catch (err) {
        setSections(prevSections)
        setBannerError(err.response?.data?.message || "Gagal menyimpan urutan kolom.")
      }
      return
    }

    const sourceSec = findSectionById(active.id)
    const targetSec = findSectionById(over.id)
    if (!sourceSec || !targetSec) return

    const movedTask = sourceSec.tasks.find((t) => t.id === active.id)
    if (!movedTask) return

    const prevSections = sections
    let nextOrderedIds = []

    const nextSections = sections.map((sec) => {
      if (sourceSec.key === targetSec.key && sec.key === sourceSec.key) {
        const oldIdx = sec.tasks.findIndex((t) => t.id === active.id)
        const newIdx = sec.tasks.findIndex((t) => t.id === over.id)
        const reordered = newIdx >= 0 ? arrayMove(sec.tasks, oldIdx, newIdx) : sec.tasks
        nextOrderedIds = reordered.map((t) => t.id)
        return { ...sec, tasks: reordered }
      }
      if (sec.key === sourceSec.key) {
        return { ...sec, tasks: sec.tasks.filter((t) => t.id !== active.id) }
      }
      if (sec.key === targetSec.key) {
        const without = sec.tasks.filter((t) => t.id !== active.id)
        const overIdx = without.findIndex((t) => t.id === over.id)
        const insertIdx = overIdx >= 0 ? overIdx : without.length
        const updated = { ...movedTask, status: targetSec.status, column_id: targetSec.columnId }
        const list = [...without]
        list.splice(insertIdx, 0, updated)
        nextOrderedIds = list.map((t) => t.id)
        return { ...sec, tasks: list }
      }
      return sec
    })

    setSections(nextSections)

    try {
      await reorderTasks({
        task_id: movedTask.id,
        status: targetSec.status,
        column_id: targetSec.columnId,
        ordered_ids: nextOrderedIds,
      })
    } catch (err) {
      setSections(prevSections)
      setBannerError(
        err.response?.data?.errors?.status?.[0] ||
          err.response?.data?.message ||
          "Gagal memindahkan tugas."
      )
    }
  }

  const handleFormSubmit = async (taskData, extras = {}) => {
    if (editingTask) {
      await updateTask(editingTask.id, taskData)
    } else {
      const res = await createTask(taskData)
      const createdId = res?.data?.data?.id
      const queuedFiles = extras?.queuedFiles || []
      const queuedLinks = extras?.queuedLinks || []

      if (createdId && (queuedFiles.length > 0 || queuedLinks.length > 0)) {
        const failedNames = []
        for (let i = 0; i < queuedFiles.length; i++) {
          if (extras.onUploadProgress) {
            extras.onUploadProgress(`Mengunggah lampiran (${i + 1}/${queuedFiles.length})...`)
          }
          try {
            await uploadAttachment(createdId, queuedFiles[i])
          } catch {
            failedNames.push(queuedFiles[i].name)
          }
        }
        for (const url of queuedLinks) {
          try {
            await addLinkAttachment(createdId, url)
          } catch {
            failedNames.push(url)
          }
        }
        if (failedNames.length > 0) {
          setBannerError(`Tugas berhasil dibuat, namun sebagian lampiran gagal diunggah: ${failedNames.join(", ")}`)
        }
      }
    }
    setIsFormModalOpen(false)
    setEditingTask(null)
    refresh()
    if (onRefreshProjects) onRefreshProjects()
  }

  const handleRescheduleTimeline = async (task, startIso, dueIso) => {
    setBannerError("")
    try {
      await updateTask(task.id, {
        start_date: startIso,
        due_date: dueIso,
        expected_updated_at: task.updated_at,
      })
      refresh()
    } catch (err) {
      setBannerError(err.response?.data?.message || "Gagal mengubah jadwal tugas di Timeline.")
    }
  }

  const toggleSelectTaskId = (id) => {
    setSelectedTaskIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const toggleSelectSectionIds = (ids) => {
    const allIn = ids.every((id) => selectedTaskIds.includes(id))
    if (allIn) {
      setSelectedTaskIds((prev) => prev.filter((id) => !ids.includes(id)))
    } else {
      setSelectedTaskIds((prev) => Array.from(new Set([...prev, ...ids])))
    }
  }

  const runBulkAction = async (payload) => {
    if (selectedTaskIds.length === 0) return
    if (payload.action === "delete" && !window.confirm(`Pindahkan ${selectedTaskIds.length} tugas terpilih ke Sampah?`)) {
      return
    }
    setBulkBusy(true)
    setBannerError("")
    try {
      await bulkTaskAction({ task_ids: selectedTaskIds, ...payload })
      setSelectedTaskIds([])
      refresh()
      if (onRefreshProjects) onRefreshProjects()
    } catch (err) {
      setBannerError(err.response?.data?.message || "Gagal menjalankan aksi massal.")
    } finally {
      setBulkBusy(false)
    }
  }

  const handleExportTasksCsv = async () => {
    setExportingCsv(true)
    try {
      const res = await exportTasksCsv(queryParams)
      const blob = new Blob([res.data], { type: "text/csv;charset=utf-8;" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `sela-daftar-tugas-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch {
      setBannerError("Gagal mengunduh file Excel (CSV).")
    } finally {
      setExportingCsv(false)
    }
  }

  const handleToggleProjectStar = async () => {
    if (!activeProject) return
    try {
      await toggleProjectFavorite(activeProject.id)
      if (onRefreshProjects) onRefreshProjects()
    } catch {
      // ignore
    }
  }

  const openTrash = async () => {
    setIsTrashOpen(true)
    setLoadingTrash(true)
    try {
      const res = await getTrashedTasks()
      setTrashedTasks(res.data.data || [])
    } finally {
      setLoadingTrash(false)
    }
  }

  const headerTitle =
    workspaceMode === "project" && activeProject
      ? activeProject.name
      : workspaceMode === "myTasks"
      ? "Tugas Saya"
      : "Semua Tugas"

  return (
    <div className="flex flex-col h-full bg-[#F7F5EF]">
      {/* Sela Workspace Header */}
      <div className="bg-white border-b border-[#E5E1D6] px-5 sm:px-6 pt-4 flex-shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-3 min-w-0">
            {workspaceMode === "project" && activeProject ? (
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center text-white flex-shrink-0"
                style={{ backgroundColor: activeProject.color || "#4573d2" }}
              >
                <FolderKanban className="w-5 h-5" />
              </div>
            ) : workspaceMode === "myTasks" ? (
              <img
                src={currentUser?.profile_photo_url}
                alt={currentUser?.name || "User"}
                width={36}
                height={36}
                className="w-9 h-9 rounded-full object-cover border border-[#e5e2e1] flex-shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-[#1F4D3A] flex items-center justify-center text-[#F7F5EF] flex-shrink-0">
                <FolderKanban className="w-5 h-5" />
              </div>
            )}

            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-semibold text-[#1e1f21] tracking-tight truncate">
                {headerTitle}
              </h1>
              {workspaceMode === "project" && activeProject?.description && (
                <p className="text-xs text-[#6d6e6f] truncate">{activeProject.description}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {workspaceMode === "project" && activeProject && (
              <>
                <div className="hidden sm:flex items-center -space-x-1.5 mr-1">
                  {(activeProject.members || []).slice(0, 4).map((m) => (
                    <img
                      key={m.id}
                      src={m.profile_photo_url}
                      alt={m.name}
                      title={m.name}
                      width={26}
                      height={26}
                      className="w-6 h-6 rounded-full object-cover border-2 border-white"
                    />
                  ))}
                  {(activeProject.members || []).length > 4 && (
                    <span className="w-6 h-6 rounded-full bg-[#f5f3f3] border-2 border-white text-[10px] font-semibold text-[#6d6e6f] flex items-center justify-center">
                      +{activeProject.members.length - 4}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleToggleProjectStar}
                  aria-label={activeProject.is_favorite ? "Hapus dari favorit" : "Tandai proyek favorit"}
                  title={activeProject.is_favorite ? "Hapus dari favorit" : "Tandai proyek favorit"}
                  className="p-1.5 rounded-md border border-[#E5E1D6] bg-white hover:bg-[#F7F5EF]"
                >
                  <Star
                    className={`w-4 h-4 ${
                      activeProject.is_favorite ? "text-[#D97A4A] fill-[#F7B896]" : "text-[#A7C4B2]"
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => onEditProject && onEditProject(activeProject)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#e5e2e1] bg-white hover:bg-[#f5f3f3] text-xs font-medium text-[#1e1f21]"
                >
                  <Settings className="w-3.5 h-3.5 text-[#6d6e6f]" />
                  Atur Proyek & Kolom
                </button>
              </>
            )}
          </div>
        </div>

        {/* Asana Underline View Tabs */}
        <div className="flex items-center gap-6 overflow-x-auto" role="tablist">
          {[
            { id: "list", label: "Daftar", icon: List },
            { id: "board", label: "Papan", icon: LayoutGrid },
            { id: "timeline", label: "Timeline", icon: GanttChart },
            { id: "calendar", label: "Kalender", icon: Calendar },
          ].map((tab) => {
            const Icon = tab.icon
            const active = viewMode === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setViewMode(tab.id)}
                className={`inline-flex items-center gap-1.5 pb-2.5 text-[13px] font-semibold border-b-2 whitespace-nowrap transition-colors ${
                  active
                    ? "border-[#1F4D3A] text-[#1F4D3A]"
                    : "border-transparent text-[#5A6863] hover:text-[#202B28]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Compact Asana Toolbar (Add Task + Filters: Prioritas, Divisi, Label, Terlambat, Arsip, Sampah) */}
      <div className="bg-white border-b border-[#edeae9] px-5 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingTask(null)
              setIsFormModalOpen(true)
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah tugas
          </button>

          <button
            type="button"
            onClick={openTrash}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#e5e2e1] bg-white hover:bg-[#f5f3f3] text-xs font-medium text-[#6d6e6f]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Sampah
          </button>

          <button
            type="button"
            onClick={handleExportTasksCsv}
            disabled={exportingCsv}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E5E1D6] bg-white hover:bg-[#F7F5EF] text-xs font-medium text-[#202B28] disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-[#1F4D3A]" />
            {exportingCsv ? "Mengunduh..." : "Export CSV"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(currentUser?.role === "admin" || currentUser?.role === "semi_admin") && workspaceMode !== "myTasks" && (
            <select
              aria-label="Filter PIC / Pengguna"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="px-2 py-1 rounded-md border border-[#e5e2e1] bg-white text-xs text-[#1e1f21]"
            >
              <option value="all">Semua PIC</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter Prioritas"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-2 py-1 rounded-md border border-[#e5e2e1] bg-white text-xs text-[#1e1f21]"
          >
            <option value="all">Prioritas</option>
            <option value="high">Tinggi</option>
            <option value="medium">Sedang</option>
            <option value="low">Rendah</option>
          </select>

          <select
            aria-label="Filter Divisi"
            value={divisionFilter}
            onChange={(e) => setDivisionFilter(e.target.value)}
            className="px-2 py-1 rounded-md border border-[#e5e2e1] bg-white text-xs text-[#1e1f21]"
          >
            <option value="all">Divisi</option>
            {divisions.map((div) => (
              <option key={div} value={div}>
                {div}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Label"
            value={labelFilter}
            onChange={(e) => setLabelFilter(e.target.value)}
            className="px-2 py-1 rounded-md border border-[#e5e2e1] bg-white text-xs text-[#1e1f21]"
          >
            <option value="all">Label</option>
            {labels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Review"
            value={reviewFilter}
            onChange={(e) => setReviewFilter(e.target.value)}
            className="px-2 py-1 rounded-md border border-[#e5e2e1] bg-white text-xs text-[#1e1f21]"
          >
            <option value="all">Status Review</option>
            <option value="pending_review">Menunggu Review</option>
            <option value="changes_requested">Perlu Revisi</option>
            <option value="approved">Disetujui</option>
          </select>

          <button
            type="button"
            onClick={() => setOverdueOnly((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold ${
              overdueOnly
                ? "bg-[#F7B896] border-[#E79E76] text-[#202B28]"
                : "bg-white border-[#E5E1D6] text-[#5A6863] hover:bg-[#F7F5EF]"
            }`}
          >
            <AlertTriangle className="w-3 h-3" />
            Terlambat
          </button>

          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold ${
              showArchived
                ? "bg-[#A7C4B2] border-[#8FB29C] text-[#202B28]"
                : "bg-white border-[#E5E1D6] text-[#5A6863] hover:bg-[#F7F5EF]"
            }`}
          >
            <Archive className="w-3 h-3" />
            Arsip
          </button>

          <button
            type="button"
            onClick={refresh}
            aria-label="Sinkronkan tugas"
            title="Sinkronkan ulang"
            className="p-1.5 rounded-md border border-[#e5e2e1] bg-white hover:bg-[#f5f3f3] text-[#6d6e6f]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {bannerError && (
        <div role="alert" className="mx-6 mt-3 px-3.5 py-2 rounded-lg bg-[#fdecec] border border-[#f5c2c2] text-xs text-[#b42318] flex items-center justify-between">
          <span>{bannerError}</span>
          <button type="button" onClick={() => setBannerError("")} className="font-semibold hover:underline">
            Tutup
          </button>
        </div>
      )}

      {/* Main Workspace Canvas */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {viewMode === "calendar" ? (
          <div className="p-5 h-full overflow-y-auto custom-scrollbar">
            <TaskCalendarView filters={queryParams} onViewTask={(t) => setSelectedTaskId(t.id)} />
          </div>
        ) : loading ? (
          <div className="h-full flex items-center justify-center bg-[#F7F5EF]">
            <SelaLoader size={68} variant="light" mode="loader" label="Memuat tugas..." />
          </div>
        ) : error ? (
          <div className="m-6 p-4 rounded-lg bg-[#fdecec] text-sm text-[#b42318]">{error}</div>
        ) : viewMode === "list" ? (
          <div className="h-full overflow-y-auto custom-scrollbar bg-white">
            {/* Asana Spreadsheet Column Headers */}
            <div className="hidden sm:grid grid-cols-12 items-center px-6 py-2 border-b border-[#edeae9] text-[11px] font-medium text-[#6d6e6f] sticky top-0 bg-white z-10">
              <div className="col-span-5">Nama tugas</div>
              <div className="col-span-2 px-2 border-l border-[#f2efee]">Penanggung jawab</div>
              <div className="col-span-1 px-2 border-l border-[#f2efee]">Tenggat</div>
              <div className="col-span-1 px-2 border-l border-[#f2efee]">Prioritas</div>
              <div className="col-span-2 px-2 border-l border-[#f2efee]">Label</div>
              <div className="col-span-1 text-right">Arsip</div>
            </div>
            <div className="py-1 pb-20">
              {sections.map((sec) => (
                <AsanaListSection
                  key={sec.key}
                  section={sec}
                  selectedIds={selectedTaskIds}
                  onToggleSelect={toggleSelectTaskId}
                  onToggleSelectSection={toggleSelectSectionIds}
                  onSelectTask={(t) => setSelectedTaskId(t.id)}
                  onToggleTask={handleToggleQuick}
                  onArchiveTask={handleArchiveToggle}
                  onQuickInlineAdd={handleQuickInlineAdd}
                  currentUser={currentUser}
                />
              ))}
            </div>

            {/* Floating Bulk Actions Bar */}
            {selectedTaskIds.length > 0 && (
              <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 max-w-[95vw] bg-[#1F4D3A] text-[#F7F5EF] px-4 py-2.5 rounded-2xl shadow-xl border border-[#2B5E49] flex flex-wrap lg:flex-nowrap items-center gap-2 text-xs whitespace-nowrap">
                <span className="font-semibold px-2 py-0.5 rounded-full bg-[#2E6B52]">
                  {selectedTaskIds.length} tugas dipilih
                </span>

                <select
                  aria-label="Ubah PIC massal"
                  defaultValue=""
                  disabled={bulkBusy}
                  onChange={(e) => {
                    if (e.target.value) runBulkAction({ action: "assign", assignee_id: Number(e.target.value) })
                    e.target.value = ""
                  }}
                  className="px-2 py-1 rounded-lg bg-[#285E48] border border-[#3B775E] text-[#F7F5EF] text-xs"
                >
                  <option value="">Ubah PIC...</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Pindah proyek massal"
                  defaultValue=""
                  disabled={bulkBusy}
                  onChange={(e) => {
                    if (e.target.value !== "") {
                      runBulkAction({
                        action: "move_project",
                        project_id: e.target.value === "none" ? null : Number(e.target.value),
                      })
                    }
                    e.target.value = ""
                  }}
                  className="px-2 py-1 rounded-lg bg-[#285E48] border border-[#3B775E] text-[#F7F5EF] text-xs"
                >
                  <option value="">Pindah Proyek...</option>
                  <option value="none">Tanpa Proyek</option>
                  {projects
                    .filter((p) => !p.is_template)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>

                <select
                  aria-label="Ubah prioritas massal"
                  defaultValue=""
                  disabled={bulkBusy}
                  onChange={(e) => {
                    if (e.target.value) runBulkAction({ action: "update_priority", priority: e.target.value })
                    e.target.value = ""
                  }}
                  className="px-2 py-1 rounded-lg bg-[#285E48] border border-[#3B775E] text-[#F7F5EF] text-xs"
                >
                  <option value="">Prioritas...</option>
                  <option value="high">Tinggi</option>
                  <option value="medium">Sedang</option>
                  <option value="low">Rendah</option>
                </select>

                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => runBulkAction({ action: "archive" })}
                  className="px-2.5 py-1 rounded-lg bg-[#285E48] hover:bg-[#2E6B52] font-medium inline-flex items-center gap-1"
                >
                  <Archive className="w-3.5 h-3.5" /> Arsipkan
                </button>

                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => runBulkAction({ action: "delete" })}
                  className="px-2.5 py-1 rounded-lg bg-[#F7B896] hover:bg-[#F2A67E] text-[#202B28] font-semibold inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedTaskIds([])}
                  aria-label="Batalkan pilihan"
                  className="p-1 rounded hover:bg-[#285E48] text-[#A7C4B2]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        ) : viewMode === "timeline" ? (
          <div className="p-4 h-full">
            <TaskTimelineView
              sections={sections}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
              onRescheduleTask={handleRescheduleTimeline}
            />
          </div>
        ) : (
          /* Sela Warm Cream Kanban Board with Horizontal Column Reorder */
          <div className="h-full overflow-x-auto px-4 py-4 custom-scrollbar bg-[#F7F5EF]">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={sections.map((s) => s.key)}
                strategy={horizontalListSortingStrategy}
              >
                <div className="flex gap-3 h-full items-start">
                  {sections.map((sec) => (
                    <AsanaBoardColumn
                      key={sec.key}
                      section={sec}
                      canReorderColumns={workspaceMode === "project" && Boolean(sec.columnId)}
                      onSelectTask={(t) => setSelectedTaskId(t.id)}
                      onToggleTask={handleToggleQuick}
                      onQuickInlineAdd={handleQuickInlineAdd}
                      currentUser={currentUser}
                    />
                  ))}
                </div>
              </SortableContext>
              <DragOverlay>
                {activeDragTask ? (
                  <AsanaBoardCard
                    task={activeDragTask}
                    onSelect={() => {}}
                    onToggle={() => {}}
                    canModify={true}
                    isDragging={true}
                  />
                ) : null}
              </DragOverlay>
            </DndContext>
          </div>
        )}
      </div>

      {/* Asana Right Slide-Over Task Detail Drawer */}
      <TaskDrawer
        taskId={selectedTaskId}
        onClose={() => setSelectedTaskId(null)}
        currentUser={currentUser}
        users={users}
        projects={projects}
        labels={labels}
        availableTasks={availableTasks}
        onSelectTask={(t) => setSelectedTaskId(t.id)}
        onOpenFullEdit={(t) => {
          setSelectedTaskId(null)
          setEditingTask(t)
          setIsFormModalOpen(true)
        }}
        onMutated={() => {
          refresh()
          if (onRefreshProjects) onRefreshProjects()
        }}
      />

      {/* Full Task Form Modal */}
      {isFormModalOpen && (
        <Modal
          isOpen={isFormModalOpen}
          onClose={() => {
            setIsFormModalOpen(false)
            setEditingTask(null)
          }}
          title={editingTask ? "Edit Tugas" : "Buat Tugas Baru"}
        >
          <div className="max-h-[78vh] overflow-y-auto pr-2 custom-scrollbar">
            <TaskForm
              isFormOpen={isFormModalOpen}
              onSubmit={handleFormSubmit}
              onCancel={() => {
                setIsFormModalOpen(false)
                setEditingTask(null)
              }}
              task={editingTask}
              users={users}
              projects={projects}
              labels={labels}
              onLabelsChanged={fetchLabels}
              currentUser={currentUser}
              onAttachmentUpdate={refresh}
              initialProjectId={workspaceMode === "project" ? projectId : null}
            />
          </div>
        </Modal>
      )}

      {/* Trash Modal */}
      <Modal isOpen={isTrashOpen} onClose={() => setIsTrashOpen(false)} title="Sampah Tugas">
        <div className="space-y-2.5 max-h-[65vh] overflow-y-auto custom-scrollbar">
          {loadingTrash ? (
            <p className="text-xs text-[#6d6e6f] py-8 text-center">Memuat tugas terhapus...</p>
          ) : trashedTasks.length === 0 ? (
            <p className="text-xs text-[#6d6e6f] py-8 text-center">Sampah kosong.</p>
          ) : (
            trashedTasks.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#f9f8f8] border border-[#edeae9]"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[#1e1f21] truncate">{t.title}</p>
                  <p className="text-[11px] text-[#8b8c8e]">
                    Dihapus {t.deleted_at ? new Date(t.deleted_at).toLocaleDateString("id-ID") : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await restoreTask(t.id)
                      setTrashedTasks((prev) => prev.filter((x) => x.id !== t.id))
                      refresh()
                      if (onRefreshProjects) onRefreshProjects()
                    }}
                    className="px-2.5 py-1 rounded bg-[#eef3fc] hover:bg-[#dfe9fa] text-[#4573d2] text-xs font-medium inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Pulihkan
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm("Hapus permanen tugas ini?")) return
                      await forceDeleteTask(t.id)
                      setTrashedTasks((prev) => prev.filter((x) => x.id !== t.id))
                    }}
                    className="px-2.5 py-1 rounded bg-[#fdecec] hover:bg-[#fbd5d5] text-[#b42318] text-xs font-medium"
                  >
                    Hapus Permanen
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  )
}
