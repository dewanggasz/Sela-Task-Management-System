import { useState, useEffect, useReducer, useRef } from "react"
import { useEditor, EditorContent } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Heading1,
  Heading2,
  Quote,
  Strikethrough,
  Undo,
  Redo,
  X,
  Save,
  AlertCircle,
} from "lucide-react"

const MenuBar = ({ editor }) => {
  if (!editor) return null
  const items = [
    { icon: Bold, action: () => editor.chain().focus().toggleBold().run(), isActive: editor.isActive("bold"), title: "Tebal" },
    { icon: Italic, action: () => editor.chain().focus().toggleItalic().run(), isActive: editor.isActive("italic"), title: "Miring" },
    { icon: Strikethrough, action: () => editor.chain().focus().toggleStrike().run(), isActive: editor.isActive("strike"), title: "Coret" },
    { icon: Heading1, action: () => editor.chain().focus().toggleHeading({ level: 1 }).run(), isActive: editor.isActive("heading", { level: 1 }), title: "Judul 1" },
    { icon: Heading2, action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(), isActive: editor.isActive("heading", { level: 2 }), title: "Judul 2" },
    { icon: List, action: () => editor.chain().focus().toggleBulletList().run(), isActive: editor.isActive("bulletList"), title: "Daftar" },
    { icon: ListOrdered, action: () => editor.chain().focus().toggleOrderedList().run(), isActive: editor.isActive("orderedList"), title: "Bernomor" },
    { icon: Quote, action: () => editor.chain().focus().toggleBlockquote().run(), isActive: editor.isActive("blockquote"), title: "Kutipan" },
    { icon: Undo, action: () => editor.chain().focus().undo().run(), isDisabled: !editor.can().undo(), title: "Undo" },
    { icon: Redo, action: () => editor.chain().focus().redo().run(), isDisabled: !editor.can().redo(), title: "Redo" },
  ]

  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-[#edeae9] bg-[#faf9f8] p-2">
      {items.map((item, idx) => (
        <button
          key={idx}
          type="button"
          onClick={item.action}
          disabled={item.isDisabled}
          title={item.title}
          aria-label={item.title}
          className={`p-1.5 rounded-md transition-colors ${
            item.isActive ? "bg-[#1F4D3A] text-[#F7F5EF]" : "text-[#5A6863] hover:bg-[#EFECE3] hover:text-[#202B28]"
          } disabled:opacity-40`}
        >
          <item.icon className="w-3.5 h-3.5" />
        </button>
      ))}
    </div>
  )
}

const NOTE_COLORS = [
  { name: "default", hex: "#ffffff", border: "#cfcbca" },
  { name: "red", hex: "#fdecec", border: "#f5c2c2" },
  { name: "yellow", hex: "#fef3c7", border: "#f3d58d" },
  { name: "green", hex: "#e7f7ef", border: "#b7e4ce" },
  { name: "blue", hex: "#eef3fc", border: "#c7d8f7" },
  { name: "purple", hex: "#f3e8ff", border: "#d8b4fe" },
]

export default function JournalNoteForm({ isOpen, onClose, onSubmit, initialNote }) {
  const [, forceUpdate] = useReducer((x) => x + 1, 0)
  const isMounted = useRef(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [title, setTitle] = useState("")
  const [selectedColor, setSelectedColor] = useState("default")
  const [formError, setFormError] = useState("")

  const editor = useEditor({
    extensions: [StarterKit],
    content: "",
    editorProps: { attributes: { class: "prose prose-sm max-w-none focus:outline-none p-4 min-h-[200px]" } },
    onTransaction: () => {
      if (editor && isMounted.current) forceUpdate()
    },
    onSelectionUpdate: () => {
      if (editor && isMounted.current) forceUpdate()
    },
  })

  useEffect(() => {
    isMounted.current = true
    return () => {
      isMounted.current = false
    }
  }, [])

  useEffect(() => {
    if (!editor || !isOpen) return
    setTitle(initialNote?.title || "")
    setSelectedColor(initialNote?.color || "default")
    const content = initialNote?.content || ""
    if (editor.getHTML() !== content) editor.commands.setContent(content, false)
    setFormError("")
  }, [isOpen, initialNote, editor])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!editor) return
    if (!title.trim()) {
      setFormError("Judul catatan wajib diisi.")
      return
    }
    setIsSubmitting(true)
    setFormError("")
    try {
      await onSubmit({ title: title.trim(), color: selectedColor, content: editor.getHTML() })
      onClose()
    } catch (err) {
      setFormError(err.response?.data?.message || "Gagal menyimpan catatan.")
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-[#1e1f21]/45 flex items-center justify-center p-4 z-50" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="bg-white rounded-xl border border-[#e5e2e1] shadow-2xl w-full max-w-2xl max-h-[84vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="flex flex-col h-full">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#edeae9]">
            <h3 className="text-[15px] font-semibold text-[#1e1f21]">
              {initialNote ? "Edit Catatan Jurnal" : "Catatan Jurnal Baru"}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="p-1.5 rounded-md text-[#6d6e6f] hover:bg-[#f5f3f3]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto custom-scrollbar">
            {formError && (
              <div className="p-2.5 rounded-lg bg-[#fdecec] border border-[#f5c2c2] text-xs text-[#b42318] flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                {formError}
              </div>
            )}

            <div>
              <label htmlFor="j-title" className="block text-xs font-medium text-[#1e1f21] mb-1">
                Judul Catatan
              </label>
              <input
                id="j-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ringkasan aktivitas atau refleksi hari ini..."
                required
                className="w-full px-3 py-2 border border-[#cfcbca] rounded-lg text-[13px] text-[#1e1f21] focus:outline-none focus:border-[#1e1f21]"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[#1e1f21] mb-1.5">Warna Kartu</span>
              <div className="flex items-center gap-2">
                {NOTE_COLORS.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setSelectedColor(c.name)}
                    aria-label={`Warna ${c.name}`}
                    style={{ backgroundColor: c.hex, borderColor: c.border }}
                    className={`w-6 h-6 rounded-full border ${
                      selectedColor === c.name ? "ring-2 ring-offset-2 ring-[#1e1f21]" : ""
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="border border-[#cfcbca] rounded-lg overflow-hidden bg-white">
              <MenuBar editor={editor} />
              <div className="max-h-[260px] overflow-y-auto custom-scrollbar">
                <EditorContent editor={editor} />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#edeae9] bg-[#faf9f8]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#cfcbca] bg-white hover:bg-[#f5f3f3] text-[#1e1f21] text-xs font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {isSubmitting ? "Menyimpan..." : "Simpan Catatan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
