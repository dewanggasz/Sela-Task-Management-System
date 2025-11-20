"use client"

import { useState, useEffect, useRef } from "react"
import CollaboratorInput from "./CollaboratorInput"
import { getTasks, uploadAttachment, addLinkAttachment, deleteAttachment } from "../services/api" // Import getTasks
import {
  Paperclip, Link, Trash2, Loader2, ImageIcon, FileIcon, Filter, CheckCircle2, Circle, XCircle, PlayCircle,
  Zap, // Ikon Prioritas
  Share2, // Ikon Parent Task
  Target, // Ikon Story Points
  Calendar, // Ikon Tanggal
  Clock, // Ikon Waktu
  ChevronDown,
  AlertCircle // Ikon Error
} from "lucide-react"

// Komponen Select Kustom (Revisi untuk opsi Parent Task)
const CustomSelect = ({ options, value, onChange, placeholder, icon: Icon, className = "", disabled = false, loading = false }) => {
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

  const handleOptionClick = (optionValue) => {
    onChange(optionValue)
    setIsOpen(false)
  }

  return (
    <div className={`relative ${className}`} ref={selectRef}>
      <button
        type="button"
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled || loading}
        className={`w-full flex items-center justify-between px-4 py-2.5 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200 bg-white group min-h-[40px] ${disabled ? 'bg-slate-50 cursor-not-allowed' : 'hover:bg-slate-50 hover:border-slate-300'}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="flex items-center gap-2">
          {Icon && <Icon className="h-4 w-4 text-slate-500 group-hover:text-slate-700 transition-colors" />}
          <span className={`font-medium text-sm truncate ${selectedOption ? 'text-slate-700' : 'text-slate-400'}`}>
             {loading ? 'Memuat...' : (selectedOption ? selectedOption.label : placeholder)}
          </span>
        </span>
         {loading ? <Loader2 className="h-4 w-4 text-slate-400 animate-spin flex-shrink-0" /> : <ChevronDown className={`h-4 w-4 text-slate-400 transition-all duration-200 group-hover:text-slate-600 flex-shrink-0 ${isOpen ? "rotate-180" : ""}`} />}
      </button>

      {isOpen && !disabled && !loading && (
        <ul
          className="absolute z-30 w-full bg-white border border-slate-200 rounded-xl shadow-lg mt-1 max-h-60 overflow-auto"
          role="listbox"
        >
           {/* Opsi default untuk menghapus pilihan parent */}
           <li
             onClick={() => handleOptionClick(null)} // Set value ke null
             className={`px-4 py-2.5 text-sm cursor-pointer transition-all duration-150 first:rounded-t-xl last:rounded-b-xl ${
                value === null
                  ? "bg-blue-50 font-semibold text-blue-900 border-l-3 border-blue-500"
                  : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
              }`}
            role="option"
            aria-selected={value === null}
           >
              (Tidak ada induk)
            </li>
          {options.map((option) => (
            <li
              key={option.value}
              onClick={() => handleOptionClick(option.value)}
              className={`px-4 py-2.5 text-sm cursor-pointer transition-all duration-150 ${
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


// Komponen untuk item lampiran
const AttachmentItem = ({ attachment, onDelete, isDeleting }) => {
  const getIcon = () => {
    if (attachment.type === "image") return <ImageIcon className="w-4 h-4 text-purple-600" />
    if (attachment.type === "link") return <Link className="w-4 h-4 text-blue-600" />
    return <FileIcon className="w-4 h-4 text-slate-600" />
  }
  return (
    <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-100 rounded-lg shadow-sm">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex-shrink-0">{getIcon()}</div>
        <a href={attachment.file_url} target="_blank" rel="noopener noreferrer" className="text-sm text-slate-800 hover:underline truncate font-medium" title={attachment.original_name}>
          {attachment.original_name}
        </a>
      </div>
      <button type="button" onClick={() => onDelete(attachment.id)} disabled={isDeleting} className="text-red-500 hover:text-red-700 p-1 rounded-md flex-shrink-0 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed" title="Hapus Lampiran">
        {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
      </button>
    </div>
  )
}

// Helper function to format ISO string to local date/time parts (dengan safeguard)
const formatDateTimeLocal = (isoString) => {
    if (!isoString) return { date: '', time: '' };
    try {
        const date = new Date(isoString);
        if (isNaN(date.getTime())) {
            console.warn("Invalid date string received:", isoString);
            return { date: '', time: '' }; // Safeguard
        }
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        return { date: `${year}-${month}-${day}`, time: `${hours}:${minutes}` };
    } catch (error) {
        console.error("Error formatting date-time local:", isoString, error);
        return { date: '', time: '' }; // Return empty strings on error
    }
};


export default function TaskForm({
    onSubmit,
    onCancel,
    task,
    users = [],
    currentUser,
    onAttachmentUpdate,
    initialParentId = null,
    isFormOpen // Terima prop isFormOpen
}) {
  // State inti tugas
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [status, setStatus] = useState("not_started")
  const [dueDateValue, setDueDateValue] = useState("");
  const [dueTimeValue, setDueTimeValue] = useState("");
  const [priority, setPriority] = useState("medium")
  const [collaborators, setCollaborators] = useState([])
  const [updateMessage, setUpdateMessage] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState('');

  // State untuk Subtask & Estimasi
  const [parentTaskId, setParentTaskId] = useState(null);
  const [potentialParents, setPotentialParents] = useState([]);
  const [loadingParents, setLoadingParents] = useState(false);
  const [storyPoints, setStoryPoints] = useState('');

  // State lampiran
  const [linkUrl, setLinkUrl] = useState("")
  const [isUploading, setIsUploading] = useState(false)
  const [isAddingLink, setIsAddingLink] = useState(false)
  const [deletingAttachmentId, setDeletingAttachmentId] = useState(null)
  const [attachmentError, setAttachmentError] = useState("")
  const fileInputRef = useRef(null)

  // Mengisi form saat komponen dimuat atau data tugas berubah
  useEffect(() => {
    setFormError('');
    if (task) { // Mode Edit
      setTitle(task.title || "")
      setDescription(task.description || "")
      setStatus(task.status || "not_started")
      const { date, time } = formatDateTimeLocal(task.due_date);
      setDueDateValue(date || ""); // Pastikan string kosong jika invalid
      setDueTimeValue(time || ""); // Pastikan string kosong jika invalid
      setPriority(task.priority || "medium")
      setParentTaskId(task.parent_task_id || null);
      setStoryPoints(task.story_points !== null ? String(task.story_points) : '');
      const existingCollaborators = task.collaborators
        ?.filter((c) => c.id !== task.user?.id)
        .map((c) => ({ user_id: c.id, name: c.name, permission: c.permission })) || [];
      setCollaborators(existingCollaborators)
    } else { // Mode Create
      setTitle("")
      setDescription("")
      setStatus("not_started")
      setDueDateValue("");
      setDueTimeValue("");
      setPriority("medium")
      setParentTaskId(initialParentId);
      setStoryPoints('');
      setCollaborators([])
    }
    setUpdateMessage("")
  }, [task, initialParentId])

  // Fetch Parent Candidates (Gunakan isFormOpen)
  useEffect(() => {
    const fetchParents = async () => {
        setLoadingParents(true);
        setPotentialParents([]);
        // Jangan reset formError di sini, biarkan error submit tetap terlihat
        try {
            const response = await getTasks({ is_parent_candidate: true, per_page: 999 });
            const parents = response.data.data
                .filter(p => p.id !== task?.id)
                .map(p => ({ value: p.id, label: p.title }));
            setPotentialParents(parents);
        } catch (error) {
            console.error("Gagal fetch parent tasks:", error);
            // Set error spesifik untuk fetch parent, bisa ditimpa error submit
            if (!formError) setFormError("Gagal memuat daftar induk tugas.");
        } finally {
            setLoadingParents(false);
        }
    };
    const shouldShowParentInput = (!task && !initialParentId) || (task && !task.parent_task_id);
    // Jalankan HANYA jika form terbuka DAN field parent perlu ditampilkan
    if (isFormOpen && shouldShowParentInput) {
        fetchParents();
    } else if (!shouldShowParentInput) {
        setPotentialParents([]); // Kosongkan jika field tidak ditampilkan
    }
  }, [isFormOpen, task, initialParentId]); // Tambahkan formError sebagai dependency? Tidak perlu, agar error submit tidak hilang

  // Handler submit
  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsSubmitting(true)
    setFormError('');

    if (!title.trim()) {
        setFormError("Judul tidak boleh kosong.");
        setIsSubmitting(false);
        return;
    }
    if (dueDateValue && !dueTimeValue) {
        setFormError("Waktu jatuh tempo harus diisi jika tanggal diisi.");
        setIsSubmitting(false);
        return;
    }

    let dueDateISO = null;
    if (dueDateValue && dueTimeValue) {
        try {
            const localDateTime = new Date(`${dueDateValue}T${dueTimeValue}:00`);
            if (isNaN(localDateTime.getTime())) throw new Error("Invalid combined date/time");
            dueDateISO = localDateTime.toISOString();
        } catch (error) {
            console.error("Error creating ISO date:", error);
            setFormError("Format tanggal atau waktu tidak valid.");
            setIsSubmitting(false);
            return;
        }
    } else if (dueDateValue) {
         try {
             const dateOnly = new Date(`${dueDateValue}T00:00:00Z`); // Explicitly UTC
             if (isNaN(dateOnly.getTime())) throw new Error("Invalid date");
             dueDateISO = dateOnly.toISOString();
         } catch (error) {
             console.error("Error creating ISO date from date only:", error);
             setFormError("Format tanggal tidak valid.");
             setIsSubmitting(false);
             return;
         }
    }

    const taskData = {
      title,
      description,
      status,
      due_date: dueDateISO,
      priority,
      parent_task_id: parentTaskId, // Mengirim state parentTaskId saat ini
      story_points: storyPoints !== '' && !isNaN(parseFloat(storyPoints)) ? parseFloat(storyPoints) : null, // Pastikan number atau null
      collaborators: collaborators.map((c) => ({ user_id: c.user_id, permission: c.permission })),
      update_message: updateMessage,
    }

    // --- DEBUGGING LOG ---
    console.log("Submitting Task Data:", JSON.stringify(taskData, null, 2));
    console.log("Current parentTaskId state before submit:", parentTaskId);
    console.log("Initial Parent ID prop:", initialParentId);
    // --- END DEBUGGING LOG ---

    try {
      await onSubmit(taskData)
      // Jika berhasil, onSubmit akan menutup modal & refresh di TasksPage
    } catch (err) {
      console.error("Submit error detail:", err.response?.data || err.message);
       const backendErrors = err.response?.data?.errors;
       if (backendErrors) {
           const errorMessages = Object.values(backendErrors).flat().join(' ');
           setFormError(errorMessages || "Terjadi kesalahan validasi.");
       } else {
            // Tampilkan pesan error umum jika bukan error validasi
            setFormError(err.response?.data?.message || err.message || "Gagal menyimpan tugas. Silakan coba lagi.");
       }
    } finally {
      setIsSubmitting(false)
    }
  }


  // --- Logika Instan untuk Lampiran ---
  const handleFileChange = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    setAttachmentError("")
    setIsUploading(true)
    try {
      await uploadAttachment(task.id, file)
      onAttachmentUpdate()
    } catch (err) {
      setAttachmentError("Gagal unggah. Max 5MB. Tipe: jpg, png, pdf, doc(x), xls(x), zip.")
      console.error("File upload error:", err)
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const handleAddLink = async () => {
    if (!linkUrl.trim()) { setAttachmentError("URL tidak boleh kosong."); return; }
    setAttachmentError("")
    setIsAddingLink(true)
    try {
      await addLinkAttachment(task.id, linkUrl)
      setLinkUrl("")
      onAttachmentUpdate()
    } catch (err) {
      setAttachmentError("Gagal tambah link. Pastikan URL valid.")
      console.error("Link add error:", err)
    } finally {
      setIsAddingLink(false)
    }
  }

  const handleDeleteAttachment = async (attachmentId) => {
    if (window.confirm("Yakin hapus lampiran ini?")) {
      setAttachmentError("")
      setDeletingAttachmentId(attachmentId)
      try {
        await deleteAttachment(attachmentId)
        onAttachmentUpdate()
      } catch (err) {
        setAttachmentError("Gagal menghapus lampiran.")
        console.error("Delete attachment error:", err)
      } finally {
        setDeletingAttachmentId(null)
      }
    }
  }
  // --- Akhir Logika Lampiran ---

  // Opsi Status & Prioritas
  const statusOptions = [ { value: "not_started", label: "Belum Dimulai", icon: Circle }, { value: "in_progress", label: "Dikerjakan", icon: PlayCircle }, { value: "completed", label: "Selesai", icon: CheckCircle2 }, { value: "cancelled", label: "Dibatalkan", icon: XCircle } ]
  const priorityOptions = [ { value: "high", label: "Tinggi", icon: Zap }, { value: "medium", label: "Sedang", icon: Zap }, { value: "low", label: "Rendah", icon: Zap } ]


  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Tampilkan Error Form */}
        {formError && (
            <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <span>{formError}</span>
             </div>
        )}

      {/* Bagian Form Utama */}
      <div>
        <label htmlFor="title" className="block text-sm font-medium text-slate-800 mb-2">Judul Tugas</label>
        <input id="title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm placeholder:text-slate-400" placeholder="Masukkan judul tugas..." required />
      </div>

      {/* Input Parent Task */}
       {((!task && !initialParentId) || (task && !task.parent_task_id)) && (
        <div>
            <label htmlFor="parentTask" className="block text-sm font-medium text-slate-800 mb-2">Induk Tugas (Opsional)</label>
            <CustomSelect
                options={potentialParents}
                value={parentTaskId}
                onChange={setParentTaskId} // Langsung update state saat dipilih
                placeholder="Pilih induk tugas..."
                icon={Share2}
                loading={loadingParents}
                disabled={loadingParents} // Hanya disable saat loading
            />
        </div>
       )}
       {/* Tampilkan parent task jika sedang create subtask dari tombol */}
       {initialParentId && !task && (
           <div>
              <label className="block text-sm font-medium text-slate-800 mb-1">Induk Tugas</label>
              <div className="flex items-center gap-2 p-3 bg-slate-100 border border-slate-200 rounded-lg">
                  <Share2 className="w-4 h-4 text-slate-500" />
                  {/* Di sini bisa tampilkan judul parent jika dipassing sebagai prop, atau teks generik */}
                  <span className="text-sm font-medium text-slate-700">(Subtask baru)</span>
              </div>
           </div>
       )}


      <div>
        <label htmlFor="collaborators" className="block text-sm font-medium text-slate-800 mb-2">Kolaborator</label>
        <CollaboratorInput allUsers={users} collaborators={collaborators} setCollaborators={setCollaborators} currentUser={currentUser} />
      </div>

      <div>
        <label htmlFor="description" className="block text-sm font-medium text-slate-800 mb-2">Deskripsi</label>
        <textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm placeholder:text-slate-400" placeholder="Tambahkan deskripsi..." rows="4"></textarea>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="storyPoints" className="block text-sm font-medium text-slate-800 mb-2">Story Points (Opsional)</label>
             <div className="relative">
                 <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                    <Target className="h-4 w-4 text-slate-400" />
                 </div>
                <input id="storyPoints" type="number" step="0.5" min="0" value={storyPoints} onChange={(e) => setStoryPoints(e.target.value)} className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm" placeholder="Contoh: 1.5"/>
            </div>
          </div>
          <div>
             <label htmlFor="priority" className="block text-sm font-medium text-slate-800 mb-2">Prioritas</label>
             <CustomSelect options={priorityOptions} value={priority} onChange={setPriority} placeholder="Pilih Prioritas" icon={Zap}/>
          </div>
      </div>


      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="status" className="block text-sm font-medium text-slate-800 mb-2">Status</label>
          <CustomSelect options={statusOptions} value={status} onChange={setStatus} placeholder="Pilih Status" icon={Filter}/>
        </div>
         <div className="grid grid-cols-2 gap-2">
              <div>
                 <label htmlFor="dueDate" className="block text-sm font-medium text-slate-800 mb-2">Tgl. Tempo</label>
                 <div className="relative">
                      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                        <Calendar className="h-4 w-4 text-slate-400" />
                     </div>
                    <input id="dueDate" type="date" value={dueDateValue} onChange={(e) => setDueDateValue(e.target.value)} className="w-full pl-10 pr-2 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"/>
                 </div>
              </div>
               <div>
                 <label htmlFor="dueTime" className="block text-sm font-medium text-slate-800 mb-2">Waktu Tempo</label>
                 <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                        <Clock className="h-4 w-4 text-slate-400" />
                    </div>
                    <input id="dueTime" type="time" value={dueTimeValue} onChange={(e) => setDueTimeValue(e.target.value)} required={!!dueDateValue} className="w-full pl-10 pr-2 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm" disabled={!dueDateValue}/>
                </div>
              </div>
          </div>
      </div>

      {task && (
        <div>
          <label htmlFor="updateMessage" className="block text-sm font-medium text-slate-800 mb-2">Catatan Pembaruan (Opsional)</label>
          <textarea id="updateMessage" value={updateMessage} onChange={(e) => setUpdateMessage(e.target.value)} placeholder="Jelaskan perubahan Anda..." className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm placeholder:text-slate-400" rows="2"></textarea>
        </div>
      )}

      {/* Bagian Lampiran (Hanya mode edit) */}
      {task && (
        <>
          <hr className="my-6 border-t border-slate-100" />
          <div className="space-y-4">
            <h3 className="font-semibold text-slate-800 text-lg">Lampiran</h3>
            {attachmentError && <p className="text-sm text-red-600 mt-2">{attachmentError}</p>}
            <div className="space-y-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
              {task.attachments?.length > 0 ? ( task.attachments.map((att) => ( <AttachmentItem key={att.id} attachment={att} onDelete={handleDeleteAttachment} isDeleting={deletingAttachmentId === att.id}/> )) ) : ( <p className="text-sm text-slate-500 py-2">Belum ada lampiran.</p> )}
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-grow flex gap-2">
                <input type="url" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="Tempel link..." className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 placeholder:text-slate-400"/>
                <button type="button" onClick={handleAddLink} disabled={isAddingLink} className="px-5 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 text-sm font-medium shadow-md">
                  {isAddingLink ? <Loader2 className="w-4 h-4 animate-spin" /> : "Tambah"}
                </button>
              </div>
              <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileChange} />
              <button type="button" onClick={() => fileInputRef.current.click()} disabled={isUploading} className="px-5 py-2.5 bg-slate-100 text-slate-800 rounded-xl hover:bg-slate-200 flex items-center justify-center disabled:opacity-50 text-sm font-medium shadow-sm">
                {isUploading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Paperclip className="w-4 h-4 mr-2" />} Unggah File
              </button>
            </div>
          </div>
        </>
      )}

      {/* Tombol Aksi */}
      <div className="flex justify-end space-x-3 pt-6 border-t border-slate-100 mt-8">
        <button type="button" onClick={onCancel} className="px-5 py-2.5 bg-slate-100 text-slate-800 rounded-xl hover:bg-slate-200 transition-colors text-sm font-medium shadow-sm">Batal</button>
        <button type="submit" disabled={isSubmitting} className="px-5 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-colors text-sm font-medium flex items-center justify-center shadow-md">
          {isSubmitting ? ( <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Menyimpan...</> ) : ( task ? "Simpan Perubahan" : "Buat Tugas" )}
        </button>
      </div>
       {/* HAPUS BLOK STYLE INI */}
       {/*
       <style>{`
            .custom-scrollbar::-webkit-scrollbar { width: 6px; height: 6px; }
            .custom-scrollbar::-webkit-scrollbar-track { background: #f1f5f9; border-radius: 3px; }
            .custom-scrollbar::-webkit-scrollbar-thumb { background: #94a3b8; border-radius: 3px; }
            .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #64748b; }
            .custom-scrollbar { scrollbar-width: thin; scrollbar-color: #94a3b8 #f1f5f9; }
        `}</style>
        */}
    </form>
  )
}

