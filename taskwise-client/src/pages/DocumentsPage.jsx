import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import {
  getDocuments,
  createDocumentFolder,
  updateDocumentFolder,
  deleteDocumentFolder,
  uploadDocument,
  updateDocument,
  deleteDocument,
  downloadDocument,
  resolveMediaUrl,
} from "../services/api"
import SelaLoader from "../components/SelaLoader"
import SelaSelect from "../components/SelaSelect"
import ImageLightbox from "../components/ImageLightbox"
import {
  Folder,
  FolderPlus,
  Upload,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  Presentation,
  FileArchive,
  File,
  Search,
  ChevronRight,
  Home,
  Lock,
  Globe,
  Download,
  Eye,
  Pencil,
  Trash2,
  X,
  ExternalLink,
  Check,
  Loader2,
  Users,
  Shield,
} from "lucide-react"

const FOLDER_COLORS = ["#1F4D3A", "#3B6E8C", "#8C5A3C", "#6B4E71", "#2E6F62", "#9A6B2F"]

const FILE_TYPE_OPTIONS = [
  { value: "all", label: "Semua Tipe File" },
  { value: "pdf", label: "Dokumen PDF" },
  { value: "image", label: "Gambar" },
  { value: "doc", label: "Dokumen Word / Teks" },
  { value: "sheet", label: "Spreadsheet / Excel" },
  { value: "slide", label: "Presentasi / PPT" },
  { value: "archive", label: "Arsip ZIP" },
]

const formatFileSize = (bytes = 0) => {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

const formatDateShort = (iso) => {
  if (!iso) return "-"
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

const FileTypeIcon = ({ type, className = "w-5 h-5" }) => {
  switch (type) {
    case "image":
      return <ImageIcon className={`${className} text-[#1F4D3A]`} />
    case "pdf":
      return <FileText className={`${className} text-[#B42318]`} />
    case "sheet":
      return <FileSpreadsheet className={`${className} text-[#1E7E4C]`} />
    case "slide":
      return <Presentation className={`${className} text-[#C25E24]`} />
    case "archive":
      return <FileArchive className={`${className} text-[#6B4E71]`} />
    case "doc":
      return <FileText className={`${className} text-[#2D5A87]`} />
    default:
      return <File className={`${className} text-[#5A6863]`} />
  }
}

function PermissionSelector({ users = [], currentUser, visibilityType, setVisibilityType, membersMap, setMembersMap }) {
  const [userSearch, setUserSearch] = useState("")
  const otherUsers = useMemo(
    () =>
      users
        .filter((u) => Number(u.id) !== Number(currentUser?.id))
        .filter((u) => {
          if (!userSearch.trim()) return true
          const q = userSearch.toLowerCase()
          return (
            (u.name || "").toLowerCase().includes(q) ||
            (u.division || "").toLowerCase().includes(q)
          )
        }),
    [users, currentUser, userSearch]
  )

  const toggleUser = (uid) => {
    setMembersMap((prev) => {
      const next = { ...prev }
      if (next[uid]) {
        delete next[uid]
      } else {
        next[uid] = "view"
      }
      return next
    })
  }

  const setUserPerm = (uid, perm) => {
    setMembersMap((prev) => ({ ...prev, [uid]: perm }))
  }

  const selectedCount = Object.keys(membersMap).length

  return (
    <div className="space-y-2.5">
      <label className="block text-xs font-semibold text-[#202B28]">Hak Akses & Notifikasi</label>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setVisibilityType("all")}
          className={`p-2.5 rounded-lg border text-left transition-colors ${
            visibilityType === "all"
              ? "border-[#1F4D3A] bg-[#E6F0EA]/60"
              : "border-[#E5E1D6] bg-white hover:bg-[#FAF9F5]"
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#202B28]">
            <Globe className="w-3.5 h-3.5 text-[#1F4D3A]" /> Semua Pengguna
          </div>
          <p className="text-[11px] text-[#5A6863] mt-0.5">Seluruh tim bisa membuka dan menerima notifikasi.</p>
        </button>

        <button
          type="button"
          onClick={() => setVisibilityType("selected")}
          className={`p-2.5 rounded-lg border text-left transition-colors ${
            visibilityType === "selected"
              ? "border-[#1F4D3A] bg-[#E6F0EA]/60"
              : "border-[#E5E1D6] bg-white hover:bg-[#FAF9F5]"
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#202B28]">
            <Lock className="w-3.5 h-3.5 text-[#1F4D3A]" /> Pengguna Tertentu
          </div>
          <p className="text-[11px] text-[#5A6863] mt-0.5">Pilih siapa saja yang bisa Lihat atau Edit.</p>
        </button>
      </div>

      {visibilityType === "selected" && (
        <div className="border border-[#E5E1D6] rounded-lg bg-[#FAF9F5] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#7B8984] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Cari nama atau divisi..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-[#E5E1D6] rounded-md focus:outline-none focus:border-[#1F4D3A]"
              />
            </div>
            <span className="text-[11px] font-semibold text-[#1F4D3A] whitespace-nowrap">
              {selectedCount} dipilih
            </span>
          </div>

          <div className="max-h-44 overflow-y-auto divide-y divide-[#EFECE3] bg-white rounded-md border border-[#E5E1D6]">
            {otherUsers.length === 0 ? (
              <p className="text-xs text-[#7B8984] text-center py-4">Pengguna tidak ditemukan.</p>
            ) : (
              otherUsers.map((u) => {
                const perm = membersMap[u.id]
                const checked = Boolean(perm)
                return (
                  <div key={u.id} className="px-2.5 py-2 flex items-center justify-between gap-2 hover:bg-[#FAF9F5]">
                    <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleUser(u.id)}
                        className="rounded border-[#CFC9BA] text-[#1F4D3A] focus:ring-[#1F4D3A]"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#202B28] truncate">{u.name}</p>
                        <p className="text-[11px] text-[#7B8984] truncate">{u.division || u.role}</p>
                      </div>
                    </label>
                    {checked && (
                      <div className="flex items-center rounded-md border border-[#E5E1D6] overflow-hidden text-[11px] flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => setUserPerm(u.id, "view")}
                          className={`px-2 py-0.5 font-medium ${
                            perm === "view" ? "bg-[#1F4D3A] text-white" : "bg-white text-[#5A6863]"
                          }`}
                        >
                          Lihat
                        </button>
                        <button
                          type="button"
                          onClick={() => setUserPerm(u.id, "edit")}
                          className={`px-2 py-0.5 font-medium ${
                            perm === "edit" ? "bg-[#1F4D3A] text-white" : "bg-white text-[#5A6863]"
                          }`}
                        >
                          Edit
                        </button>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function DocumentsPage({ currentUser, users = [] }) {
  const [currentFolderId, setCurrentFolderId] = useState(null)
  const [currentFolder, setCurrentFolder] = useState(null)
  const [breadcrumbs, setBreadcrumbs] = useState([])
  const [folders, setFolders] = useState([])
  const [documents, setDocuments] = useState([])
  const [canCreateRoot, setCanCreateRoot] = useState(true)

  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [fileTypeFilter, setFileTypeFilter] = useState("all")
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState("")
  const [toastMsg, setToastMsg] = useState("")

  // Folder Modal
  const [folderModalOpen, setFolderModalOpen] = useState(false)
  const [editingFolder, setEditingFolder] = useState(null)
  const [folderName, setFolderName] = useState("")
  const [folderDesc, setFolderDesc] = useState("")
  const [folderColor, setFolderColor] = useState(FOLDER_COLORS[0])
  const [folderVis, setFolderVis] = useState("all")
  const [folderMembers, setFolderMembers] = useState({})
  const [savingFolder, setSavingFolder] = useState(false)

  // Document Upload / Edit Modal
  const [docModalOpen, setDocModalOpen] = useState(false)
  const [editingDoc, setEditingDoc] = useState(null)
  const [docTitle, setDocTitle] = useState("")
  const [docDesc, setDocDesc] = useState("")
  const [docFile, setDocFile] = useState(null)
  const [docVis, setDocVis] = useState("all")
  const [docMembers, setDocMembers] = useState({})
  const [savingDoc, setSavingDoc] = useState(false)
  const fileInputRef = useRef(null)

  // Preview state
  const [lightboxUrl, setLightboxUrl] = useState(null)
  const [previewDoc, setPreviewDoc] = useState(null)
  const [downloadingId, setDownloadingId] = useState(null)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 260)
    return () => clearTimeout(t)
  }, [search])

  const showToast = (msg) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(""), 4000)
  }

  const loadLibrary = useCallback(async () => {
    setLoading(true)
    setErrorMsg("")
    try {
      const res = await getDocuments({
        folder_id: currentFolderId || undefined,
        q: debouncedSearch || undefined,
        file_type: fileTypeFilter !== "all" ? fileTypeFilter : undefined,
      })
      setCurrentFolder(res.data.current_folder || null)
      setBreadcrumbs(res.data.breadcrumbs || [])
      setFolders(res.data.folders || [])
      setDocuments(res.data.documents || [])
      setCanCreateRoot(Boolean(res.data.can_create_root))
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Gagal memuat arsip dokumen.")
    } finally {
      setLoading(false)
    }
  }, [currentFolderId, debouncedSearch, fileTypeFilter])

  useEffect(() => {
    loadLibrary()
  }, [loadLibrary])

  const canAddInsideCurrent = currentFolder ? currentFolder.can_edit : canCreateRoot

  const openCreateFolder = () => {
    setEditingFolder(null)
    setFolderName("")
    setFolderDesc("")
    setFolderColor(FOLDER_COLORS[0])
    setFolderVis(currentFolder?.visibility_type === "selected" ? "selected" : "all")
    const inherited = {}
    if (currentFolder?.visibility_type === "selected") {
      ;(currentFolder.members || []).forEach((m) => {
        if (Number(m.id) !== Number(currentUser?.id)) inherited[m.id] = m.permission || "view"
      })
    }
    setFolderMembers(inherited)
    setFolderModalOpen(true)
  }

  const openEditFolder = (f) => {
    setEditingFolder(f)
    setFolderName(f.name || "")
    setFolderDesc(f.description || "")
    setFolderColor(f.color || FOLDER_COLORS[0])
    setFolderVis(f.visibility_type || "all")
    const map = {}
    ;(f.members || []).forEach((m) => {
      if (Number(m.id) !== Number(currentUser?.id)) {
        map[m.id] = m.permission || "view"
      }
    })
    setFolderMembers(map)
    setFolderModalOpen(true)
  }

  const handleSaveFolder = async (e) => {
    e.preventDefault()
    if (!folderName.trim()) return
    setSavingFolder(true)
    setErrorMsg("")
    const membersPayload = Object.entries(folderMembers).map(([uid, permission]) => ({
      user_id: Number(uid),
      permission,
    }))
    try {
      if (editingFolder) {
        await updateDocumentFolder(editingFolder.id, {
          name: folderName.trim(),
          description: folderDesc.trim() || null,
          color: folderColor,
          visibility_type: folderVis,
          members: folderVis === "selected" ? membersPayload : [],
        })
        showToast("Pengaturan folder berhasil diperbarui.")
      } else {
        await createDocumentFolder({
          name: folderName.trim(),
          description: folderDesc.trim() || null,
          color: folderColor,
          parent_id: currentFolderId || null,
          visibility_type: folderVis,
          members: folderVis === "selected" ? membersPayload : [],
        })
        showToast("Folder baru berhasil dibuat dan notifikasi dikirim ke pengguna yang berhak.")
      }
      setFolderModalOpen(false)
      loadLibrary()
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Gagal menyimpan folder.")
    } finally {
      setSavingFolder(false)
    }
  }

  const handleDeleteFolder = async (f) => {
    if (!window.confirm(`Hapus folder "${f.name}" beserta seluruh subfolder dan dokumen di dalamnya?`)) return
    try {
      await deleteDocumentFolder(f.id)
      showToast(`Folder "${f.name}" dihapus.`)
      loadLibrary()
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Gagal menghapus folder.")
    }
  }

  const openUploadModal = () => {
    setEditingDoc(null)
    setDocTitle("")
    setDocDesc("")
    setDocFile(null)
    setDocVis("all")
    setDocMembers({})
    setDocModalOpen(true)
  }

  const openEditDocModal = (doc) => {
    setEditingDoc(doc)
    setDocTitle(doc.title || "")
    setDocDesc(doc.description || "")
    setDocFile(null)
    setDocVis(doc.visibility_type || "all")
    const map = {}
    ;(doc.members || []).forEach((m) => {
      if (Number(m.id) !== Number(currentUser?.id)) {
        map[m.id] = m.permission || "view"
      }
    })
    setDocMembers(map)
    setDocModalOpen(true)
  }

  const handleSaveDoc = async (e) => {
    e.preventDefault()
    if (!docTitle.trim()) return
    if (!editingDoc && !docFile) {
      setErrorMsg("Pilih file dokumen terlebih dahulu.")
      return
    }
    setSavingDoc(true)
    setErrorMsg("")
    const membersPayload = Object.entries(docMembers).map(([uid, permission]) => ({
      user_id: Number(uid),
      permission,
    }))
    try {
      if (editingDoc) {
        await updateDocument(editingDoc.id, {
          title: docTitle.trim(),
          description: docDesc.trim() || null,
          visibility_type: docVis,
          members: docVis === "selected" ? membersPayload : [],
        })
        showToast("Detail & hak akses dokumen berhasil diperbarui.")
      } else {
        const fd = new FormData()
        fd.append("title", docTitle.trim())
        if (docDesc.trim()) fd.append("description", docDesc.trim())
        if (currentFolderId) fd.append("folder_id", String(currentFolderId))
        fd.append("visibility_type", docVis)
        if (docVis === "selected") {
          fd.append("members", JSON.stringify(membersPayload))
        }
        fd.append("file", docFile)
        await uploadDocument(fd)
        showToast("Dokumen berhasil diunggah dan notifikasi dikirim ke pengguna yang memiliki akses.")
      }
      setDocModalOpen(false)
      loadLibrary()
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Gagal menyimpan dokumen.")
    } finally {
      setSavingDoc(false)
    }
  }

  const handleDeleteDoc = async (doc) => {
    if (!window.confirm(`Hapus dokumen "${doc.title}" secara permanen?`)) return
    try {
      await deleteDocument(doc.id)
      showToast("Dokumen berhasil dihapus.")
      if (previewDoc?.id === doc.id) setPreviewDoc(null)
      loadLibrary()
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Gagal menghapus dokumen.")
    }
  }

  const handleDownload = async (doc) => {
    setDownloadingId(doc.id)
    try {
      const res = await downloadDocument(doc.id)
      const blobUrl = URL.createObjectURL(res.data)
      const a = document.createElement("a")
      a.href = blobUrl
      a.download = doc.original_name || `${doc.title}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500)
      setDocuments((prev) =>
        prev.map((d) => (d.id === doc.id ? { ...d, download_count: (d.download_count || 0) + 1 } : d))
      )
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Gagal mengunduh dokumen.")
    } finally {
      setDownloadingId(null)
    }
  }

  const handlePreview = (doc) => {
    const resolved = resolveMediaUrl(doc.file_url)
    if (doc.file_type === "image") {
      setLightboxUrl(resolved)
    } else {
      setPreviewDoc({ ...doc, resolvedUrl: resolved })
    }
  }

  return (
    <div className="p-5 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#202B28] tracking-tight">Arsip & Modul Dokumen</h1>
          <p className="text-xs text-[#5A6863] mt-1">
            Simpan SOP, modul kerja, template, dan file perusahaan dalam folder terstruktur dengan kontrol hak akses per orang.
          </p>
        </div>

        {canAddInsideCurrent && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCreateFolder}
              className="px-3.5 py-2 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-xs font-semibold text-[#202B28] inline-flex items-center gap-1.5"
            >
              <FolderPlus className="w-4 h-4 text-[#1F4D3A]" /> Folder Baru
            </button>
            <button
              type="button"
              onClick={openUploadModal}
              className="px-3.5 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Upload className="w-4 h-4" /> Unggah Dokumen
            </button>
          </div>
        )}
      </div>

      {/* Feedback Banners */}
      {toastMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-[#E6F0EA] border border-[#A7C4B2] text-xs font-medium text-[#1F4D3A] flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4" /> {toastMsg}
          </span>
          <button type="button" onClick={() => setToastMsg("")} className="text-[#1F4D3A] font-bold">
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

      {/* Breadcrumbs + Search & Filter Bar */}
      <div className="bg-white border border-[#E5E1D6] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Navigasi folder" className="flex flex-wrap items-center gap-1 text-xs">
          <button
            type="button"
            onClick={() => setCurrentFolderId(null)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold transition-colors ${
              !currentFolderId ? "bg-[#E6F0EA] text-[#1F4D3A]" : "text-[#5A6863] hover:bg-[#F7F5EF]"
            }`}
          >
            <Home className="w-3.5 h-3.5" /> Semua Arsip
          </button>
          {breadcrumbs.map((bc, idx) => {
            const isLast = idx === breadcrumbs.length - 1
            return (
              <div key={bc.id} className="flex items-center gap-1">
                <ChevronRight className="w-3.5 h-3.5 text-[#9AA6A1]" />
                <button
                  type="button"
                  onClick={() => setCurrentFolderId(bc.id)}
                  className={`px-2 py-1 rounded-md font-semibold truncate max-w-[180px] ${
                    isLast ? "bg-[#E6F0EA] text-[#1F4D3A]" : "text-[#5A6863] hover:bg-[#F7F5EF]"
                  }`}
                >
                  {bc.name}
                </button>
              </div>
            )
          })}
        </nav>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#7B8984] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari folder atau dokumen..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E5E1D6] bg-[#FAF9F5] focus:bg-white focus:border-[#1F4D3A] text-xs text-[#202B28] focus:outline-none"
            />
          </div>
          <div className="w-44">
            <SelaSelect
              value={fileTypeFilter}
              onChange={setFileTypeFilter}
              options={FILE_TYPE_OPTIONS}
              placeholder="Tipe File"
              size="sm"
            />
          </div>
        </div>
      </div>

      {/* Active Folder Metadata Bar */}
      {currentFolder && (
        <div className="bg-[#FAF9F5] border border-[#E5E1D6] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center text-white flex-shrink-0"
              style={{ backgroundColor: currentFolder.color || "#1F4D3A" }}
            >
              <Folder className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-[#202B28] truncate">{currentFolder.name}</h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-white border border-[#E5E1D6] text-[#5A6863]">
                  {currentFolder.visibility_type === "selected" ? (
                    <>
                      <Lock className="w-3 h-3 text-[#9A3412]" /> Terbatas ({currentFolder.members?.length || 1} orang)
                    </>
                  ) : (
                    <>
                      <Globe className="w-3 h-3 text-[#1F4D3A]" /> Semua Tim
                    </>
                  )}
                </span>
              </div>
              {currentFolder.description && (
                <p className="text-xs text-[#5A6863] mt-0.5">{currentFolder.description}</p>
              )}
            </div>
          </div>

          {currentFolder.can_edit && (
            <button
              type="button"
              onClick={() => openEditFolder(currentFolder)}
              className="px-3 py-1.5 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-xs font-semibold text-[#202B28] inline-flex items-center gap-1.5"
            >
              <Shield className="w-3.5 h-3.5 text-[#1F4D3A]" /> Atur Hak Akses
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="py-20 flex items-center justify-center">
          <SelaLoader size={64} variant="light" mode="loader" label="Memuat arsip & modul..." />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Folders Section */}
          {folders.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5A6863]">
                Folder ({folders.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {folders.map((f) => (
                  <div
                    key={f.id}
                    className="group bg-white border border-[#E5E1D6] hover:border-[#1F4D3A] rounded-xl p-4 transition-all flex flex-col justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => setCurrentFolderId(f.id)}
                      className="text-left flex items-start gap-3 w-full"
                    >
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center text-white flex-shrink-0"
                        style={{ backgroundColor: f.color || "#1F4D3A" }}
                      >
                        <Folder className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#202B28] group-hover:text-[#1F4D3A] truncate">
                          {f.name}
                        </p>
                        <p className="text-[11px] text-[#7B8984] mt-0.5">
                          {f.children_count || 0} subfolder · {f.documents_count || 0} dokumen
                        </p>
                        {f.description && (
                          <p className="text-[11px] text-[#5A6863] mt-1 line-clamp-2">{f.description}</p>
                        )}
                      </div>
                    </button>

                    <div className="pt-2.5 border-t border-[#EFECE3] flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5A6863]">
                        {f.visibility_type === "selected" ? (
                          <>
                            <Lock className="w-3 h-3 text-[#9A3412]" /> {f.members?.length || 1} orang
                          </>
                        ) : (
                          <>
                            <Globe className="w-3 h-3 text-[#1F4D3A]" /> Semua Tim
                          </>
                        )}
                      </span>
                      <div className="flex items-center gap-1">
                        {f.can_edit && (
                          <button
                            type="button"
                            onClick={() => openEditFolder(f)}
                            title="Edit folder & hak akses"
                            className="p-1.5 rounded-md text-[#5A6863] hover:text-[#1F4D3A] hover:bg-[#F7F5EF]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {f.can_delete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteFolder(f)}
                            title="Hapus folder"
                            className="p-1.5 rounded-md text-[#5A6863] hover:text-[#B42318] hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Documents Section */}
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5A6863]">
              Dokumen ({documents.length})
            </h2>

            {documents.length === 0 ? (
              <div className="bg-white border border-dashed border-[#CFC9BA] rounded-xl py-14 px-6 text-center">
                <FileText className="w-9 h-9 text-[#CFC9BA] mx-auto mb-3" />
                <p className="text-sm font-semibold text-[#202B28]">
                  {folders.length > 0 ? "Belum ada dokumen langsung di lokasi ini" : "Arsip masih kosong"}
                </p>
                <p className="text-xs text-[#5A6863] mt-1">
                  Klik <strong>Unggah Dokumen</strong> untuk menambahkan modul, SOP, atau file kerja (maks. 10 MB).
                </p>
              </div>
            ) : (
              <div className="bg-white border border-[#E5E1D6] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#FAF9F5] border-b border-[#E5E1D6] text-[11px] font-semibold uppercase tracking-wider text-[#5A6863]">
                        <th className="py-2.5 px-4">Dokumen</th>
                        <th className="py-2.5 px-3">Pengunggah</th>
                        <th className="py-2.5 px-3">Hak Akses</th>
                        <th className="py-2.5 px-3">Ukuran</th>
                        <th className="py-2.5 px-3">Diunduh</th>
                        <th className="py-2.5 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE3] text-xs">
                      {documents.map((doc) => (
                        <tr key={doc.id} className="hover:bg-[#FAF9F5]/80 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-[220px]">
                              {doc.file_type === "image" ? (
                                <button
                                  type="button"
                                  onClick={() => handlePreview(doc)}
                                  className="w-10 h-10 rounded-lg overflow-hidden border border-[#E5E1D6] flex-shrink-0 bg-[#FAF9F5]"
                                >
                                  <img
                                    src={resolveMediaUrl(doc.file_url)}
                                    alt={doc.title}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handlePreview(doc)}
                                  className="w-10 h-10 rounded-lg border border-[#E5E1D6] bg-[#FAF9F5] flex items-center justify-center flex-shrink-0"
                                >
                                  <FileTypeIcon type={doc.file_type} />
                                </button>
                              )}
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => handlePreview(doc)}
                                  className="font-semibold text-[#202B28] hover:text-[#1F4D3A] text-left truncate block max-w-[320px]"
                                >
                                  {doc.title}
                                </button>
                                <p className="text-[11px] text-[#7B8984] truncate max-w-[320px]">
                                  {doc.original_name}
                                  {doc.folder && debouncedSearch ? ` · Folder: ${doc.folder.name}` : ""}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <p className="font-medium text-[#202B28]">{doc.user?.name || "-"}</p>
                            <p className="text-[11px] text-[#7B8984]">{formatDateShort(doc.created_at)}</p>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {doc.visibility_type === "selected" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDF0E8] text-[#9A3412] text-[11px] font-medium">
                                <Lock className="w-3 h-3" /> {doc.members?.length || 1} orang
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F0EA] text-[#1F4D3A] text-[11px] font-medium">
                                <Globe className="w-3 h-3" />{" "}
                                {doc.folder?.id ? "Ikut Folder" : "Semua Tim"}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap text-[#5A6863]">
                            {formatFileSize(doc.file_size)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap text-[#5A6863]">
                            {doc.download_count || 0}×
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handlePreview(doc)}
                                title="Pratinjau dokumen"
                                className="p-1.5 rounded-md text-[#5A6863] hover:text-[#1F4D3A] hover:bg-[#E6F0EA]"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownload(doc)}
                                disabled={downloadingId === doc.id}
                                title="Unduh dokumen"
                                className="p-1.5 rounded-md text-[#5A6863] hover:text-[#1F4D3A] hover:bg-[#E6F0EA] disabled:opacity-50"
                              >
                                {downloadingId === doc.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Download className="w-4 h-4" />
                                )}
                              </button>
                              {doc.can_edit && (
                                <button
                                  type="button"
                                  onClick={() => openEditDocModal(doc)}
                                  title="Ubah detail & hak akses"
                                  className="p-1.5 rounded-md text-[#5A6863] hover:text-[#1F4D3A] hover:bg-[#F7F5EF]"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                              )}
                              {doc.can_delete && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDoc(doc)}
                                  title="Hapus dokumen"
                                  className="p-1.5 rounded-md text-[#5A6863] hover:text-[#B42318] hover:bg-[#FEF2F2]"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal Folder Baru / Edit */}
      {folderModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveFolder}
            className="bg-white border border-[#E5E1D6] rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-xl"
          >
            <div className="px-5 py-4 border-b border-[#E5E1D6] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#202B28]">
                {editingFolder ? "Edit Folder & Hak Akses" : "Buat Folder Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setFolderModalOpen(false)}
                className="p-1 rounded-md text-[#7B8984] hover:text-[#202B28]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#202B28] mb-1">Nama Folder *</label>
                <input
                  type="text"
                  required
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="Contoh: SOP Operasional 2027, Modul Onboarding HR..."
                  className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-sm focus:outline-none focus:border-[#1F4D3A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#202B28] mb-1">Deskripsi (Opsional)</label>
                <textarea
                  rows={2}
                  value={folderDesc}
                  onChange={(e) => setFolderDesc(e.target.value)}
                  placeholder="Catatan singkat isi folder ini..."
                  className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-xs focus:outline-none focus:border-[#1F4D3A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#202B28] mb-1.5">Warna Folder</label>
                <div className="flex items-center gap-2">
                  {FOLDER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setFolderColor(c)}
                      className={`w-7 h-7 rounded-full border-2 border-white shadow-xs ${
                        folderColor === c ? "ring-2 ring-offset-1 ring-[#1F4D3A]" : ""
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <PermissionSelector
                users={users}
                currentUser={currentUser}
                visibilityType={folderVis}
                setVisibilityType={setFolderVis}
                membersMap={folderMembers}
                setMembersMap={setFolderMembers}
              />
            </div>

            <div className="px-5 py-3.5 border-t border-[#E5E1D6] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFolderModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#E5E1D6] text-xs font-semibold text-[#5A6863] hover:bg-[#FAF9F5]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingFolder}
                className="px-4 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {savingFolder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingFolder ? "Simpan Perubahan" : "Buat Folder"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Upload / Edit Dokumen */}
      {docModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDoc}
            className="bg-white border border-[#E5E1D6] rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-xl"
          >
            <div className="px-5 py-4 border-b border-[#E5E1D6] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#202B28]">
                {editingDoc ? "Ubah Detail & Hak Akses Dokumen" : "Unggah Dokumen Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setDocModalOpen(false)}
                className="p-1 rounded-md text-[#7B8984] hover:text-[#202B28]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {!editingDoc && (
                <div>
                  <label className="block text-xs font-semibold text-[#202B28] mb-1">
                    Pilih File (Maks. 10 MB) *
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip,.jpg,.jpeg,.png,.webp,.gif"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null
                      setDocFile(f)
                      if (f && !docTitle.trim()) {
                        setDocTitle(f.name.replace(/\.[^.]+$/, ""))
                      }
                    }}
                    className="hidden"
                  />
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-[#CFC9BA] hover:border-[#1F4D3A] rounded-xl p-5 text-center cursor-pointer bg-[#FAF9F5] transition-colors"
                  >
                    {docFile ? (
                      <div className="flex items-center justify-between gap-3 text-left">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#202B28] truncate">{docFile.name}</p>
                          <p className="text-[11px] text-[#5A6863]">{formatFileSize(docFile.size)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setDocFile(null)
                            if (fileInputRef.current) fileInputRef.current.value = ""
                          }}
                          className="p-1 rounded-md bg-white border border-[#E5E1D6] text-[#B42318]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <Upload className="w-6 h-6 text-[#1F4D3A] mx-auto mb-1.5" />
                        <p className="text-xs font-semibold text-[#202B28]">Klik untuk memilih dokumen</p>
                        <p className="text-[11px] text-[#7B8984] mt-0.5">
                          PDF, Word, Excel, PowerPoint, Gambar, CSV, TXT, atau ZIP
                        </p>
                      </>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#202B28] mb-1">Judul Dokumen *</label>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Contoh: Panduan Karyawan Baru v2.0"
                  className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-sm focus:outline-none focus:border-[#1F4D3A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#202B28] mb-1">Keterangan (Opsional)</label>
                <textarea
                  rows={2}
                  value={docDesc}
                  onChange={(e) => setDocDesc(e.target.value)}
                  placeholder="Ringkasan isi atau versi dokumen..."
                  className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-xs focus:outline-none focus:border-[#1F4D3A]"
                />
              </div>

              <PermissionSelector
                users={users}
                currentUser={currentUser}
                visibilityType={docVis}
                setVisibilityType={setDocVis}
                membersMap={docMembers}
                setMembersMap={setDocMembers}
              />
            </div>

            <div className="px-5 py-3.5 border-t border-[#E5E1D6] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDocModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#E5E1D6] text-xs font-semibold text-[#5A6863] hover:bg-[#FAF9F5]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingDoc}
                className="px-4 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {savingDoc && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingDoc ? "Simpan Perubahan" : "Unggah Sekarang"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Preview Modal untuk PDF & Dokumen Non-Gambar */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-[#E5E1D6] w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 border-b border-[#E5E1D6] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileTypeIcon type={previewDoc.file_type} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#202B28] truncate">{previewDoc.title}</p>
                  <p className="text-[11px] text-[#7B8984] truncate">
                    {previewDoc.original_name} · {formatFileSize(previewDoc.file_size)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <a
                  href={previewDoc.resolvedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-lg border border-[#E5E1D6] hover:bg-[#FAF9F5] text-xs font-semibold text-[#202B28] inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Tab Baru
                </a>
                <button
                  type="button"
                  onClick={() => handleDownload(previewDoc)}
                  className="px-3 py-1.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 rounded-lg text-[#5A6863] hover:bg-[#FAF9F5]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-[#FAF9F5] overflow-auto">
              {previewDoc.file_type === "pdf" ? (
                <iframe
                  src={previewDoc.resolvedUrl}
                  title={previewDoc.title}
                  className="w-full h-[72vh] border-0"
                />
              ) : (
                <div className="py-16 px-6 text-center space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-white border border-[#E5E1D6] flex items-center justify-center mx-auto">
                    <FileTypeIcon type={previewDoc.file_type} className="w-7 h-7" />
                  </div>
                  <p className="text-sm font-semibold text-[#202B28]">{previewDoc.original_name}</p>
                  {previewDoc.description && (
                    <p className="text-xs text-[#5A6863] max-w-md mx-auto">{previewDoc.description}</p>
                  )}
                  <p className="text-xs text-[#7B8984]">
                    Pratinjau langsung tersedia untuk Gambar dan PDF. Klik tombol Unduh di atas untuk membuka file Office/arsip ini.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ImageLightbox imageUrl={lightboxUrl} onClose={() => setLightboxUrl(null)} />
    </div>
  )
}
