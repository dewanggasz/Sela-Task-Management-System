import { useState, useEffect, useRef } from "react"
import Modal from "../Modal"
import { createMomLetterhead, updateMomLetterhead, deleteMomLetterhead, resolveMediaUrl } from "../../services/api"
import { Upload, Trash2, Star, Loader2, FileImage, X, Pencil } from "lucide-react"

const ImagePickBox = ({ id, label, hint, file, existingUrl, onPick, onClear }) => {
  const inputRef = useRef(null)
  const [previewUrl, setPreviewUrl] = useState(null)

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const shownUrl = previewUrl || resolveMediaUrl(existingUrl)

  return (
    <div className="p-3 rounded-lg bg-[#F7F5EF] border border-dashed border-[#CFC9BA] space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-semibold text-[#202B28]">
          {label}
        </label>
        {file && (
          <button
            type="button"
            onClick={() => {
              onClear()
              if (inputRef.current) inputRef.current.value = ""
            }}
            aria-label={`Batalkan pilihan ${label}`}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#202B28] hover:bg-[#b42318] text-white text-[10.5px] font-semibold"
          >
            <X className="w-3 h-3" /> Hapus Pilihan
          </button>
        )}
      </div>
      <p className="text-[11px] text-[#5A6863]">{hint}</p>

      {shownUrl && (
        <div className="relative rounded-lg border border-[#E5E1D6] bg-white p-1.5 inline-block max-w-full">
          {file && (
            <button
              type="button"
              onClick={() => {
                onClear()
                if (inputRef.current) inputRef.current.value = ""
              }}
              aria-label="Hapus gambar terpilih"
              title="Hapus dan pilih gambar lain"
              className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-[#202B28]/85 hover:bg-[#b42318] text-white flex items-center justify-center shadow-sm"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <img
            src={shownUrl}
            alt={label}
            className="max-h-36 w-auto rounded object-contain mx-auto"
          />
          <p className="text-[10.5px] text-[#5A6863] mt-1 truncate max-w-[240px]">
            {file ? file.name : "Gambar tersimpan saat ini (pilih file baru untuk mengganti)"}
          </p>
        </div>
      )}

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => onPick(e.target.files?.[0] || null)}
        className="block w-full text-xs text-[#202B28] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#1F4D3A] file:text-[#F7F5EF] file:text-xs file:font-semibold"
      />
    </div>
  )
}

export default function MomLetterheadModal({ isOpen, onClose, letterheads = [], onChanged }) {
  const [editingLh, setEditingLh] = useState(null)
  const [name, setName] = useState("")
  const [mode, setMode] = useState("full_page")
  const [fullPageFile, setFullPageFile] = useState(null)
  const [headerFile, setHeaderFile] = useState(null)
  const [footerFile, setFooterFile] = useState(null)
  const [marginTop, setMarginTop] = useState(36)
  const [marginBottom, setMarginBottom] = useState(28)
  const [marginX, setMarginX] = useState(16)
  const [isDefault, setIsDefault] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const resetForm = () => {
    setEditingLh(null)
    setName("")
    setMode("full_page")
    setFullPageFile(null)
    setHeaderFile(null)
    setFooterFile(null)
    setMarginTop(36)
    setMarginBottom(28)
    setMarginX(16)
    setIsDefault(true)
    setError("")
  }

  const startEdit = (lh) => {
    setEditingLh(lh)
    setName(lh.name || "")
    setMode(lh.mode || "full_page")
    setFullPageFile(null)
    setHeaderFile(null)
    setFooterFile(null)
    setMarginTop(lh.margin_top_mm ?? 36)
    setMarginBottom(lh.margin_bottom_mm ?? 28)
    setMarginX(lh.margin_x_mm ?? 16)
    setIsDefault(Boolean(lh.is_default))
    setError("")
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!name.trim()) {
      setError("Nama template kop wajib diisi.")
      return
    }
    if (!editingLh) {
      if (mode === "full_page" && !fullPageFile) {
        setError("Pilih file gambar Kop A4 Penuh (PNG/JPG).")
        return
      }
      if (mode === "header_footer" && !headerFile && !footerFile) {
        setError("Pilih minimal gambar Header atau Footer A4.")
        return
      }
    }

    setSaving(true)
    setError("")
    try {
      const fd = new FormData()
      fd.append("name", name.trim())
      fd.append("mode", mode)
      fd.append("margin_top_mm", String(marginTop))
      fd.append("margin_bottom_mm", String(marginBottom))
      fd.append("margin_x_mm", String(marginX))
      fd.append("is_default", isDefault ? "1" : "0")
      if (mode === "full_page" && fullPageFile) {
        fd.append("full_page_image", fullPageFile)
      } else if (mode === "header_footer") {
        if (headerFile) fd.append("header_image", headerFile)
        if (footerFile) fd.append("footer_image", footerFile)
      }

      if (editingLh) {
        await updateMomLetterhead(editingLh.id, fd)
      } else {
        await createMomLetterhead(fd)
      }
      resetForm()
      if (onChanged) await onChanged()
    } catch (err) {
      setError(err.response?.data?.message || "Gagal menyimpan template kop A4.")
    } finally {
      setSaving(false)
    }
  }

  const handleSetDefault = async (item) => {
    const fd = new FormData()
    fd.append("is_default", "1")
    await updateMomLetterhead(item.id, fd)
    if (onChanged) await onChanged()
  }

  const handleDelete = async (item) => {
    if (!window.confirm(`Hapus template kop "${item.name}"?`)) return
    await deleteMomLetterhead(item.id)
    if (editingLh?.id === item.id) resetForm()
    if (onChanged) await onChanged()
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Kelola Kop / Header / Footer Ukuran A4">
      <div className="space-y-5 max-h-[78vh] overflow-y-auto pr-1 custom-scrollbar">
        {/* Saved Letterheads List */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-[#202B28]">Template Kop Tersimpan ({letterheads.length})</h3>
          {letterheads.length === 0 ? (
            <p className="text-xs text-[#7B8984] bg-[#F7F5EF] border border-[#E5E1D6] rounded-lg px-3.5 py-3">
              Belum ada template kop A4. Unggah kop perusahaan Anda di bawah ini agar otomatis terpasang di setiap halaman MoM.
            </p>
          ) : (
            <div className="space-y-2">
              {letterheads.map((lh) => (
                <div
                  key={lh.id}
                  className={`flex items-center justify-between gap-3 p-2.5 rounded-lg border ${
                    editingLh?.id === lh.id ? "border-[#1F4D3A] bg-[#E6F0EA]/60" : "border-[#E5E1D6] bg-[#FAF9F5]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-12 rounded border border-[#CFC9BA] bg-white overflow-hidden flex items-center justify-center flex-shrink-0">
                      {lh.full_page_url || lh.header_url ? (
                        <img
                          src={resolveMediaUrl(lh.full_page_url || lh.header_url)}
                          alt={lh.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <FileImage className="w-4 h-4 text-[#A7C4B2]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#202B28] truncate flex items-center gap-1.5">
                        {lh.name}
                        {lh.is_default && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[#A7C4B2] text-[#202B28]">
                            Default
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#5A6863]">
                        {lh.mode === "full_page" ? "Kop A4 Full-Page" : "Header & Footer Terpisah"} · Margin{" "}
                        {lh.margin_top_mm}/{lh.margin_bottom_mm}/{lh.margin_x_mm} mm
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(lh)}
                      title="Edit / Ganti gambar kop"
                      className="px-2 py-1 rounded border border-[#E5E1D6] bg-white hover:bg-[#F7F5EF] text-[11px] font-medium text-[#202B28] inline-flex items-center gap-1"
                    >
                      <Pencil className="w-3 h-3" /> Edit / Ganti
                    </button>
                    {!lh.is_default && (
                      <button
                        type="button"
                        onClick={() => handleSetDefault(lh)}
                        title="Jadikan Default"
                        className="px-2 py-1 rounded border border-[#E5E1D6] bg-white hover:bg-[#E6F0EA] text-[11px] font-medium text-[#1F4D3A] inline-flex items-center gap-1"
                      >
                        <Star className="w-3 h-3" /> Default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(lh)}
                      aria-label={`Hapus ${lh.name}`}
                      className="p-1.5 rounded text-[#7B8984] hover:text-[#b42318] hover:bg-[#fdecec]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upload / Edit A4 Letterhead Form */}
        <form onSubmit={handleSubmit} className="pt-4 border-t border-[#E5E1D6] space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#1F4D3A]">
              {editingLh ? `Edit & Ganti Gambar: ${editingLh.name}` : "Unggah Template Kop A4 Baru"}
            </h3>
            {editingLh && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-[#5A6863] hover:text-[#202B28] hover:underline"
              >
                + Buat Template Baru
              </button>
            )}
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-[#fdecec] border border-[#f5c2c2] text-xs text-[#b42318]">{error}</div>
          )}

          <div>
            <label htmlFor="lh-name" className="block text-xs font-medium text-[#202B28] mb-1">
              Nama Template Kop
            </label>
            <input
              id="lh-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Kop PT Nata Praja Solusindo A4"
              className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode("full_page")}
              className={`p-2.5 rounded-lg border text-left text-xs transition-colors ${
                mode === "full_page"
                  ? "bg-[#E6F0EA] border-[#1F4D3A] text-[#1F4D3A] font-semibold"
                  : "bg-white border-[#E5E1D6] text-[#5A6863]"
              }`}
            >
              <span className="block">1. Kop A4 Penuh (Full-Page)</span>
              <span className="block text-[10.5px] font-normal mt-0.5 text-[#5A6863]">
                1 gambar A4 berisi Header + Watermark + Footer (210 × 297 mm)
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMode("header_footer")}
              className={`p-2.5 rounded-lg border text-left text-xs transition-colors ${
                mode === "header_footer"
                  ? "bg-[#E6F0EA] border-[#1F4D3A] text-[#1F4D3A] font-semibold"
                  : "bg-white border-[#E5E1D6] text-[#5A6863]"
              }`}
            >
              <span className="block">2. Header & Footer Terpisah</span>
              <span className="block text-[10.5px] font-normal mt-0.5 text-[#5A6863]">
                2 gambar lebar A4 (210 mm) untuk bagian atas & bawah
              </span>
            </button>
          </div>

          {mode === "full_page" ? (
            <ImagePickBox
              id="lh-full"
              label="File Gambar Kop A4 Penuh (PNG/JPG, maks 8MB)"
              hint="Rekomendasi resolusi A4 Portrait: 1240 × 1754 px (150 DPI) atau 2480 × 3508 px (300 DPI)."
              file={fullPageFile}
              existingUrl={editingLh?.full_page_url}
              onPick={setFullPageFile}
              onClear={() => setFullPageFile(null)}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ImagePickBox
                id="lh-head"
                label="Header A4 (Lebar 210 mm)"
                hint="Lebar disarankan 1240–2480 px"
                file={headerFile}
                existingUrl={editingLh?.header_url}
                onPick={setHeaderFile}
                onClear={() => setHeaderFile(null)}
              />
              <ImagePickBox
                id="lh-foot"
                label="Footer A4 (Lebar 210 mm)"
                hint="Lebar disarankan 1240–2480 px"
                file={footerFile}
                existingUrl={editingLh?.footer_url}
                onPick={setFooterFile}
                onClear={() => setFooterFile(null)}
              />
            </div>
          )}

          {/* Margin Safe Zone Controls */}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="lh-mt" className="block text-[11px] font-medium text-[#5A6863] mb-1">
                Jarak Atas (mm)
              </label>
              <input
                id="lh-mt"
                type="number"
                min="8"
                max="100"
                value={marginTop}
                onChange={(e) => setMarginTop(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
              />
            </div>
            <div>
              <label htmlFor="lh-mb" className="block text-[11px] font-medium text-[#5A6863] mb-1">
                Jarak Bawah (mm)
              </label>
              <input
                id="lh-mb"
                type="number"
                min="8"
                max="100"
                value={marginBottom}
                onChange={(e) => setMarginBottom(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
              />
            </div>
            <div>
              <label htmlFor="lh-mx" className="block text-[11px] font-medium text-[#5A6863] mb-1">
                Kiri / Kanan (mm)
              </label>
              <input
                id="lh-mx"
                type="number"
                min="6"
                max="40"
                value={marginX}
                onChange={(e) => setMarginX(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#202B28] cursor-pointer">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="accent-[#1F4D3A]"
            />
            <span>Jadikan kop default untuk MoM baru</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs font-medium text-[#202B28]"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              {editingLh ? "Simpan Perubahan Kop" : "Simpan Kop A4"}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  )
}
