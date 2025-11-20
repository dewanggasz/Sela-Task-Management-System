"use client"

import React, { useState, useEffect, useCallback, useRef } from "react"
// --- PERBAIKAN ERROR IMPORT ---
// Mengembalikan path import ke struktur TANPA ekstensi file
import { getTasks, getTask, createTask, updateTask, deleteTask, getUsers, getBoardTasks } from "../services/api"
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
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import Modal from "../components/Modal"
// --- PERBAIKAN ERROR IMPORT: Placeholder untuk TaskForm.jsx ---
// import TaskForm from "../components/TaskForm" 
import TaskDetailModal from "../components/TaskDetailModal"
import {
  Eye,
  Pencil,
  Trash2,
  Plus,
  Search,
  Filter,
  User,
  Users,
  ArrowDownUp,
  ChevronDown,
  Clock,
  CheckCircle2,
  Circle,
  XCircle,
  PlayCircle,
  Calendar,
  Target,
  Zap,
  CornerDownRight,
  BarChartHorizontal,
  ChevronLeft,
  ChevronRight,
  List,
  LayoutGrid,
  CheckSquare,
  Loader2,
  GripVertical,
} from "lucide-react"

// Hook untuk debouncing input
function useDebounce(value, delay) {
  const [debouncedValue, setDebouncedValue] = useState(value)
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value)
    }, delay)
    return () => {
      clearTimeout(handler)
    }
  }, [value, delay])
  return debouncedValue
}

// Komponen Select Kustom
const CustomSelect = ({ options, value, onChange, placeholder, icon: Icon, className = "" }) => {
  const [isOpen, setIsOpen] = useState(false)
  const selectRef = useRef(null)
  const selectedOption = options.find((option) => option.value === value)

  useEffect(() => {
    function handleClickOutside(event) {
      if (selectRef.current && !selectRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const handleOptionClick = (optionValue) => { onChange(optionValue); setIsOpen(false) }

  return (
    <div className={`relative ${className}`} ref={selectRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200 bg-white hover:bg-slate-50 hover:border-slate-400 group min-h-[40px]"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="flex items-center gap-2">
          {Icon && <Icon className="h-4 w-4 text-slate-500 group-hover:text-slate-700 transition-colors" />}
          <span className="font-medium text-slate-700 text-sm truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 text-slate-400 transition-all duration-200 group-hover:text-slate-600 flex-shrink-0 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>
      {isOpen && (
        <ul
          className="absolute z-30 w-full bg-white border border-slate-300 rounded-lg shadow-lg mt-1 max-h-60 overflow-auto"
          role="listbox"
        >
          {options.map((option) => (
            <li
              key={option.value}
              onClick={() => handleOptionClick(option.value)}
              className={`px-3 py-2.5 text-sm cursor-pointer transition-all duration-150 first:rounded-t-lg last:rounded-b-lg ${
                option.value === value
                  ? "bg-blue-50 font-semibold text-blue-900 border-l-3 border-blue-500"
                  : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
              }`}
              role="option"
              aria-selected={option.value === value}
            >
              {option.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// Komponen Paginasi
const Pagination = ({ meta, onPageChange }) => {
  if (!meta || meta.last_page <= 1) return null

  const getVisiblePages = () => {
    const current = meta.current_page
    const total = meta.last_page
    const delta = 1
    const left = current - delta
    const right = current + delta
    const range = []
    const rangeWithDots = []

    for (let i = 1; i <= total; i++) {
      if (i === 1 || i === total || (i >= left && i <= right)) {
        range.push(i)
      }
    }

    let l
    for (const i of range) {
      if (l) {
        if (i - l === 2) {
          rangeWithDots.push(l + 1)
        } else if (i - l !== 1) {
          rangeWithDots.push("...")
        }
      }
      rangeWithDots.push(i)
      l = i
    }

    return rangeWithDots
  }

  return (
    <div className="mt-8 pt-6 border-t border-slate-200">
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
        <p className="text-sm text-slate-600 font-medium">
          Menampilkan <span className="text-slate-900 font-semibold">{meta.from}</span> -{" "}
          <span className="text-slate-900 font-semibold">{meta.to}</span> dari{" "}
          <span className="text-slate-900 font-semibold">{meta.total}</span> hasil
        </p>
        <div className="flex items-center space-x-1">
          <button
            onClick={() => onPageChange(meta.current_page - 1)}
            disabled={meta.current_page === 1}
            className="px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 hover:border-slate-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
          >
            <ChevronLeft className="h-4 w-4"/>
          </button>

          <div className="flex items-center space-x-1">
            {getVisiblePages().map((page, index) =>
              page === "..." ? (
                <span key={`dot-${index}`} className="px-2 py-2 text-slate-400 font-medium text-sm">...</span>
              ) : (
                <button
                  key={page}
                  onClick={() => onPageChange(page)}
                  className={`px-3 py-2 text-sm font-medium rounded-lg transition-all duration-200 ${
                    page === meta.current_page
                      ? "bg-blue-600 text-white shadow-md"
                      : "text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 hover:border-slate-400"
                  }`}
                >
                  {page}
                </button>
              ),
            )}
          </div>

          <button
            onClick={() => onPageChange(meta.current_page + 1)}
            disabled={meta.current_page === meta.last_page}
            className="px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 hover:border-slate-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
          >
            <ChevronRight className="h-4 w-4"/>
          </button>
        </div>
      </div>
    </div>
  )
}


// Komponen Badge Status
const StatusBadge = ({ status }) => {
  const statusConfig = {
    not_started: { label: "Belum Dimulai", color: "bg-slate-100 text-slate-700 border-slate-200", icon: Circle },
    in_progress: { label: "Dikerjakan", color: "bg-blue-100 text-blue-700 border-blue-200", icon: PlayCircle },
    completed: { label: "Selesai", color: "bg-green-100 text-green-700 border-green-200", icon: CheckCircle2 },
    cancelled: { label: "Dibatalkan", color: "bg-red-100 text-red-700 border-red-200", icon: XCircle },
  }
  const config = statusConfig[status] || statusConfig.not_started;
  const IconComponent = config.icon;
  return ( <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium border whitespace-nowrap ${config.color}`}><IconComponent className="h-3 w-3" />{config.label}</span> )
}

// Komponen Badge Prioritas
const PriorityBadge = ({ priority }) => {
  const priorityConfig = {
    low: { label: "Rendah", color: "bg-gray-100 text-gray-700 border-gray-200" },
    medium: { label: "Sedang", color: "bg-yellow-100 text-yellow-700 border-yellow-200" },
    high: { label: "Tinggi", color: "bg-red-100 text-red-700 border-red-200" },
  }
  const config = priorityConfig[priority] || priorityConfig.medium;
  return ( <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium border whitespace-nowrap ${config.color}`}><Zap className="h-3 w-3" />{config.label}</span> )
}

// Komponen Avatar
const Avatar = ({ user, size = "sm" }) => {
  if (!user) return null
  const sizeClasses = { sm: "h-7 w-7 text-xs", md: "h-8 w-8 text-sm", lg: "h-10 w-10 text-base" }
  const initials = user.name?.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2) || "??"
  return (
    <div className={`${sizeClasses[size]} rounded-full bg-gradient-to-br from-blue-100 to-blue-200 border border-blue-300 flex items-center justify-center font-semibold text-blue-700 overflow-hidden flex-shrink-0`} title={user.name}>
      {user.profile_photo_url ? ( <img src={user.profile_photo_url} alt={user.name} className="w-full h-full object-cover" /> ) : ( <span>{initials}</span> )}
    </div>
  )
}

// Komponen Avatar Kolaborator
const CollaboratorAvatars = ({ collaborators }) => {
  const team = collaborators || []
  if (team.length === 0) return <span className="text-xs text-slate-500">-</span>
  const displayLimit = 3
  const displayedTeam = team.slice(0, displayLimit)
  const hiddenCount = team.length - displayedTeam.length
  return (
    <div className="flex items-center -space-x-2">
      {displayedTeam.map((user) => ( <Avatar key={user.id} user={user} /> ))}
      {hiddenCount > 0 && (
        <div className="h-7 w-7 rounded-full bg-slate-600 flex items-center justify-center text-xs font-bold text-white border-2 border-white z-10 ring-1 ring-slate-700">
          +{hiddenCount}
        </div>
      )}
    </div>
  )
}

// Komponen Progress Bar
const ProgressBar = ({ percentage }) => {
  const clampedPercentage = Math.max(0, Math.min(100, Number(percentage) || 0));
  let bgColor = 'bg-blue-500';
  if (clampedPercentage >= 100) bgColor = 'bg-green-500';
  else if (clampedPercentage > 0) bgColor = 'bg-blue-500'; 
  else bgColor = 'bg-slate-300'; 

  return (
    <div className="flex items-center gap-2">
       <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
        <div className={`h-full ${bgColor} rounded-full transition-all duration-500`} style={{ width: `${clampedPercentage}%` }} />
      </div>
      <span className="text-xs font-semibold text-slate-600 w-8 text-right">
        {Math.round(clampedPercentage)}%
      </span>
    </div>
  )
}

// Komponen Tombol Aksi
const ActionButtons = ({ task, onEdit, onDelete, onView, currentUser }) => {
  const isCreatorOrAdmin = task.user?.id === currentUser?.id || currentUser?.role === 'admin';
  const canEditAsCollaborator = task.collaborators && task.collaborators.some(c => c.id === currentUser?.id && c.permission === 'edit');
  const canModify = isCreatorOrAdmin || canEditAsCollaborator;
  const canDelete = isCreatorOrAdmin;

  return (
    <div className="flex items-center justify-end space-x-1">
      <button onClick={() => onView(task)} className="p-1.5 text-slate-400 hover:text-green-600 hover:bg-green-50 rounded-md transition-all group" title="Lihat Detail"><Eye className="h-3.5 w-3.5 group-hover:scale-110" /></button>
      {canModify && ( <button onClick={() => onEdit(task)} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-all group" title="Edit Tugas"><Pencil className="h-3.5 w-3.5 group-hover:scale-110" /></button> )}
      {canDelete && ( <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDelete(task.id) }} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-all group" title="Hapus Tugas"><Trash2 className="h-3.5 w-3.5 group-hover:scale-110" /></button> )}
    </div>
  )
}

// Komponen Rekursif untuk Baris Tugas
const TaskRow = ({ task, level, onEdit, onDelete, onView, currentUser }) => {
  const [isExpanded, setIsExpanded] = useState(true);

  const formatDateTime = (dateString) => {
    if (!dateString) return "N/A"
    try {
        const date = new Date(dateString.includes('T') ? dateString : dateString.replace(' ', 'T'));
        if (isNaN(date.getTime())) return "Invalid Date";
        return date.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: '2-digit', minute: '2-digit', hour12: false });
    } catch (e) { return "Invalid Date"; }
  }

  const isOverdue = (dueDateString, status) => {
    if (!dueDateString || status === 'completed' || status === 'cancelled') return false
    try {
       const dueDate = new Date(dueDateString.includes('T') ? dueDateString : dueDateString.replace(' ', 'T'));
       if (isNaN(dueDate.getTime())) return false;
       return dueDate < new Date();
    } catch (e) { return false; }
  }
  
  const hasSubtasks = task.hasSubtasks; 
  const isSubtask = level > 0;

  return (
    <>
      <tr className={`hover:bg-slate-50 transition-all duration-200 group ${isSubtask ? 'bg-slate-50/30' : ''}`}>
        <td className={`px-4 py-3 w-[250px]`} style={{ paddingLeft: `${1 + level * 1.5}rem` }}>
           <div className="flex items-center gap-2">
             {hasSubtasks && (
               <button onClick={() => setIsExpanded(!isExpanded)} className="p-0.5 rounded text-slate-400 hover:bg-slate-200 flex-shrink-0">
                 <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${isExpanded ? 'rotate-0' : '-rotate-90'}`} />
               </button>
             )}
             {!hasSubtasks && <div className="w-[18px] flex-shrink-0"></div>}
             
             {isSubtask && <CornerDownRight size={14} className="text-slate-400 flex-shrink-0 mr-1" />}
             
             <div className="text-sm font-semibold text-slate-900 group-hover:text-blue-600 transition-colors truncate pr-2 flex-1" title={task.title}>
              {task.title}
             </div>
             {task.story_points != null && ( <span className="text-xs font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded flex-shrink-0">{task.story_points} SP</span> )}
           </div>
        </td>
        <td className="px-3 py-3 w-[120px]">
          <StatusBadge status={task.status} />
        </td>
        <td className="px-3 py-3 w-[110px]">
          <PriorityBadge priority={task.priority} />
        </td>
        <td className="px-3 py-3 w-[120px]">
          <ProgressBar percentage={task.progress_percent} />
        </td>
        <td className="px-3 py-3 w-[140px]">
          <CollaboratorAvatars collaborators={task.collaborators} />
        </td>
        <td className="px-3 py-3 w-[120px]">
          <span className="text-xs font-medium text-slate-700 truncate" title={task.user?.name}>{task.user?.name}</span>
        </td>
        <td className="px-3 py-3 w-[110px]">
          <span className="text-xs text-slate-600 font-medium">{formatDateTime(task.created_at).split(',')[0]}</span>
        </td>
        <td className="px-3 py-3 w-[120px]">
          <span className={`text-xs font-medium ${isOverdue(task.due_date, task.status) ? "text-red-600 font-semibold" : "text-slate-700"}`}>
             {task.due_date ? formatDateTime(task.due_date).split(',')[0] : 'N/A'}
            {task.due_date && <span className="block text-[10px] text-slate-500">{formatDateTime(task.due_date).split(',')[1]?.trim()}</span>}
          </span>
        </td>
        <td className="px-4 py-3 text-left w-[70px]">
          <ActionButtons task={task} onEdit={onEdit} onDelete={onDelete} onView={onView} currentUser={currentUser} />
        </td>
      </tr>

      {isExpanded && hasSubtasks && task.children && task.children.map(child => (
        <TaskRow
          key={child.id}
          task={child}
          level={level + 1}
          onEdit={onEdit}
          onDelete={onDelete}
          onView={onView}
          currentUser={currentUser}
        />
      ))}
    </>
  )
}


// Komponen Wrapper Tampilan Tugas (Tabel)
const TaskDisplay = ({ tasks, onEdit, onDelete, onView, currentUser }) => {
  
  const tableContainerRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);

  const handleMouseDown = (e) => {
    if (!tableContainerRef.current) return;
    setIsDragging(true);
    setStartX(e.pageX - tableContainerRef.current.offsetLeft);
    setScrollLeft(tableContainerRef.current.scrollLeft);
    tableContainerRef.current.style.cursor = 'grabbing';
    tableContainerRef.current.style.userSelect = 'none';
  };

  const handleMouseLeave = () => {
    if (!isDragging) return;
    setIsDragging(false);
    if (tableContainerRef.current) {
       tableContainerRef.current.style.cursor = 'grab';
       tableContainerRef.current.style.userSelect = 'auto';
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    if (tableContainerRef.current) {
      tableContainerRef.current.style.cursor = 'grab';
      tableContainerRef.current.style.userSelect = 'auto';
    }
  };

  const handleMouseMove = (e) => {
    if (!isDragging || !tableContainerRef.current) return;
    e.preventDefault(); 
    const x = e.pageX - tableContainerRef.current.offsetLeft;
    const walk = (x - startX) * 2; 
    tableContainerRef.current.scrollLeft = scrollLeft - walk;
  };

  return (
    <>
      <div className="hidden lg:block"> 
        <div 
          className="overflow-x-auto task-table-container bg-white border border-slate-200 rounded-xl shadow-sm"
          ref={tableContainerRef}
          onMouseDown={handleMouseDown}
          onMouseLeave={handleMouseLeave}
          onMouseUp={handleMouseUp}
          onMouseMove={handleMouseMove}
          style={{ cursor: 'grab' }} 
        >
          <table className="min-w-full table-fixed">
            <thead className="bg-gradient-to-r from-slate-50 to-slate-100 border-b border-slate-200 sticky top-0 z-10">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide w-[250px]">Tugas</th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide w-[120px]">Status</th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide w-[110px]">Prioritas</th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide w-[120px]">Progress</th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide w-[140px]">Tim</th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide w-[120px]">Pembuat</th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide w-[110px]">Dibuat</th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide w-[120px]">Jatuh Tempo</th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-slate-600 uppercase tracking-wide w-[70px]">Aksi</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
              {tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  level={0}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onView={onView}
                  currentUser={currentUser}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:hidden">
         {tasks.map((task) => (
            <div key={task.id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                <div className="flex justify-between items-start mb-3">
                    <h3 className="font-semibold text-slate-900">{task.title}</h3>
                    <StatusBadge status={task.status} />
                </div>
                 <ProgressBar percentage={task.progress_percent} />
                 <div className="text-xs text-slate-500 mt-2">Oleh: {task.user?.name} | Tempo: {new Date(task.due_date || Date.now()).toLocaleDateString("id-ID")}</div>
                 <div className="flex justify-end mt-3 pt-2 border-t">
                   <ActionButtons task={task} onEdit={onEdit} onDelete={onDelete} onView={onView} currentUser={currentUser}/>
                 </div>
                 {task.children && task.children.length > 0 && (
                    <div className="ml-4 mt-3 space-y-2 border-l pl-3">
                        {task.children.map(child => (
                            <div key={child.id} className="text-sm p-2 bg-slate-50 rounded flex justify-between items-center">
                               <span><CornerDownRight size={12} className="inline mr-1"/>{child.title}</span> <StatusBadge status={child.status}/>
                            </div>
                        ))}
                    </div>
                 )}
            </div>
         ))}
      </div>
    </>
  )
}

// --- KOMPONEN BOARD (REFAKTOR) ---

// DESAIN: Logika untuk border prioritas (Swiss Design)
const priorityBorders = {
  high: 'border-l-4 border-red-500',
  medium: 'border-l-4 border-yellow-500',
  low: 'border-l-4 border-slate-400',
};

// 3. Komponen Kartu Tugas (TaskCard) - Desain Ulang
const TaskCard = React.forwardRef(({ task, onView, onEdit, currentUser, style, isDragging, canModify, ...props }, ref) => {
  const totalChildren = task.children?.length || 0;
  const completedChildren = task.children?.filter(c => c.status === 'completed').length || 0;
  
  return (
    <div
      ref={ref}
      style={style}
      className={`bg-white rounded-lg border border-slate-200 pl-3 pr-2 py-3 transition-colors duration-200 w-full ${
        priorityBorders[task.priority] || 'border-l-4 border-transparent'
      } ${
        isDragging 
          ? 'shadow-2xl shadow-blue-200/50 scale-105'
          : 'hover:border-slate-300'
      }`}
    >
      <div className="flex justify-end -mt-1 -mr-0 mb-1">
          <button 
            onClick={() => onView(task)} 
            className="p-1.5 text-slate-400 hover:text-green-600 hover:bg-green-50 rounded-md transition-all group" 
            title="Lihat Detail"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          {canModify && ( 
            <button 
              onClick={() => onEdit(task)} 
              className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-all group" 
              title="Edit Tugas"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button> 
          )}
      </div>
      
      <p className="text-sm font-semibold text-slate-800 mb-3 break-words leading-snug">{task.title}</p>
      
      <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-3 min-h-[18px]">
        {totalChildren > 0 ? (
          <div className={`flex items-center gap-1.5 ${completedChildren === totalChildren ? 'text-green-600' : 'text-slate-500'}`} title={`${completedChildren} dari ${totalChildren} subtask selesai`}>
            <CheckSquare className="h-3.5 w-3.5" />
            <span>{completedChildren}/{totalChildren}</span>
          </div>
        ) : <div />} 
        {task.story_points != null && (
           <span className="text-xs font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200" title={`${task.story_points} Story Points`}>
             {task.story_points} SP
           </span>
        )}
      </div>
      
      <div className="flex justify-between items-center pt-3 border-t border-slate-100">
        <CollaboratorAvatars collaborators={task.collaborators} />
        {/* --- BUG 1 FIX: Logika Tampilan Handle --- */}
        <div 
          className={`p-1.5 text-slate-300 rounded-md ${
            canModify 
              ? 'hover:bg-slate-100 hover:text-slate-500 cursor-grab active:cursor-grabbing' 
              : 'cursor-not-allowed text-slate-200'
          } transition-colors`}
          {...props} 
        >
          <GripVertical className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
});

// 3.b Wrapper 'SortableTaskCard'
const SortableTaskCard = (props) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ 
    id: props.task.id,
    disabled: !props.canModify, // <-- BUG 1 FIX: Nonaktifkan drag jika tidak bisa memodifikasi
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <TaskCard
      ref={setNodeRef}
      style={style}
      isDragging={isDragging}
      {...props}
      {...attributes}
      {...listeners}
    />
  );
}


// 2. Komponen Kolom Board (BoardColumn)
const BoardColumn = ({ column, tasks, onView, onEdit, currentUser }) => {
  const validTasks = Array.isArray(tasks) ? tasks : [];
  const taskIds = validTasks.map(t => t.id);

  const { setNodeRef } = useDroppable({ id: column.id });

  return (
    <div 
      ref={setNodeRef} 
      className="w-72 lg:w-80 flex-shrink-0 bg-white border border-slate-200 rounded-xl p-4 flex flex-col overflow-hidden"
    >
      <div className="flex items-center justify-between px-2 pt-1 pb-4 border-b border-slate-200 mb-4 flex-shrink-0">
        <h3 className="font-bold text-xs text-slate-500 uppercase tracking-wider">{column.title}</h3>
        <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">{validTasks.length}</span>
      </div>
      
      <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-2 -mr-2 space-y-3">
          {validTasks.map((task) => {
            // --- BUG 1 FIX: Hitung izin di sini ---
            const isCreatorOrAdmin = task.user?.id === currentUser?.id || currentUser?.role === 'admin';
            const canEditAsCollaborator = task.collaborators && task.collaborators.some(c => c.id === currentUser?.id && c.permission === 'edit');
            const canModify = isCreatorOrAdmin || canEditAsCollaborator;

            return (
              <SortableTaskCard 
                key={task.id} 
                task={task} 
                onView={onView} 
                onEdit={onEdit} 
                currentUser={currentUser} 
                canModify={canModify} // <-- Teruskan izin ke SortableTaskCard
              />
            );
          })}
        </div>
      </SortableContext>
    </div>
  );
};

// 1. Komponen Kontainer Board (BoardContainer)
const BoardContainer = ({ data, onDragEnd, onView, onEdit, currentUser }) => {
  const columnOrder = ['not_started', 'in_progress', 'completed', 'cancelled'];
  const columnTitles = {
    not_started: 'Belum Dimulai',
    in_progress: 'Dikerjakan',
    completed: 'Selesai',
    cancelled: 'Dibatalkan',
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        // --- PENYESUAIAN: Membutuhkan sedikit penundaan drag agar tombol 'View'/'Edit' bisa diklik ---
        delay: 100, // 100ms delay
        tolerance: 5, // 5px toleransi gerak
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );
  
  const [activeTask, setActiveTask] = useState(null);

  const handleDragStart = (event) => {
     const { active } = event;
     let task = null;
     for (const colId of columnOrder) {
        if (!Array.isArray(data[colId])) continue;
        task = data[colId].find(t => t.id === active.id);
        if (task) break;
     }
     setActiveTask(task);
  };

  // --- PERBAIKAN: Pisahkan Logika API dari Optimistic UI ---
  const handleDragEnd = (event) => {
    setActiveTask(null); // Sembunyikan overlay
    const { active, over } = event;

    if (!over) return; // Drop di luar area
    
    const activeId = active.id;
    const overId = over.id; 

    // Cari kolom asal
    let startColumnId = null;
    let movedTask = null;
    for (const [colId, tasks] of Object.entries(data)) {
        if (Array.isArray(tasks)) {
            movedTask = tasks.find(t => t.id === activeId);
            if (movedTask) {
                startColumnId = colId;
                break;
            }
        }
    }

    if (!movedTask) return; // Task tidak ditemukan

    // Cari kolom tujuan
    let endColumnId = null;
    
    // Skenario 1: Drop di atas kolom (area kosong)
    if (data[overId]) {
      endColumnId = overId;
    } else {
      // Skenario 2: Drop di atas task lain
      for (const [colId, tasks] of Object.entries(data)) {
          if (Array.isArray(tasks) && tasks.some(t => t.id === overId)) {
              endColumnId = colId;
              break;
          }
      }
    }
    
    if (!endColumnId) return; // Kolom tujuan tidak ditemukan

    // Hanya panggil onDragEnd (handler utama) jika ada perpindahan
    if (startColumnId !== endColumnId || active.id !== over.id) {
       onDragEnd(active, over, startColumnId, endColumnId, movedTask);
    }
  };

  return (
    <DndContext 
      sensors={sensors} 
      collisionDetection={closestCenter} 
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd} // <-- Gunakan handler perantara
    >
      {/* --- PERBAIKAN LAYOUT: Tambahkan 'h-full' agar Tampilan Papan mengisi ruang --- */}
      <div className="flex gap-4 overflow-x-auto pb-4 custom-scrollbar h-full pt-2">
        {columnOrder.map(columnId => {
          const column = { id: columnId, title: columnTitles[columnId] };
          const tasks = Array.isArray(data[columnId]) ? data[columnId] : [];
          
          // --- BUG 2 FIX: Hapus kondisi 'if' yang menyembunyikan kolom 'cancelled' ---
          // if (columnId === 'cancelled' && tasks.length === 0) return null; 
          
          return <BoardColumn key={column.id} column={column} tasks={tasks} onView={onView} onEdit={onEdit} currentUser={currentUser} />;
        })}
      </div>

      <DragOverlay>
        {activeTask ? (
          <TaskCard 
            task={activeTask} 
            onView={onView} 
            onEdit={onEdit} 
            currentUser={currentUser}
            isDragging={true}
            // --- BUG 1 FIX: Pastikan overlay juga meneruskan prop `canModify` ---
            canModify={true} // Saat di-drag, kita asumsikan bisa (karena sudah dicek saat 'start')
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};

// --- Placeholder untuk TaskForm ---
// Placeholder ini PENTING agar file bisa di-compile
const TaskForm = ({ onSubmit, onCancel, task, users, currentUser, initialParentId }) => {
  const [title, setTitle] = useState(task?.title || "");
  const [description, setDescription] = useState(task?.description || "");
  
  const handleSubmit = (e) => {
    e.preventDefault();
    // Kirim data placeholder, pastikan menyertakan data penting
    onSubmit({ 
      title, 
      description,
      status: task?.status || 'not_started',
      priority: task?.priority || 'medium',
      story_points: task?.story_points || null,
      parent_task_id: initialParentId || task?.parent_task_id || null,
      collaborators: task?.collaborators || []
    });
  };

  return (
    // data-ignore-close penting agar modal tidak tertutup saat klik form
    <form onSubmit={handleSubmit} data-ignore-close> 
      <h3 className="text-xl font-semibold mb-4">
        {task ? "Edit Tugas (Placeholder)" : "Buat Tugas (Placeholder)"}
      </h3>
      <p className="text-sm text-slate-600 mb-6 bg-yellow-50 border border-yellow-200 p-3 rounded-lg">
        Ini adalah placeholder untuk <code>TaskForm.jsx</code> yang tidak ditemukan.
        Hanya fungsionalitas dasar (Judul & Deskripsi) yang tersedia untuk pengujian.
      </p>
      
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Judul Tugas</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Deskripsi</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows="4"
            className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
      </div>

      <div className="mt-8 flex justify-end gap-3 pt-4 border-t border-slate-200">
        <button type="button" onClick={onCancel} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 transition-colors">
          Batal
        </button>
        <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-sm">
          Simpan
        </button>
      </div>
    </form>
  );
};


export default function TasksPage({ currentUser }) {
  const [tasks, setTasks] = useState([]) // Data flat dari Tampilan Daftar
  const [displayTasks, setDisplayTasks] = useState([]) // Data nested untuk Tampilan Daftar
  const [paginationMeta, setPaginationMeta] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState("")

  const [statusFilter, setStatusFilter] = useState("all")
  const [sortBy, setSortBy] = useState("newest")
  const [currentPage, setCurrentPage] = useState(1)
  const [searchTerm, setSearchTerm] = useState("")
  const debouncedSearchTerm = useDebounce(searchTerm, 500)
  const [selectedUserId, setSelectedUserId] = useState("all")

  const [isEditModalOpen, setIsEditModal] = useState(false)
  const [editingTask, setEditingTask] = useState(null)
  const [initialParentId, setInitialParentId] = useState(null);

  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false)
  const [viewingTask, setViewingTask] = useState(null)

  const [users, setUsers] = useState([])
  const [forceRefetch, setForceRefetch] = useState(0)

  const [viewMode, setViewMode] = useState('list'); // 'list' atau 'board'
  const [boardData, setBoardData] = useState({ not_started: [], in_progress: [], completed: [], cancelled: [] }); // Data untuk Tampilan Papan
  const [isLoadingBoard, setIsLoadingBoard] = useState(false);


  // --- FUNGSI BUILD TASK TREE ---
  const buildTaskTree = (tasks) => {
      const taskMap = {};
      const rootTasks = [];
      
      tasks.forEach(task => {
        taskMap[task.id] = { 
            ...task, 
            children: task.children || [], 
        };
      });
      
      tasks.forEach(task => {
        const currentTask = taskMap[task.id];

        if (task.parent_task_id && taskMap[task.parent_task_id]) {
            const parent = taskMap[task.parent_task_id];
            
            if (parent.children && !parent.children.find(c => c.id === currentTask.id)) {
                parent.children.push(currentTask);
            }
            
        } else if (!task.parent_task_id) {
            rootTasks.push(currentTask);
        }
      });

      const uniqueRootTasks = [...new Map(rootTasks.map(item => [item.id, item])).values()];

      uniqueRootTasks.forEach(parent => {
          if (parent.children && parent.children.length > 0) { 
              parent.children.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
              parent.children.forEach(child => {
                  sortChildrenRecursive(child); 
              });
          }
          parent.hasSubtasks = parent.children && parent.children.length > 0; 
      });
      
      uniqueRootTasks.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      
      return uniqueRootTasks;
    };

    const sortChildrenRecursive = (task) => {
        if (task && task.children && task.children.length > 0) { 
            task.children.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
            task.children.forEach(child => sortChildrenRecursive(child)); 
        }
    };


  // Fetch Users
  useEffect(() => {
    const fetchAllUsers = async () => {
      try {
        const usersResponse = await getUsers({ per_page: 999 });
        setUsers(usersResponse.data.data)
      } catch (err) { console.error("Gagal memuat pengguna", err) }
    }
    if (currentUser) fetchAllUsers();
  }, [currentUser])

  // useEffect untuk Tampilan Daftar (List View)
  useEffect(() => {
    if (viewMode === 'list' && currentUser) {
      const fetchTasks = async () => {
        setIsLoading(true)
        setError("")
        try {
          const params = {
            status: statusFilter, sort_by: sortBy, page: currentPage, search: debouncedSearchTerm,
            user_id: selectedUserId, per_page: 15, // per_page 15
          }
          const response = await getTasks(params)
          setTasks(response.data.data) // Simpan data flat
          setDisplayTasks(buildTaskTree(response.data.data)) // Bangun tree
          setPaginationMeta(response.data.meta)
        } catch (err) {
          setError("Gagal memuat tugas.")
          console.error(err)
        } finally {
          setIsLoading(false)
        }
      }
      fetchTasks()
    }
  }, [viewMode, statusFilter, sortBy, currentPage, debouncedSearchTerm, currentUser, forceRefetch, selectedUserId])

  // useEffect untuk Tampilan Papan (Board View)
  useEffect(() => {
    if (viewMode === 'board' && currentUser) {
      const fetchBoard = async () => {
        setIsLoadingBoard(true);
        setError("");
        try {
          const params = {
            search: debouncedSearchTerm,
            user_id: selectedUserId,
          };
          const response = await getBoardTasks(params);
          const data = response.data;
          setBoardData({
              not_started: Array.isArray(data.not_started) ? data.not_started : [],
              in_progress: Array.isArray(data.in_progress) ? data.in_progress : [],
              completed: Array.isArray(data.completed) ? data.completed : [],
              cancelled: Array.isArray(data.cancelled) ? data.cancelled : [],
          });
        } catch (err) {
          setError("Gagal memuat papan tugas.");
          console.error(err);
        } finally {
          setIsLoadingBoard(false);
        }
      }
      fetchBoard();
    }
  }, [viewMode, debouncedSearchTerm, currentUser, forceRefetch, selectedUserId]);


  // Handle direct access via URL /tasks/{id}
  useEffect(() => {
    const path = window.location.pathname;
    const match = path.match(/\/tasks\/(\d+)/);
    const taskIdFromUrl = match ? parseInt(match[1], 10) : null;
    if (taskIdFromUrl) {
      const fetchAndOpenTask = async () => {
        try {
          const response = await getTask(taskIdFromUrl);
          handleOpenDetailModal(response.data.data);
          window.history.replaceState(null, '', '/tasks');
        } catch (error) {
          console.error("Gagal load task dari URL", error);
          alert("Tugas tidak ditemukan atau Anda tidak punya akses.");
          window.history.replaceState(null, '', '/tasks');
        }
      };
      fetchAndOpenTask();
    }
  }, []);

  // Update data task yang sedang diedit/dilihat jika data `tasks` berubah
   useEffect(() => {
        if (tasks.length === 0 && (!boardData || !boardData.not_started || !boardData.not_started.length)) return; 

        if (isEditModalOpen && editingTask) {
            const updatedTaskData = tasks.find(t => t.id === editingTask.id) || 
                                    Object.values(boardData).flat().find(t => t.id === editingTask.id);
            if (updatedTaskData) {
                setEditingTask(prev => ({ ...prev, ...updatedTaskData })); 
            }
        }

        if (isDetailModalOpen && viewingTask) {
             getTask(viewingTask.id)
                .then(response => setViewingTask(response.data.data))
                .catch(error => {
                    console.error("Gagal refresh detail task:", error);
                });
        }

        if(viewMode === 'list') {
          setDisplayTasks(buildTaskTree(tasks));
        }

    }, [tasks, boardData, isEditModalOpen, isDetailModalOpen, viewMode]);


  // Handlers Filter, Sort, Search, Pagination
  const handleFilterChange = (value) => { setStatusFilter(value); setCurrentPage(1); }
  const handleSortChange = (value) => { setSortBy(value); setCurrentPage(1); }
  const handleSearchChange = (e) => { setSearchTerm(e.target.value); setCurrentPage(1); }
  const handleUserFilterChange = (value) => { setSelectedUserId(value); setCurrentPage(1); }
  const handlePageChange = (newPage) => { setCurrentPage(newPage); }

  // Handlers Modal
  const handleOpenCreateModal = (task = null, parentId = null) => {
      setEditingTask(task);
      setInitialParentId(parentId);
      setIsEditModal(true);
  };
  const handleOpenEditModal = (task) => { setEditingTask(task); setInitialParentId(task.parent_task_id); setIsEditModal(true); }
  const handleCloseEditModal = () => { setIsEditModal(false); setEditingTask(null); setInitialParentId(null); }
  const handleOpenDetailModal = (task) => {
    getTask(task.id)
        .then(response => {
            setViewingTask(response.data.data);
            setIsDetailModalOpen(true);
        })
        .catch(error => {
            console.error("Gagal memuat detail tugas:", error);
            alert("Gagal memuat detail tugas.");
        });
  }
  const handleCloseDetailModal = () => { setIsDetailModalOpen(false); setViewingTask(null); }

  const refreshTasks = () => { 
    setForceRefetch((c) => c + 1); 
  }

  // Handle Form Submit
  const handleFormSubmit = async (taskData) => {
    try {
      if (editingTask) {
        await updateTask(editingTask.id, taskData)
      } else {
        await createTask(taskData)
      }
      handleCloseEditModal()
      refreshTasks()
    } catch (err) {
       console.error("Gagal menyimpan tugas", err.response?.data || err.message);
       if (err.response?.data?.errors) { throw err; } 
       else { alert("Terjadi kesalahan saat menyimpan tugas."); }
    }
  }

  // Handle Delete Task
  const handleDeleteTask = async (taskId) => {
    if (window.confirm("Yakin hapus tugas ini? (Subtask juga akan terhapus)")) {
      try {
        await deleteTask(taskId)
         if (tasks.length === 1 && currentPage > 1) {
            setCurrentPage(prev => prev - 1); 
         } else {
             refreshTasks(); 
         }
      } catch (err)
 {
        console.error("Gagal menghapus tugas", err)
        alert("Gagal menghapus tugas.")
      }
    }
  }
  
  // --- HANDLER BARU UNTUK DRAG-N-DROP (DND-KIT) ---
  const handleOnDragEnd = (active, over, startColumnId, endColumnId, movedTask) => {
    
    // Simpan state lama untuk rollback jika API gagal
    const oldBoardData = { ...boardData };
    const activeId = active.id;
    const overId = over.id;

    // --- Optimistic UI Update ---
    setBoardData(prevData => {
        const newBoardData = { ...prevData };
        // Ambil array terbaru dari kolom awal dan akhir
        const startTasks = Array.isArray(newBoardData[startColumnId]) ? [...newBoardData[startColumnId]] : [];
        // Jika kolomnya sama, 'endTasks' adalah 'startTasks'
        const endTasks = (startColumnId === endColumnId) 
                         ? startTasks 
                         : (Array.isArray(newBoardData[endColumnId]) ? [...newBoardData[endColumnId]] : []);

        // Cari index task yang aktif
        const activeIndex = startTasks.findIndex(t => t.id === activeId);
        if (activeIndex === -1) return prevData; // Seharusnya tidak terjadi

        // 1. Hapus task dari kolom awal (jika beda kolom)
        // Jika kolomnya sama, kita tidak hapus, kita hanya pindahkan di 'endTasks'
        if (startColumnId !== endColumnId) {
            newBoardData[startColumnId] = startTasks.filter(t => t.id !== activeId);
        }

        // Cari index tujuan
        let overIndex;
        if (prevData[overId]) {
           // Jika 'over' adalah kolom (area kosong), drop di akhir
           overIndex = endTasks.length;
        } else {
           // Jika 'over' adalah task lain
           overIndex = endTasks.findIndex(t => t.id === overId);
           if (overIndex === -1) overIndex = endTasks.length; // Fallback
        }

        // 2. Masukkan task ke kolom tujuan
        // Jika kolomnya sama, 'arrayMove' adalah cara yang lebih aman
        if (startColumnId === endColumnId) {
            newBoardData[endColumnId] = arrayMove(endTasks, activeIndex, overIndex);
        } else {
            // Jika beda kolom, masukkan di 'overIndex'
            const newEndTasks = [...endTasks];
            newEndTasks.splice(overIndex, 0, movedTask);
            newBoardData[endColumnId] = newEndTasks;
        }
        
        return newBoardData;
    });

    // --- Panggil API (Hanya jika status berubah) ---
    if (startColumnId !== endColumnId) {
      const newStatus = endColumnId;
      updateTask(movedTask.id, { status: newStatus })
        .then(response => {
          // Sukses!
          refreshTasks(); // Refresh data untuk sinkronisasi
        })
        .catch(err => {
          // Gagal! Kembalikan state UI ke semula
          console.error("Gagal update status task:", err);
          alert("Gagal memindahkan tugas. Mengembalikan ke posisi semula.");
          setBoardData(oldBoardData); // Rollback
        });
    }
  };


  // Opsi Filter & Sort
  const statusOptions = [ { value: "all", label: "Semua Status" }, { value: "not_started", label: "Belum Dimulai" }, { value: "in_progress", label: "Dikerjakan" }, { value: "completed", label: "Selesai" }, { value: "cancelled", label: "Dibatalkan" } ]
  const sortOptions = [ { value: "newest", label: "Terbaru" }, { value: "oldest", label: "Terlama" }, { value: "due_date_asc", label: "Jatuh Tempo (Asc)" }, { value: "due_date_desc", label: "Jatuh Tempo (Desc)" } ]
  const userFilterOptions = [ { value: "all", label: "Semua Pengguna" }, ...users.map((user) => ({ value: user.id, label: user.name })) ]


  return (
    // --- PERBAIKAN BUG ZOOM/LAYOUT: Ubah h-[calc(...)] menjadi h-full ---
    // Ini membuat container page mengisi parent-nya (yaitu <main>)
    <div className="flex flex-col h-full"> 
      
      {/* Header */}
      <div className="mb-8 flex-shrink-0">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3">
            <h1 className="text-3xl lg:text-4xl font-bold text-slate-900 tracking-tight leading-tight">Manajemen Tugas</h1>
            <p className="text-slate-600 text-base font-medium max-w-2xl leading-relaxed">Kelola semua tugas Anda</p>
          </div>
          <button onClick={() => handleOpenCreateModal()} className="inline-flex items-center px-6 py-3 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 transition-all duration-300 shadow-md hover:shadow-lg hover:scale-105 group">
            <Plus className="h-4 w-4 mr-2 group-hover:rotate-90 transition-transform" />Buat Tugas Baru
          </button>
        </div>
      </div>

      {/* Filter dan Pencarian */}
      <div className="mb-8 space-y-4 flex-shrink-0">
        <div className="flex flex-col xl:flex-row xl:items-end gap-4">
          <div className="relative flex-1 max-w-full xl:max-w-lg">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input type="text" placeholder="Cari tugas..." value={searchTerm} onChange={handleSearchChange} className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all bg-white hover:border-slate-400 font-medium placeholder:text-slate-400"/>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 xl:flex-none">
            {(currentUser?.role === "admin" || currentUser?.role === "semi_admin") && ( <CustomSelect options={userFilterOptions} value={selectedUserId} onChange={handleUserFilterChange} placeholder="Filter Pengguna" icon={Users} className="w-full sm:w-48"/> )}
            {viewMode === 'list' && (
              <>
                <CustomSelect options={statusOptions} value={statusFilter} onChange={handleFilterChange} placeholder="Pilih Status" icon={Filter} className="w-full sm:w-40"/>
                <CustomSelect options={sortOptions} value={sortBy} onChange={handleSortChange} placeholder="Urutkan" icon={ArrowDownUp} className="w-full sm:w-44"/>
              </>
            )}
            <div className="flex items-center bg-slate-200 rounded-lg p-1">
              <button
                onClick={() => setViewMode('list')}
                className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-semibold transition-all ${viewMode === 'list' ? 'bg-white text-blue-600 shadow' : 'text-slate-500 hover:text-slate-800'}`}
                title="Tampilan Daftar"
              >
                <List className="h-4 w-4" />
                Daftar
              </button>
              <button
                onClick={() => setViewMode('board')}
                className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-semibold transition-all ${viewMode === 'board' ? 'bg-white text-blue-600 shadow' : 'text-slate-500 hover:text-slate-800'}`}
                title="Tampilan Papan"
              >
                <LayoutGrid className="h-4 w-4" />
                Papan
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Konten Utama (Render Kondisional) */}
      {/* Wrapper ini akan membesar (flex-1) mengisi sisa ruang di page container */}
      <div className="flex-1 min-h-0">
        {viewMode === 'list' && (
          // Tampilan Daftar butuh scroll vertikal halaman
          <div className="overflow-y-auto custom-scrollbar">
            {isLoading ? (
              <div className="flex items-center justify-center py-24"><div className="flex flex-col items-center space-y-4 text-slate-600"><div className="w-12 h-12 border-4 border-slate-200 border-t-blue-600 rounded-full animate-spin"></div><p className="text-lg font-semibold text-slate-900">Memuat tugas...</p></div></div>
            ) : error ? (
              <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-center"><p className="text-red-700">{error}</p></div>
            ) : displayTasks.length > 0 ? (
              <>
                <TaskDisplay
                  tasks={displayTasks}
                  onEdit={handleOpenEditModal}
                  onDelete={handleDeleteTask}
                  onView={handleOpenDetailModal}
                  currentUser={currentUser}
                />
                <Pagination meta={paginationMeta} onPageChange={handlePageChange} />
              </>
            ) : (
              <div className="text-center py-24"><div className="max-w-md mx-auto"><div className="w-20 h-20 mx-auto mb-6 rounded-full bg-blue-100 flex items-center justify-center"><Target className="w-10 h-10 text-blue-600" /></div><h3 className="text-xl font-semibold text-slate-900 mb-3">Tidak ada tugas ditemukan</h3><p className="text-slate-600 mb-6">Coba ubah filter atau buat tugas baru.</p></div></div>
            )}
          </div>
        )}

        {viewMode === 'board' && (
          // Tampilan Papan menggunakan tinggi penuh dari wrapper (flex-1)
          <>
            {isLoadingBoard ? (
              <div className="flex items-center justify-center h-full"><div className="flex flex-col items-center space-y-4 text-slate-600"><div className="w-12 h-12 border-4 border-slate-200 border-t-blue-600 rounded-full animate-spin"></div><p className="text-lg font-semibold text-slate-900">Memuat papan tugas...</p></div></div>
            ) : error ? (
              <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-center h-full"><p className="text-red-700">{error}</p></div>
            ) : boardData ? (
              <BoardContainer
                data={boardData}
                onDragEnd={handleOnDragEnd}
                onView={handleOpenDetailModal}
                onEdit={handleOpenEditModal}
                currentUser={currentUser}
              />
            ) : (
              <div className="text-center py-24 h-full"><h3 className="text-xl font-semibold text-slate-900 mb-3">Tidak ada data papan</h3></div>
            )}
          </>
        )}
      </div>


      {/* Modals */}
      {isEditModalOpen && (
        <Modal isOpen={isEditModalOpen} onClose={handleCloseEditModal} title={editingTask ? "Edit Tugas" : "Buat Tugas Baru"}>
          <div className="max-h-[80vh] overflow-y-auto p-1 pr-4 -mr-4 custom-scrollbar">
            <TaskForm
              isFormOpen={isEditModalOpen} 
              onSubmit={handleFormSubmit}
              onCancel={handleCloseEditModal}
              task={editingTask}
              users={users}
              currentUser={currentUser}
              onAttachmentUpdate={refreshTasks}
              initialParentId={initialParentId}
            />
          </div>
        </Modal>
      )}

      {viewingTask && (
        <TaskDetailModal
          isOpen={isDetailModalOpen}
          onClose={handleCloseDetailModal}
          task={viewingTask}
          currentUser={currentUser}
          onView={handleOpenDetailModal} 
          handleOpenCreateModal={handleOpenCreateModal} 
        />
      )}
      
      {/* Gaya untuk scrollbar DAN DRAGGING */}
       <style jsx global>{`
            .custom-scrollbar::-webkit-scrollbar { width: 6px; height: 6px; }
            .custom-scrollbar::-webkit-scrollbar-track { background: #f1f5f9; border-radius: 3px; }
            .custom-scrollbar::-webkit-scrollbar-thumb { background: #94a3b8; border-radius: 3px; }
            .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #64748b; }
            .custom-scrollbar { scrollbar-width: thin; scrollbar-color: #94a3b8 #f1f5f9; }
            
            .task-table-container {
                cursor: grab;
            }
            .task-table-container:active {
                cursor: grabbing;
            }
        `}</style>
    </div>
  )
}