import { useEffect, useReducer, useRef } from "react"
import { useEditor, EditorContent } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import DOMPurify from "dompurify"
import { Bold, Italic, Strikethrough, List, ListOrdered, Quote, Undo, Redo } from "lucide-react"

/**
 * Sanitasi aman untuk deskripsi tugas (mendukung teks polos lama maupun HTML TipTap).
 */
export const formatTaskDescriptionHtml = (raw) => {
  if (!raw || !raw.trim()) return ""
  const looksLikeHtml = /<\/?(p|ul|ol|li|strong|em|b|i|s|h[1-6]|blockquote|br|a|code|pre)\b/i.test(raw)
  const html = looksLikeHtml
    ? raw
    : `<p>${raw
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br />")}</p>`

  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ["p", "br", "strong", "b", "em", "i", "s", "ul", "ol", "li", "blockquote", "code", "pre", "h2", "h3", "a"],
    ALLOWED_ATTR: ["href", "target", "rel"],
  })
}

export const isEmptyRichHtml = (html) => {
  if (!html) return true
  const stripped = html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim()
  return stripped === ""
}

export default function TaskRichEditor({
  value = "",
  onChange,
  onBlur,
  disabled = false,
  placeholder = "Jelaskan detail pekerjaan, langkah kerja, atau tautan penting...",
  minHeight = "110px",
}) {
  const [, forceUpdate] = useReducer((x) => x + 1, 0)
  const mountedRef = useRef(false)
  const lastEmittedRef = useRef(value || "")

  const editor = useEditor({
    extensions: [StarterKit],
    editable: !disabled,
    content: value ? formatTaskDescriptionHtml(value) : "",
    editorProps: {
      attributes: {
        class:
          "prose prose-sm max-w-none focus:outline-none px-3 py-2.5 text-[13px] text-[#202B28] leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-[#A7C4B2] [&_blockquote]:pl-3 [&_blockquote]:text-[#5A6863]",
        style: `min-height:${minHeight}`,
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = isEmptyRichHtml(ed.getHTML()) ? "" : ed.getHTML()
      lastEmittedRef.current = html
      if (onChange) onChange(html)
    },
    onBlur: ({ editor: ed }) => {
      if (onBlur) {
        const html = isEmptyRichHtml(ed.getHTML()) ? "" : ed.getHTML()
        onBlur(html)
      }
    },
    onTransaction: () => {
      if (mountedRef.current) forceUpdate()
    },
    onSelectionUpdate: () => {
      if (mountedRef.current) forceUpdate()
    },
  })

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (!editor) return
    editor.setEditable(!disabled)
  }, [editor, disabled])

  useEffect(() => {
    if (!editor) return
    const incoming = value || ""
    if (incoming === lastEmittedRef.current) return
    const normalized = incoming ? formatTaskDescriptionHtml(incoming) : ""
    if (editor.getHTML() !== normalized) {
      editor.commands.setContent(normalized, false)
      lastEmittedRef.current = incoming
    }
  }, [value, editor])

  const tools = editor
    ? [
        { icon: Bold, title: "Tebal", active: editor.isActive("bold"), run: () => editor.chain().focus().toggleBold().run() },
        { icon: Italic, title: "Miring", active: editor.isActive("italic"), run: () => editor.chain().focus().toggleItalic().run() },
        { icon: Strikethrough, title: "Coret", active: editor.isActive("strike"), run: () => editor.chain().focus().toggleStrike().run() },
        { icon: List, title: "Daftar Poin", active: editor.isActive("bulletList"), run: () => editor.chain().focus().toggleBulletList().run() },
        { icon: ListOrdered, title: "Daftar Bernomor", active: editor.isActive("orderedList"), run: () => editor.chain().focus().toggleOrderedList().run() },
        { icon: Quote, title: "Kutipan", active: editor.isActive("blockquote"), run: () => editor.chain().focus().toggleBlockquote().run() },
        { icon: Undo, title: "Undo", disabled: !editor.can().undo(), run: () => editor.chain().focus().undo().run() },
        { icon: Redo, title: "Redo", disabled: !editor.can().redo(), run: () => editor.chain().focus().redo().run() },
      ]
    : []

  const showPlaceholder = editor && isEmptyRichHtml(editor.getHTML())

  return (
    <div
      className={`rounded-lg border overflow-hidden transition-colors ${
        disabled ? "border-[#E5E1D6] bg-[#FAF9F5]" : "border-[#cfcbca] bg-white focus-within:border-[#1F4D3A]"
      }`}
    >
      {!disabled && (
        <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 bg-[#FAF9F5] border-b border-[#E5E1D6]">
          {tools.map((t, idx) => (
            <button
              key={idx}
              type="button"
              onClick={t.run}
              disabled={t.disabled}
              title={t.title}
              aria-label={t.title}
              className={`p-1.5 rounded transition-colors ${
                t.active ? "bg-[#1F4D3A] text-[#F7F5EF]" : "text-[#5A6863] hover:bg-[#EFECE3] hover:text-[#202B28]"
              } disabled:opacity-35`}
            >
              <t.icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>
      )}
      <div className="relative">
        {showPlaceholder && (
          <span className="pointer-events-none select-none absolute top-2.5 left-3 text-[13px] text-[#8b8c8e]">
            {placeholder}
          </span>
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  )
}
