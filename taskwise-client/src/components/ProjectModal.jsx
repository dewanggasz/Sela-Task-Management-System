import { useState, useEffect } from "react"
import Modal from "./Modal"
import {
  createProject,
  updateProject,
  deleteProject,
  cloneProjectFromTemplate,
  createProjectColumn,
  updateProjectColumn,
  deleteProjectColumn,
  createProjectCustomField,
  deleteProjectCustomField,
} from "../services/api"
import { Plus, Trash2, Loader2, Check, Copy, Layers, SlidersHorizontal } from "lucide-react"

const PROJECT_COLORS = ["#1F4D3A", "#7DA6F7", "#D97A4A", "#5A8F73", "#6B5CA5", "#0D9488", "#202B28"]

const STATUS_MAPPING_LABELS = {
  not_started: "Belum Dimulai",
  in_progress: "Dikerjakan",
  completed: "Selesai",
  cancelled: "Dibatalkan",
}

const FIELD_TYPE_LABELS = {
  text: "Teks",
  number: "Angka",
  select: "Pilihan",
  date: "Tanggal",
}

const BUILTIN_TEMPLATES = [
  {
    key: "hr_onboarding",
    label: "Onboarding Karyawan Baru (HR)",
    color: "#1F4D3A",
    description: "Alur standar penerimaan karyawan baru lintas HR, IT, dan GA.",
    columns: [
      { name: "Persiapan", status_mapping: "not_started", color: "#8b8c8e" },
      { name: "Hari Pertama", status_mapping: "in_progress", color: "#7DA6F7" },
      { name: "Masa Orientasi", status_mapping: "in_progress", color: "#F7B896" },
      { name: "Selesai", status_mapping: "completed", color: "#1F4D3A" },
    ],
    custom_fields: [
      { name: "Nama Kandidat", field_type: "text", options: [] },
      { name: "Tanggal Masuk", field_type: "date", options: [] },
      { name: "Status Dokumen", field_type: "select", options: ["Lengkap", "Menunggu TTD", "Revisi"] },
    ],
    starter_tasks: [
      { title: "Siapkan kontrak kerja & dokumen HR", priority: "high", subtasks: ["Verifikasi KTP & NPWP", "Cetak kontrak kerja"] },
      { title: "Pengadaan laptop, akun email, & akses Sela", priority: "high", subtasks: ["Buat akun email kantor", "Serah terima perangkat IT"] },
      { title: "Evaluasi akhir masa orientasi", priority: "medium", is_milestone: true },
    ],
  },
  {
    key: "ga_procurement",
    label: "Pengadaan Barang & Vendor (GA)",
    color: "#D97A4A",
    description: "Pelacakan permintaan pembelian, perbandingan vendor, dan serah terima.",
    columns: [
      { name: "Permintaan Masuk", status_mapping: "not_started", color: "#8b8c8e" },
      { name: "Penawaran Vendor", status_mapping: "in_progress", color: "#7DA6F7" },
      { name: "Persetujuan & PO", status_mapping: "in_progress", color: "#F7B896" },
      { name: "Diterima / Selesai", status_mapping: "completed", color: "#1F4D3A" },
    ],
    custom_fields: [
      { name: "Nama Vendor", field_type: "text", options: [] },
      { name: "Estimasi Biaya", field_type: "number", options: [] },
      { name: "Nomor PO", field_type: "text", options: [] },
    ],
    starter_tasks: [
      { title: "Kumpulkan minimal 2 penawaran harga vendor", priority: "medium" },
      { title: "Persetujuan anggaran oleh Manager / Finance", priority: "high", is_milestone: true },
    ],
  },
  {
    key: "creative_campaign",
    label: "Produksi Konten & Desain (Creative)",
    color: "#6B5CA5",
    description: "Alur kerja brief, desain, revisi, hingga penayangan aset kreatif.",
    columns: [
      { name: "Brief & Konsep", status_mapping: "not_started", color: "#8b8c8e" },
      { name: "Produksi Desain", status_mapping: "in_progress", color: "#7DA6F7" },
      { name: "Review & Revisi", status_mapping: "in_progress", color: "#F7B896" },
      { name: "Tayang / Selesai", status_mapping: "completed", color: "#1F4D3A" },
    ],
    custom_fields: [
      { name: "Platform", field_type: "select", options: ["Instagram", "LinkedIn", "Website", "Cetak"] },
      { name: "Format Aset", field_type: "text", options: [] },
    ],
    starter_tasks: [
      { title: "Susun brief visual & copywriting", priority: "medium" },
      { title: "Finalisasi aset siap tayang", priority: "high", is_milestone: true },
    ],
  },
  {
    key: "accounting_closing",
    label: "Tutup Buku Bulanan (Accounting)",
    color: "#0D9488",
    description: "Checklist rekonsiliasi bank, invoice, pajak, dan laporan bulanan.",
    columns: [
      { name: "Kumpulkan Bukti", status_mapping: "not_started", color: "#8b8c8e" },
      { name: "Rekonsiliasi", status_mapping: "in_progress", color: "#7DA6F7" },
      { name: "Verifikasi", status_mapping: "in_progress", color: "#F7B896" },
      { name: "Final", status_mapping: "completed", color: "#1F4D3A" },
    ],
    custom_fields: [
      { name: "Nomor Invoice / Ref", field_type: "text", options: [] },
      { name: "Nominal (Rp)", field_type: "number", options: [] },
    ],
    starter_tasks: [
      { title: "Rekonsiliasi mutasi rekening & kas kecil", priority: "high" },
      { title: "Laporan keuangan bulanan final", priority: "high", is_milestone: true },
    ],
  },
]

export default function ProjectModal({ isOpen, onClose, project, projects = [], users = [], onSaved }) {
  const isEditing = !!project
  const savedTemplates = (projects || []).filter((p) => p.is_template)

  const [sourceTemplateKey, setSourceTemplateKey] = useState("blank")
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [color, setColor] = useState(PROJECT_COLORS[0])
  const [isTemplate, setIsTemplate] = useState(false)
  const [memberIds, setMemberIds] = useState([])
  const [columns, setColumns] = useState([])
  const [customFields, setCustomFields] = useState([])
  const [starterTasks, setStarterTasks] = useState([])

  const [newColName, setNewColName] = useState("")
  const [newColStatus, setNewColStatus] = useState("in_progress")

  const [newFieldName, setNewFieldName] = useState("")
  const [newFieldType, setNewFieldType] = useState("text")
  const [newFieldOptions, setNewFieldOptions] = useState("")

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!isOpen) return
    setError("")
    setSourceTemplateKey("blank")
    setStarterTasks([])
    if (project) {
      setName(project.name || "")
      setDescription(project.description || "")
      setColor(project.color || PROJECT_COLORS[0])
      setIsTemplate(Boolean(project.is_template))
      setMemberIds((project.members || []).map((m) => m.id))
      setColumns(project.columns || [])
      setCustomFields(project.custom_fields || [])
    } else {
      setName("")
      setDescription("")
      setColor(PROJECT_COLORS[0])
      setIsTemplate(false)
      setMemberIds([])
      setColumns([
        { tempId: 1, name: "Daftar Rencana", status_mapping: "not_started", color: "#8b8c8e" },
        { tempId: 2, name: "Sedang Dikerjakan", status_mapping: "in_progress", color: "#7DA6F7" },
        { tempId: 3, name: "Review / QA", status_mapping: "in_progress", color: "#F7B896" },
        { tempId: 4, name: "Selesai", status_mapping: "completed", color: "#1F4D3A" },
      ])
      setCustomFields([])
    }
  }, [isOpen, project])

  const applyTemplateChoice = (choiceKey) => {
    setSourceTemplateKey(choiceKey)
    if (choiceKey === "blank") {
      setStarterTasks([])
      return
    }
    if (choiceKey.startsWith("saved:")) {
      const tplId = Number(choiceKey.replace("saved:", ""))
      const tpl = savedTemplates.find((t) => t.id === tplId)
      if (tpl) {
        setName(`${tpl.name} (Baru)`)
        setDescription(tpl.description || "")
        setColor(tpl.color || PROJECT_COLORS[0])
        setColumns((tpl.columns || []).map((c, idx) => ({ tempId: idx + 1, name: c.name, status_mapping: c.status_mapping, color: c.color })))
        setCustomFields((tpl.custom_fields || []).map((f, idx) => ({ tempId: idx + 1, name: f.name, field_type: f.field_type, options: f.options || [] })))
        setStarterTasks([])
      }
      return
    }
    const preset = BUILTIN_TEMPLATES.find((p) => p.key === choiceKey)
    if (preset) {
      setName(preset.label)
      setDescription(preset.description)
      setColor(preset.color)
      setColumns(preset.columns.map((c, idx) => ({ ...c, tempId: idx + 1 })))
      setCustomFields(preset.custom_fields.map((f, idx) => ({ ...f, tempId: idx + 1 })))
      setStarterTasks(preset.starter_tasks)
    }
  }

  const toggleMember = (id) => {
    setMemberIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const handleAddColumn = async () => {
    if (!newColName.trim()) return
    if (isEditing) {
      try {
        const res = await createProjectColumn(project.id, {
          name: newColName.trim(),
          status_mapping: newColStatus,
          color: "#6d6e6f",
        })
        setColumns((prev) => [...prev, res.data.data])
        setNewColName("")
      } catch (err) {
        setError(err.response?.data?.message || "Gagal menambah kolom.")
      }
    } else {
      setColumns((prev) => [
        ...prev,
        { tempId: Date.now(), name: newColName.trim(), status_mapping: newColStatus, color: "#6d6e6f" },
      ])
      setNewColName("")
    }
  }

  const handleRenameColumn = async (col, newName) => {
    setColumns((prev) =>
      prev.map((c) => ((c.id || c.tempId) === (col.id || col.tempId) ? { ...c, name: newName } : c))
    )
    if (isEditing && col.id && newName.trim()) {
      try {
        await updateProjectColumn(project.id, col.id, { name: newName.trim() })
      } catch (err) {
        console.error(err)
      }
    }
  }

  const handleDeleteColumn = async (col) => {
    if (columns.length <= 1) {
      setError("Proyek harus memiliki minimal 1 kolom.")
      return
    }
    if (isEditing && col.id) {
      if (!window.confirm(`Hapus kolom "${col.name}"? Tugas di dalamnya akan dipindahkan ke kolom lain.`)) return
      try {
        await deleteProjectColumn(project.id, col.id)
        setColumns((prev) => prev.filter((c) => c.id !== col.id))
      } catch (err) {
        setError(err.response?.data?.message || "Gagal menghapus kolom.")
      }
    } else {
      setColumns((prev) => prev.filter((c) => c.tempId !== col.tempId))
    }
  }

  const handleAddCustomField = async () => {
    if (!newFieldName.trim()) return
    const opts = newFieldType === "select"
      ? newFieldOptions.split(",").map((s) => s.trim()).filter(Boolean)
      : []

    if (isEditing) {
      try {
        const res = await createProjectCustomField(project.id, {
          name: newFieldName.trim(),
          field_type: newFieldType,
          options: opts,
        })
        setCustomFields((prev) => [...prev, res.data.data])
        setNewFieldName("")
        setNewFieldOptions("")
      } catch (err) {
        setError(err.response?.data?.message || "Gagal menambah kolom data khusus.")
      }
    } else {
      setCustomFields((prev) => [
        ...prev,
        { tempId: Date.now(), name: newFieldName.trim(), field_type: newFieldType, options: opts },
      ])
      setNewFieldName("")
      setNewFieldOptions("")
    }
  }

  const handleDeleteCustomField = async (cf) => {
    if (isEditing && cf.id) {
      try {
        await deleteProjectCustomField(project.id, cf.id)
        setCustomFields((prev) => prev.filter((x) => x.id !== cf.id))
      } catch (err) {
        setError(err.response?.data?.message || "Gagal menghapus kolom data khusus.")
      }
    } else {
      setCustomFields((prev) => prev.filter((x) => x.tempId !== cf.tempId))
    }
  }

  const handleCloneExistingProject = async () => {
    if (!project) return
    const clonedName = window.prompt("Nama proyek baru hasil duplikasi:", `${project.name} (Salinan)`)
    if (!clonedName || !clonedName.trim()) return
    setSaving(true)
    setError("")
    try {
      await cloneProjectFromTemplate(project.id, {
        name: clonedName.trim(),
        include_tasks: true,
      })
      if (onSaved) onSaved()
      onClose()
    } catch (err) {
      setError(err.response?.data?.message || "Gagal menduplikat proyek.")
    } finally {
      setSaving(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!name.trim()) {
      setError("Nama proyek wajib diisi.")
      return
    }
    setSaving(true)
    setError("")
    try {
      if (isEditing) {
        await updateProject(project.id, {
          name: name.trim(),
          description,
          color,
          is_template: isTemplate,
          member_ids: memberIds,
        })
      } else if (sourceTemplateKey.startsWith("saved:")) {
        const tplId = Number(sourceTemplateKey.replace("saved:", ""))
        await cloneProjectFromTemplate(tplId, {
          name: name.trim(),
          description,
          color,
          member_ids: memberIds,
          include_tasks: true,
        })
      } else {
        await createProject({
          name: name.trim(),
          description,
          color,
          is_template: isTemplate,
          member_ids: memberIds,
          columns: columns.map((c) => ({ name: c.name, status_mapping: c.status_mapping, color: c.color })),
          custom_fields: customFields.map((f) => ({ name: f.name, field_type: f.field_type, options: f.options || [] })),
          starter_tasks: starterTasks,
        })
      }
      if (onSaved) onSaved()
      onClose()
    } catch (err) {
      setError(err.response?.data?.message || "Gagal menyimpan proyek.")
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteProject = async () => {
    if (!project || !window.confirm(`Yakin hapus proyek "${project.name}"?`)) return
    setSaving(true)
    try {
      await deleteProject(project.id)
      if (onSaved) onSaved(true)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const inputCls =
    "w-full px-3 py-2 border border-[#cfcbca] rounded-lg bg-white text-[13px] text-[#1e1f21] placeholder:text-[#8b8c8e] focus:outline-none focus:border-[#1F4D3A]"

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isEditing ? `Pengaturan Proyek: ${project.name}` : "Buat Proyek Baru"}>
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[78vh] overflow-y-auto pr-1 custom-scrollbar">
        {error && <div className="p-2.5 rounded-lg bg-[#fdecec] border border-[#f5c2c2] text-xs text-[#b42318]">{error}</div>}

        {/* Template Selector on Create */}
        {!isEditing && (
          <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#E5E1D6] space-y-2">
            <label htmlFor="proj-template-picker" className="block text-xs font-semibold text-[#1F4D3A] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" /> Gunakan Template Proyek (Opsional)
            </label>
            <select
              id="proj-template-picker"
              value={sourceTemplateKey}
              onChange={(e) => applyTemplateChoice(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
            >
              <option value="blank">Mulai dari proyek kosong</option>
              {savedTemplates.length > 0 && (
                <optgroup label="Template Tersimpan Perusahaan">
                  {savedTemplates.map((t) => (
                    <option key={t.id} value={`saved:${t.id}`}>
                      {t.name} ({t.tasks_count ?? 0} tugas standar)
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Template Siap Pakai Sela">
                {BUILTIN_TEMPLATES.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            </select>
            {starterTasks.length > 0 && (
              <p className="text-[11px] text-[#5A6863]">
                Otomatis menyertakan {starterTasks.length} tugas awal, kolom papan, dan kolom data khusus.
              </p>
            )}
          </div>
        )}

        <div>
          <label htmlFor="proj-name" className="block text-xs font-medium text-[#1e1f21] mb-1">
            Nama Proyek / Board
          </label>
          <input
            id="proj-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Peluncuran Produk Q2"
            required
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="proj-desc" className="block text-xs font-medium text-[#1e1f21] mb-1">
            Deskripsi Singkat
          </label>
          <textarea
            id="proj-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Tujuan atau ruang lingkup proyek..."
            className={inputCls}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="block text-xs font-medium text-[#1e1f21] mb-1.5">Warna Ikon Proyek</span>
            <div className="flex items-center gap-2">
              {PROJECT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Warna ${c}`}
                  className={`w-6 h-6 rounded-md flex items-center justify-center ${
                    color === c ? "ring-2 ring-offset-2 ring-[#1e1f21]" : ""
                  }`}
                  style={{ backgroundColor: c }}
                >
                  {color === c && <Check className="w-3.5 h-3.5 text-white" />}
                </button>
              ))}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#202B28] bg-[#F7F5EF] px-3 py-2 rounded-lg border border-[#E5E1D6] cursor-pointer">
            <input
              type="checkbox"
              checked={isTemplate}
              onChange={(e) => setIsTemplate(e.target.checked)}
              className="accent-[#1F4D3A]"
            />
            <span className="font-medium">Simpan sebagai Template Proyek</span>
          </label>
        </div>

        {/* Kanban Columns */}
        <div className="pt-3 border-t border-[#edeae9] space-y-2">
          <span className="block text-xs font-semibold text-[#1e1f21]">Kolom Kanban / Bagian</span>
          <p className="text-[11px] text-[#6d6e6f]">
            Urutan kolom juga bisa digeser langsung pada header Papan.
          </p>
          <div className="space-y-1.5">
            {columns.map((col) => (
              <div key={col.id || col.tempId} className="flex items-center gap-2">
                <input
                  type="text"
                  value={col.name}
                  onChange={(e) => handleRenameColumn(col, e.target.value)}
                  className="flex-1 px-2.5 py-1.5 border border-[#cfcbca] rounded-lg text-xs text-[#1e1f21]"
                />
                <span className="text-[11px] text-[#6d6e6f] bg-[#f5f3f3] px-2 py-1 rounded border border-[#edeae9] w-28 text-center">
                  {STATUS_MAPPING_LABELS[col.status_mapping] || col.status_mapping}
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteColumn(col)}
                  aria-label={`Hapus kolom ${col.name}`}
                  className="p-1.5 text-[#8b8c8e] hover:text-red-600 rounded"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <input
              type="text"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="Nama kolom baru..."
              className="flex-1 px-2.5 py-1.5 border border-[#cfcbca] rounded-lg text-xs"
            />
            <select
              value={newColStatus}
              onChange={(e) => setNewColStatus(e.target.value)}
              className="px-2 py-1.5 border border-[#cfcbca] rounded-lg bg-white text-xs"
            >
              <option value="not_started">Belum Dimulai</option>
              <option value="in_progress">Dikerjakan</option>
              <option value="completed">Selesai</option>
              <option value="cancelled">Dibatalkan</option>
            </select>
            <button
              type="button"
              onClick={handleAddColumn}
              className="px-3 py-1.5 border border-[#cfcbca] bg-white hover:bg-[#f5f3f3] text-[#1e1f21] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah
            </button>
          </div>
        </div>

        {/* Custom Fields per Project */}
        <div className="pt-3 border-t border-[#edeae9] space-y-2">
          <span className="block text-xs font-semibold text-[#1e1f21] flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#1F4D3A]" /> Kolom Data Khusus (Custom Fields)
          </span>
          <p className="text-[11px] text-[#6d6e6f]">
            Tambahkan informasi khusus divisi, misalnya Nomor Invoice, Nama Vendor, atau Posisi Kandidat.
          </p>

          {customFields.length > 0 && (
            <div className="space-y-1.5">
              {customFields.map((cf) => (
                <div key={cf.id || cf.tempId} className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#FAF9F5] border border-[#E5E1D6] text-xs">
                  <div className="min-w-0">
                    <span className="font-semibold text-[#202B28]">{cf.name}</span>
                    <span className="ml-2 px-1.5 py-0.5 rounded bg-white border border-[#E5E1D6] text-[10px] text-[#5A6863]">
                      {FIELD_TYPE_LABELS[cf.field_type] || cf.field_type}
                    </span>
                    {cf.field_type === "select" && cf.options?.length > 0 && (
                      <span className="ml-2 text-[11px] text-[#7B8984]">({cf.options.join(", ")})</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomField(cf)}
                    aria-label={`Hapus field ${cf.name}`}
                    className="p-1 text-[#8b8c8e] hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
            <input
              type="text"
              value={newFieldName}
              onChange={(e) => setNewFieldName(e.target.value)}
              placeholder="Contoh: Nomor Invoice"
              className="sm:col-span-5 px-2.5 py-1.5 border border-[#cfcbca] rounded-lg text-xs"
            />
            <select
              value={newFieldType}
              onChange={(e) => setNewFieldType(e.target.value)}
              className="sm:col-span-4 px-2 py-1.5 border border-[#cfcbca] rounded-lg bg-white text-xs"
            >
              <option value="text">Teks</option>
              <option value="number">Angka</option>
              <option value="select">Pilihan (Dropdown)</option>
              <option value="date">Tanggal</option>
            </select>
            <button
              type="button"
              onClick={handleAddCustomField}
              className="sm:col-span-3 px-2.5 py-1.5 border border-[#cfcbca] bg-white hover:bg-[#f5f3f3] text-[#1e1f21] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah
            </button>
            {newFieldType === "select" && (
              <input
                type="text"
                value={newFieldOptions}
                onChange={(e) => setNewFieldOptions(e.target.value)}
                placeholder="Opsi pilihan dipisah koma, misal: Baru, Diproses, Lunas"
                className="sm:col-span-12 px-2.5 py-1.5 border border-[#cfcbca] rounded-lg text-xs"
              />
            )}
          </div>
        </div>

        {/* Members */}
        <div className="pt-3 border-t border-[#edeae9] space-y-1.5">
          <span className="block text-xs font-semibold text-[#1e1f21]">Anggota Proyek</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-36 overflow-y-auto p-2 bg-[#f9f8f8] rounded-lg border border-[#edeae9] custom-scrollbar">
            {users.map((u) => (
              <label key={u.id} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-white text-xs text-[#1e1f21]">
                <input
                  type="checkbox"
                  checked={memberIds.includes(u.id)}
                  onChange={() => toggleMember(u.id)}
                  className="accent-[#1F4D3A]"
                />
                <span className="truncate">{u.name}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-[#edeae9]">
          <div className="flex items-center gap-2">
            {isEditing && (
              <>
                <button
                  type="button"
                  onClick={handleDeleteProject}
                  disabled={saving}
                  className="px-3 py-1.5 text-xs font-medium text-[#b42318] bg-[#fdecec] hover:bg-[#fbd5d5] rounded-lg inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus
                </button>
                <button
                  type="button"
                  onClick={handleCloneExistingProject}
                  disabled={saving}
                  className="px-3 py-1.5 text-xs font-medium text-[#1F4D3A] bg-[#E6F0EA] hover:bg-[#D5E6DC] rounded-lg inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> Duplikat Proyek
                </button>
              </>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-[#cfcbca] bg-white text-[#1e1f21] rounded-lg text-xs font-medium hover:bg-[#f5f3f3]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] rounded-lg text-xs font-medium disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isEditing ? "Simpan Proyek" : "Buat Proyek"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
