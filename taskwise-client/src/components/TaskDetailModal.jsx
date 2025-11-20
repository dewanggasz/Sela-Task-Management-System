"use client"

import React from "react"
import { useState, useEffect } from "react"
import Modal from "./Modal"
import ImageLightbox from "./ImageLightbox"
import CommentSection from "./CommentSection"
import { getTaskActivities, getTask } from "../services/api"
import {
  PlusCircle, RefreshCw, Pencil, FileText, MessageSquare, Pin, ImageIcon, LinkIcon, FileIcon, Paperclip, Calendar, User, Users, Clock, AlertTriangle, Target, Zap, Share2, CornerDownRight, BarChartHorizontal, Plus, Loader2
} from "lucide-react"

// --- Komponen Helper ---
const StatusBadge = ({ status }) => {
  const statusConfig = {
    not_started: { label: "Belum Dimulai", color: "bg-slate-100 text-slate-700 border-slate-200" },
    in_progress: { label: "Dikerjakan", color: "bg-blue-100 text-blue-700 border-blue-200" },
    completed: { label: "Selesai", color: "bg-green-100 text-green-700 border-green-200" },
    cancelled: { label: "Dibatalkan", color: "bg-red-100 text-red-700 border-red-200" }
  }
  const config = statusConfig[status] || statusConfig.not_started
  return ( <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${config.color}`}>{config.label}</span> )
}
const PriorityBadge = ({ priority }) => {
    const priorityConfig = {
        low: { label: "Rendah", color: "bg-gray-100 text-gray-700 border-gray-200" },
        medium: { label: "Sedang", color: "bg-yellow-100 text-yellow-700 border-yellow-200" },
        high: { label: "Tinggi", color: "bg-red-100 text-red-700 border-red-200" }
    }
    const config = priorityConfig[priority] || priorityConfig.medium;
    return ( <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium border whitespace-nowrap ${config.color}`}><Zap className="h-3 w-3" />{config.label}</span> )
}
const ProgressBar = ({ percentage }) => {
    const clampedPercentage = Math.max(0, Math.min(100, Number(percentage) || 0));
    let bgColor = 'bg-slate-500';
    if (clampedPercentage >= 100) bgColor = 'bg-green-500';
    else if (clampedPercentage >= 75) bgColor = 'bg-blue-500';
    else if (clampedPercentage >= 25) bgColor = 'bg-yellow-500';
    const displayPercentage = (percentage === null || percentage === undefined) ? '-' : `${Math.round(clampedPercentage)}%`;
    return (
        <div className="flex items-center gap-2">
           <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
            <div className={`h-full ${bgColor} rounded-full transition-all duration-500`} style={{ width: `${clampedPercentage}%` }} />
          </div>
          <span className="text-xs font-semibold text-slate-600 w-8 text-right">{displayPercentage}</span>
        </div>
      )
}
const AttachmentDisplayItem = ({ attachment, onViewImage }) => {
  const getIcon = () => { if (attachment.type === "image") return <ImageIcon className="w-4 h-4 text-purple-600 flex-shrink-0" />; if (attachment.type === "link") return <LinkIcon className="w-4 h-4 text-blue-600 flex-shrink-0" />; return <FileIcon className="w-4 h-4 text-slate-600 flex-shrink-0" />; }
  return attachment.type === "image" ? ( <button onClick={() => onViewImage(attachment.file_url)} className="flex w-full items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-100 transition-colors text-left"><div className="w-4">{getIcon()}</div><span className="text-sm text-slate-800 truncate font-medium" title={attachment.original_name}>{attachment.original_name}</span></button> ) : ( <a href={attachment.file_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-100 transition-colors"><div className="w-4">{getIcon()}</div><span className="text-sm text-slate-800 truncate font-medium" title={attachment.original_name}>{attachment.original_name}</span></a> )
}
const ActivityItem = ({ activity }) => {
  const getIcon = (description) => { if (description.includes("membuat")) return <PlusCircle className="w-4 h-4 text-green-600" />; if (description.includes("status")) return <RefreshCw className="w-4 h-4 text-blue-600" />; if (description.includes("judul") || description.includes("prioritas") || description.includes("jatuh tempo") || description.includes("story point")) return <Pencil className="w-4 h-4 text-purple-600" />; if (description.includes("deskripsi")) return <FileText className="w-4 h-4 text-yellow-600" />; if (description.includes("pembaruan")) return <MessageSquare className="w-4 h-4 text-indigo-600" />; if (description.includes("lampiran")) return <Paperclip className="w-4 h-4 text-slate-600" />; if (description.includes("komentar")) return <MessageSquare className="w-4 h-4 text-indigo-600" />; if (description.includes("subtask")) return <CornerDownRight className="w-4 h-4 text-slate-600"/>; return <Pin className="w-4 h-4 text-slate-600" />; }
  const renderDescription = (desc) => { const statusChangeRegex = /mengubah status dari '(.+?)' menjadi '(.+?)'/; const match = desc.match(statusChangeRegex); if (match) { const fromStatus = match[1].replace(/_/g, " "); const toStatus = match[2].replace(/_/g, " "); const statusStyles = { not_started: "text-slate-600 font-semibold capitalize", in_progress: "text-blue-600 font-semibold capitalize", completed: "text-green-600 font-semibold capitalize", cancelled: "text-red-600 font-semibold capitalize" }; return ( <React.Fragment>mengubah status dari <span className={statusStyles[match[1]] || ""}>'{fromStatus}'</span> menjadi <span className={statusStyles[match[2]] || ""}>'{toStatus}'</span></React.Fragment> ); } return desc; }
  return ( <li className="flex gap-4 items-start bg-white p-4 rounded-xl shadow-sm border border-slate-100 hover:shadow-md transition-all duration-200"> <div className="flex-shrink-0 h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center">{getIcon(activity.description)}</div> <div className="flex-1"> <p className="text-sm text-slate-800 leading-snug"><span className="font-semibold">{activity.user?.name || "Pengguna"}</span> {renderDescription(activity.description)}</p> <p className="text-xs text-slate-500 mt-1">{activity.created_at}</p> </div> </li> )
}
// --- Akhir Komponen Helper ---


export default function TaskDetailModal({ isOpen, onClose, task, currentUser, onView, handleOpenCreateModal }) {
  const [activities, setActivities] = useState([])
  const [isLoadingActivities, setIsLoadingActivities] = useState(false)
  const [lightboxImage, setLightboxImage] = useState(null)
  const [internalTaskData, setInternalTaskData] = useState(null);
  const [isLoadingTask, setIsLoadingTask] = useState(false);

  useEffect(() => {
    if (isOpen && task?.id) {
       setIsLoadingTask(true);
       setInternalTaskData(null);
       setActivities([]);

       // Fetch data task terbaru
       getTask(task.id)
          .then(response => {
              console.log("Task data received in Detail Modal:", response.data.data);
              setInternalTaskData(response.data.data);
          })
          .catch(error => {
              console.error("Gagal memuat detail tugas terbaru:", error);
              onClose();
          })
          .finally(() => {
              setIsLoadingTask(false);
          });

      // Fetch aktivitas
      const fetchActivities = async () => {
        setIsLoadingActivities(true)
        try {
          const response = await getTaskActivities(task.id)
          setActivities(response.data.data)
        } catch (error) { console.error("Gagal memuat aktivitas tugas", error) }
        finally { setIsLoadingActivities(false) }
      }
      fetchActivities()

    } else {
        setInternalTaskData(null);
        setActivities([]);
        setIsLoadingTask(false);
    }
  }, [isOpen, task?.id])


  const currentTask = internalTaskData;

   if (isOpen && (isLoadingTask || !currentTask)) {
       return (
         <Modal isOpen={isOpen} onClose={onClose} title="Memuat Detail Tugas...">
           <div className="flex justify-center items-center h-64">
             <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
           </div>
         </Modal>
       );
   }

  if (!isOpen || !currentTask) return null;


   // Helper Functions (Formatting, etc)
   const formatDateTime = (dateString) => {
    if (!dateString) return { date: "N/A", time: "" };
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return { date: "Invalid Date", time: "" };
        const datePart = date.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
        const timePart = date.toLocaleTimeString("id-ID", { hour: '2-digit', minute: '2-digit', hour12: false });
        return { date: datePart, time: timePart };
    } catch (e) { console.error("Error formatting date:", dateString, e); return { date: "Invalid Date", time: "" }; }
   }
   const isOverdue = (dueDateString, status) => { if (!dueDateString || status === 'completed' || status === 'cancelled') return false; try { const dueDate = new Date(dueDateString); return !isNaN(dueDate.getTime()) && dueDate < new Date(); } catch (e) { return false; } }
   const handleViewTask = (targetTask) => { if (onView && targetTask?.id) { onClose(); setTimeout(() => { onView(targetTask); }, 150); } };
   const handleAddSubtask = () => { if (handleOpenCreateModal && currentTask?.id) { onClose(); setTimeout(() => { handleOpenCreateModal(null, currentTask.id); }, 150); } };
   const { date: formattedDueDate, time: formattedDueTime } = formatDateTime(currentTask.due_date);
   const overdue = isOverdue(currentTask.due_date, currentTask.status);
   const isLeafTask = !Array.isArray(currentTask.children) || currentTask.children.length === 0;

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title="Detail & Riwayat Tugas">
        <div className="space-y-8 max-h-[80vh] overflow-y-auto pr-4 custom-scrollbar">
          {/* Task Details Section */}
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <h3 className="text-2xl font-semibold text-slate-900 leading-tight break-words max-w-[calc(100%-120px)]">{currentTask.title}</h3>
              <StatusBadge status={currentTask.status} />
            </div>
             {currentTask.parent && ( <div className="text-sm text-slate-600 bg-slate-50 p-2 rounded-md border border-slate-200"><Share2 size={14} className="inline-block mr-2 text-slate-500"/>Subtask dari: <button onClick={() => handleViewTask(currentTask.parent)} className="font-medium text-blue-600 hover:underline">{currentTask.parent.title}</button></div> )}
            <p className="text-slate-700 whitespace-pre-wrap text-sm leading-relaxed break-words">{currentTask.description || "Tidak ada deskripsi."}</p>
            <div className="pt-2">
              <label className="font-medium text-slate-500 text-xs flex items-center gap-1 mb-1">
                <BarChartHorizontal className="w-3.5 h-3.5 text-slate-400" />
                {/* Ubah labelnya jadi dinamis */}
                {isLeafTask ? 'Progress Tugas' : 'Progress Subtasks'}
              </label>
              <ProgressBar percentage={currentTask.progress_percent} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-y-4 gap-x-6 text-sm border-t border-slate-100 pt-6">
              <div> <label className="font-medium text-slate-500 flex items-center gap-1.5 mb-1">{overdue ? <AlertTriangle className="w-4 h-4 text-red-500" /> : <Clock className="w-4 h-4 text-slate-400" />} Jatuh Tempo</label> <p className={`font-medium ${overdue ? 'text-red-600' : 'text-slate-800'}`}>{formattedDueDate}{formattedDueTime && <span className="text-xs text-slate-500 ml-1">{formattedDueTime}</span>}{overdue && <span className="text-red-600 text-xs font-semibold ml-1">(Terlambat)</span>}</p> </div>
              <div> <label className="font-medium text-slate-500 flex items-center gap-1.5 mb-1"><User className="w-4 h-4 text-slate-400" /> Dibuat Oleh</label> <p className="text-slate-800 font-medium">{currentTask.user?.name || 'N/A'}</p> </div>
               <div> <label className="font-medium text-slate-500 flex items-center gap-1.5 mb-1"><Zap className="w-4 h-4 text-slate-400" /> Prioritas</label> <PriorityBadge priority={currentTask.priority} /> </div>
              {/* Estimasi (Perbaikan "undefined") */}
              <div>
                  <label className="font-medium text-slate-500 flex items-center gap-1.5 mb-1"><Target className="w-4 h-4 text-slate-400" /> Estimasi</label>
                  <p className="text-slate-800 font-medium">
                      {(currentTask.story_points !== null && currentTask.story_points !== undefined) ? `${currentTask.story_points} SP` : 'N/A'}
                  </p>
              </div>
              <div className="lg:col-span-2"> <label className="font-medium text-slate-500 flex items-center gap-1.5 mb-1"><Users className="w-4 h-4 text-slate-400" /> Kolaborator</label> <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1"> {currentTask.collaborators?.length > 0 ? ( currentTask.collaborators.map((c) => ( <div key={c.id} className="flex items-center gap-1 text-xs" title={`${c.name} (${c.permission})`}><img src={c.profile_photo_url} alt={c.name} className="w-5 h-5 rounded-full object-cover ring-1 ring-slate-200"/><span className="font-medium text-slate-800 truncate max-w-[100px]">{c.name}</span><span className="text-slate-500">({c.permission})</span></div> )) ) : ( <span className="text-slate-500 text-xs">Tidak ada kolaborator lain.</span> )} </div> </div>
            </div>
          </div>

          {/* Subtasks Section */}
          <>
            <hr className="border-t border-slate-100" />
            <div className="space-y-4">
                <div className="flex justify-between items-center">
                    <h4 className="font-semibold text-slate-800 text-lg flex items-center gap-2"><CornerDownRight className="w-5 h-5 text-slate-600"/> Subtasks</h4>
                    {!currentTask.parent_task_id && ( <button onClick={handleAddSubtask} className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-700 text-xs font-semibold rounded-lg hover:bg-blue-100 transition-colors"><Plus size={14}/> Tambah</button> )}
                </div>
                {/* Gunakan Array.isArray untuk memeriksa children */}
                {Array.isArray(currentTask.children) && currentTask.children.length > 0 ? (
                    <ul className="space-y-2">
                    {currentTask.children.map((child) => (
                        <li key={child.id}>
                            <button onClick={() => handleViewTask(child)} className="w-full flex justify-between items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-100 transition-colors text-left">
                                <span className="text-sm text-slate-800 font-medium truncate flex-1">{child.title}</span>
                                <div className="flex items-center gap-2 flex-shrink-0">
                                     {/* Perbaikan "undefined" */}
                                     {(child.story_points !== null && child.story_points !== undefined) && (<span className="text-xs font-bold text-slate-500 bg-white px-1.5 py-0.5 rounded border">{child.story_points} SP</span> )}
                                    <StatusBadge status={child.status} />
                                </div>
                            </button>
                        </li>
                    ))}
                    </ul>
                ) : (
                    <p className="text-sm text-slate-500 py-2">Belum ada subtask.</p>
                )}
            </div>
          </>

          {/* Attachments Section */}
          {currentTask.attachments && currentTask.attachments.length > 0 && ( <> <hr className="border-t border-slate-100" /> <div className="space-y-4"> <h4 className="font-semibold text-slate-800 text-lg">Lampiran</h4> <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"> {currentTask.attachments.map((att) => ( <AttachmentDisplayItem key={att.id} attachment={att} onViewImage={setLightboxImage} /> ))} </div> </div> </> )}

          {/* Comments Section */}
          <hr className="border-t border-slate-100" />
          <CommentSection taskId={currentTask.id} currentUser={currentUser} task={currentTask} />

          {/* Activity History Section */}
          <hr className="border-t border-slate-100" />
          <div className="space-y-4">
            <h4 className="font-semibold text-slate-800 text-lg">Riwayat Aktivitas</h4>
            {isLoadingActivities ? ( <div className="flex items-center justify-center py-4 text-slate-500"><Loader2 className="w-5 h-5 animate-spin mr-2" /><span>Memuat riwayat...</span></div> ) : activities.length > 0 ? ( <ul className="space-y-4"> {activities.map((activity) => ( <ActivityItem key={activity.id} activity={activity} /> ))} </ul> ) : ( <p className="text-sm text-slate-500">Tidak ada riwayat aktivitas.</p> )}
          </div>
        </div>
      </Modal>

      {/* Lightbox component */}
      <ImageLightbox imageUrl={lightboxImage} onClose={() => setLightboxImage(null)} />

       {/* Gaya untuk scrollbar */}
       <style>{` .custom-scrollbar::-webkit-scrollbar { width: 6px; height: 6px; } .custom-scrollbar::-webkit-scrollbar-track { background: #f1f5f9; border-radius: 3px; } .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 3px; } .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #94a3b8; } .custom-scrollbar { scrollbar-width: thin; scrollbar-color: #cbd5e1 #f1f5f9; } `}</style>
    </>
  )
}

