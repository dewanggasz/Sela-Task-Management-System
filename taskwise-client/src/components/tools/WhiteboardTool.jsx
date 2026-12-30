import { useState, useEffect, useRef, useCallback } from "react"
import { getWhiteboards, createWhiteboard, updateWhiteboard, deleteWhiteboard } from "../../services/api"
import {
  Pencil,
  Highlighter,
  Square,
  Circle,
  Minus,
  ArrowUpRight,
  Eraser,
  StickyNote,
  Undo2,
  Redo2,
  Trash2,
  Download,
  Save,
  Plus,
  Loader2,
  X,
  Grid,
  Maximize2,
  Minimize2,
} from "lucide-react"

const COLORS = ["#202B28", "#1F4D3A", "#7DA6F7", "#D97A4A", "#5A8F73", "#C86446"]
const STICKY_COLORS = ["#FDF0E8", "#E6F0EA", "#EEF4FE", "#FEF9C3"]
const WB_DRAFT_KEY = "sela_whiteboard_draft_v1"

const loadWhiteboardDraft = () => {
  try {
    const raw = localStorage.getItem(WB_DRAFT_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

const drawStroke = (ctx, item) => {
  ctx.save()
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  ctx.strokeStyle = item.tool === "eraser" ? "#FFFFFF" : item.color
  ctx.lineWidth = item.tool === "highlighter" ? item.width * 3.5 : item.tool === "eraser" ? item.width * 4 : item.width
  ctx.globalAlpha = item.tool === "highlighter" ? 0.35 : 1

  if (item.tool === "pen" || item.tool === "highlighter" || item.tool === "eraser") {
    const pts = item.points || []
    if (pts.length < 2) {
      if (pts.length === 1) {
        ctx.beginPath()
        ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2)
        ctx.fillStyle = ctx.strokeStyle
        ctx.fill()
      }
      ctx.restore()
      return
    }
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y)
    }
    ctx.stroke()
  } else if (item.tool === "line" || item.tool === "arrow") {
    const { x1, y1, x2, y2 } = item
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    if (item.tool === "arrow") {
      const angle = Math.atan2(y2 - y1, x2 - x1)
      const head = 12 + item.width * 1.5
      ctx.beginPath()
      ctx.moveTo(x2, y2)
      ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6))
      ctx.moveTo(x2, y2)
      ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6))
      ctx.stroke()
    }
  } else if (item.tool === "rect") {
    ctx.strokeRect(item.x1, item.y1, item.x2 - item.x1, item.y2 - item.y1)
  } else if (item.tool === "ellipse") {
    const cx = (item.x1 + item.x2) / 2
    const cy = (item.y1 + item.y2) / 2
    const rx = Math.abs(item.x2 - item.x1) / 2
    const ry = Math.abs(item.y2 - item.y1) / 2
    ctx.beginPath()
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

export default function WhiteboardTool({ currentUser }) {
  const [boards, setBoards] = useState([])
  const [activeBoardId, setActiveBoardId] = useState(null)
  const [boardTitle, setBoardTitle] = useState("Papan Sketsa Baru")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [statusMsg, setStatusMsg] = useState("")

  // Drawing state
  const [tool, setTool] = useState("pen")
  const [color, setColor] = useState(COLORS[1])
  const [strokeWidth, setStrokeWidth] = useState(3)
  const [showGrid, setShowGrid] = useState(true)
  const [strokes, setStrokes] = useState([])
  const [redoStack, setRedoStack] = useState([])
  const [stickies, setStickies] = useState([])
  const [draftStroke, setDraftStroke] = useState(null)

  // Sticky drag, fullscreen & draft tracking
  const [draggingSticky, setDraggingSticky] = useState(null)
  const [draftSavedAt, setDraftSavedAt] = useState(null)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const wrapperRef = useRef(null)
  const canvasRef = useRef(null)
  const containerRef = useRef(null)
  const hydratedRef = useRef(false)

  const toggleFullscreen = useCallback(async () => {
    const el = wrapperRef.current
    if (!isFullscreen) {
      setIsFullscreen(true)
      try {
        if (el?.requestFullscreen && !document.fullscreenElement) {
          await el.requestFullscreen()
        }
      } catch {
        // Tetap gunakan mode layar penuh overlay CSS jika API native dibatasi browser
      }
    } else {
      setIsFullscreen(false)
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen()
        }
      } catch {
        // Abaikan
      }
    }
  }, [isFullscreen])

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        setIsFullscreen(false)
      }
    }
    document.addEventListener("fullscreenchange", onFsChange)
    return () => document.removeEventListener("fullscreenchange", onFsChange)
  }, [isFullscreen])

  useEffect(() => {
    if (!isFullscreen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [isFullscreen])

  const parseBoardData = (raw) => {
    try {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw
      return {
        strokes: Array.isArray(parsed?.strokes) ? parsed.strokes : [],
        stickies: Array.isArray(parsed?.stickies) ? parsed.stickies : [],
      }
    } catch {
      return { strokes: [], stickies: [] }
    }
  }

  const loadBoards = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getWhiteboards()
      const list = res.data.data || []
      setBoards(list)

      // Pulihkan draft sketsa yang belum disimpan jika halaman sempat ter-refresh
      const draft = loadWhiteboardDraft()
      const hasDraft =
        draft &&
        ((draft.strokes && draft.strokes.length > 0) ||
          (draft.stickies && draft.stickies.length > 0) ||
          (draft.boardTitle && draft.boardTitle !== "Papan Sketsa Baru"))

      if (hasDraft) {
        setActiveBoardId(draft.activeBoardId ?? null)
        setBoardTitle(draft.boardTitle || "Papan Sketsa Baru")
        setStrokes(Array.isArray(draft.strokes) ? draft.strokes : [])
        setStickies(Array.isArray(draft.stickies) ? draft.stickies : [])
        if (draft.tool) setTool(draft.tool)
        if (draft.color) setColor(draft.color)
        if (draft.strokeWidth) setStrokeWidth(draft.strokeWidth)
        if (typeof draft.showGrid === "boolean") setShowGrid(draft.showGrid)
        setDraftSavedAt(draft.savedAt || new Date().toISOString())
        setStatusMsg("Sketsa whiteboard terakhir Anda dipulihkan otomatis.")
      } else if (list.length > 0) {
        const first = list[0]
        setActiveBoardId(first.id)
        setBoardTitle(first.title)
        const parsed = parseBoardData(first.canvas_data)
        setStrokes(parsed.strokes)
        setStickies(parsed.stickies)
      }
    } finally {
      hydratedRef.current = true
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadBoards()
  }, [loadBoards])

  // Auto-save sketsa & sticky note ke localStorage agar tidak hilang saat ter-refresh
  useEffect(() => {
    if (!hydratedRef.current) return
    const timer = setTimeout(() => {
      const hasContent = strokes.length > 0 || stickies.length > 0 || boardTitle.trim() !== "Papan Sketsa Baru"
      if (!hasContent) {
        localStorage.removeItem(WB_DRAFT_KEY)
        setDraftSavedAt(null)
        return
      }
      const nowIso = new Date().toISOString()
      try {
        localStorage.setItem(
          WB_DRAFT_KEY,
          JSON.stringify({
            activeBoardId,
            boardTitle,
            strokes,
            stickies,
            tool,
            color,
            strokeWidth,
            showGrid,
            savedAt: nowIso,
          })
        )
        setDraftSavedAt(nowIso)
      } catch {
        // ignore if canvas JSON exceeds localStorage quota
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [activeBoardId, boardTitle, strokes, stickies, tool, color, strokeWidth, showGrid])

  // Render canvas whenever strokes or draftStroke change
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    const width = canvas.width
    const height = canvas.height

    ctx.fillStyle = "#FFFFFF"
    ctx.fillRect(0, 0, width, height)

    if (showGrid) {
      ctx.fillStyle = "#DDD8CB"
      for (let x = 24; x < width; x += 28) {
        for (let y = 24; y < height; y += 28) {
          ctx.fillRect(x, y, 2, 2)
        }
      }
    }

    strokes.forEach((s) => drawStroke(ctx, s))
    if (draftStroke) drawStroke(ctx, draftStroke)
  }, [strokes, draftStroke, showGrid])

  const getCanvasCoords = (e) => {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    }
  }

  const handlePointerDown = (e) => {
    if (e.button !== 0) return
    const pt = getCanvasCoords(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    if (tool === "pen" || tool === "highlighter" || tool === "eraser") {
      setDraftStroke({ tool, color, width: strokeWidth, points: [pt] })
    } else {
      setDraftStroke({ tool, color, width: strokeWidth, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y })
    }
  }

  const handlePointerMove = (e) => {
    if (!draftStroke) return
    const pt = getCanvasCoords(e)
    if (draftStroke.points) {
      setDraftStroke((prev) => ({ ...prev, points: [...prev.points, pt] }))
    } else {
      setDraftStroke((prev) => ({ ...prev, x2: pt.x, y2: pt.y }))
    }
  }

  const handlePointerUp = () => {
    if (!draftStroke) return
    setStrokes((prev) => [...prev, draftStroke])
    setRedoStack([])
    setDraftStroke(null)
  }

  const handleUndo = useCallback(() => {
    setStrokes((prev) => {
      if (prev.length === 0) return prev
      const last = prev[prev.length - 1]
      setRedoStack((r) => [...r, last])
      return prev.slice(0, -1)
    })
  }, [])

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev
      const next = prev[prev.length - 1]
      setStrokes((s) => [...s, next])
      return prev.slice(0, -1)
    })
  }, [])

  const handleAddSticky = useCallback(() => {
    setStickies((prev) => {
      const idx = prev.length % STICKY_COLORS.length
      return [
        ...prev,
        {
          id: Date.now(),
          x: 60 + (prev.length % 5) * 40,
          y: 60 + (prev.length % 4) * 35,
          text: "",
          color: STICKY_COLORS[idx],
        },
      ]
    })
  }, [])

  const handleStickyPointerMove = (e) => {
    if (!draggingSticky || !containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const x = Math.max(8, Math.min(rect.width - 170, e.clientX - rect.left - draggingSticky.offsetX))
    const y = Math.max(8, Math.min(rect.height - 110, e.clientY - rect.top - draggingSticky.offsetY))
    setStickies((prev) => prev.map((s) => (s.id === draggingSticky.id ? { ...s, x, y } : s)))
  }

  const handleSelectBoard = (board) => {
    localStorage.removeItem(WB_DRAFT_KEY)
    setDraftSavedAt(null)
    setActiveBoardId(board.id)
    setBoardTitle(board.title)
    const parsed = parseBoardData(board.canvas_data)
    setStrokes(parsed.strokes)
    setStickies(parsed.stickies)
    setRedoStack([])
    setStatusMsg("")
  }

  const handleNewBoard = () => {
    localStorage.removeItem(WB_DRAFT_KEY)
    setDraftSavedAt(null)
    setActiveBoardId(null)
    setBoardTitle("Papan Sketsa Baru")
    setStrokes([])
    setStickies([])
    setRedoStack([])
    setStatusMsg("")
  }

  const handleSaveBoard = async () => {
    if (!boardTitle.trim()) return
    setSaving(true)
    setStatusMsg("")
    const payload = {
      title: boardTitle.trim(),
      canvas_data: JSON.stringify({ strokes, stickies }),
      is_shared: true,
    }
    try {
      if (activeBoardId) {
        const res = await updateWhiteboard(activeBoardId, payload)
        const updated = res.data.data
        setBoards((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))
        localStorage.removeItem(WB_DRAFT_KEY)
        setDraftSavedAt(null)
        setStatusMsg("Whiteboard berhasil disimpan.")
      } else {
        const res = await createWhiteboard(payload)
        const created = res.data.data
        setBoards((prev) => [created, ...prev])
        setActiveBoardId(created.id)
        localStorage.removeItem(WB_DRAFT_KEY)
        setDraftSavedAt(null)
        setStatusMsg("Whiteboard baru dibuat dan dibagikan ke tim.")
      }
    } catch {
      setStatusMsg("Gagal menyimpan whiteboard.")
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteBoard = async (board) => {
    if (!window.confirm(`Hapus whiteboard "${board.title}"?`)) return
    await deleteWhiteboard(board.id)
    const next = boards.filter((b) => b.id !== board.id)
    setBoards(next)
    if (activeBoardId === board.id) {
      if (next[0]) handleSelectBoard(next[0])
      else handleNewBoard()
    }
  }

  const handleExportPng = () => {
    const src = canvasRef.current
    if (!src) return
    const out = document.createElement("canvas")
    out.width = src.width
    out.height = src.height
    const ctx = out.getContext("2d")
    ctx.drawImage(src, 0, 0)

    // Render sticky notes onto exported PNG as well
    const rect = containerRef.current?.getBoundingClientRect()
    const scaleX = rect ? src.width / rect.width : 1
    const scaleY = rect ? src.height / rect.height : 1
    stickies.forEach((st) => {
      const x = st.x * scaleX
      const y = st.y * scaleY
      const w = 176 * scaleX
      const h = 112 * scaleY
      ctx.fillStyle = st.color
      ctx.fillRect(x, y, w, h)
      ctx.strokeStyle = "#CFC9BA"
      ctx.strokeRect(x, y, w, h)
      ctx.fillStyle = "#202B28"
      ctx.font = `${Math.round(13 * scaleX)}px Manrope, sans-serif`
      const lines = (st.text || "").split("\n")
      lines.slice(0, 5).forEach((ln, idx) => {
        ctx.fillText(ln.slice(0, 26), x + 10 * scaleX, y + (24 + idx * 18) * scaleY)
      })
    })

    const link = document.createElement("a")
    link.download = `${(boardTitle || "whiteboard-sela").toLowerCase().replace(/\s+/g, "-")}.png`
    link.href = out.toDataURL("image/png")
    link.click()
  }

  const saveBoardRef = useRef(null)
  saveBoardRef.current = handleSaveBoard

  // Keyboard shortcuts: Ctrl+Z (Undo), Ctrl+Y / Ctrl+Shift+Z (Redo), Ctrl+S (Save), & single-key tools
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = (e.target?.tagName || "").toLowerCase()
      const isTyping = tag === "input" || tag === "textarea" || tag === "select" || e.target?.isContentEditable
      const mod = e.ctrlKey || e.metaKey

      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault()
        if (saveBoardRef.current) saveBoardRef.current()
        return
      }

      if (isTyping) return

      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault()
        handleUndo()
        return
      }
      if ((mod && e.key.toLowerCase() === "y") || (mod && e.shiftKey && e.key.toLowerCase() === "z")) {
        e.preventDefault()
        handleRedo()
        return
      }

      if (!mod && !e.altKey) {
        const keyMap = {
          p: "pen",
          h: "highlighter",
          l: "line",
          a: "arrow",
          r: "rect",
          o: "ellipse",
          e: "eraser",
        }
        const k = e.key.toLowerCase()
        if (keyMap[k]) {
          e.preventDefault()
          setTool(keyMap[k])
        } else if (k === "n") {
          e.preventDefault()
          handleAddSticky()
        } else if (k === "f") {
          e.preventDefault()
          toggleFullscreen()
        } else if (e.key === "Escape" && isFullscreen) {
          e.preventDefault()
          toggleFullscreen()
        }
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [handleUndo, handleRedo, handleAddSticky, toggleFullscreen, isFullscreen])

  const toolButtons = [
    { id: "pen", label: "Pena (P)", icon: Pencil },
    { id: "highlighter", label: "Stabilo (H)", icon: Highlighter },
    { id: "line", label: "Garis (L)", icon: Minus },
    { id: "arrow", label: "Panah (A)", icon: ArrowUpRight },
    { id: "rect", label: "Kotak (R)", icon: Square },
    { id: "ellipse", label: "Lingkaran (O)", icon: Circle },
    { id: "eraser", label: "Penghapus (E)", icon: Eraser },
  ]

  return (
    <div
      ref={wrapperRef}
      className={
        isFullscreen
          ? "fixed inset-0 z-50 bg-[#F7F5EF] p-3 sm:p-4 flex flex-col gap-3 h-screen w-screen overflow-hidden"
          : "space-y-4"
      }
    >
      {/* Top Board Bar: Saved Boards + Title + Save/Export */}
      <div className="bg-white border border-[#E5E1D6] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <select
            aria-label="Pilih whiteboard tersimpan"
            value={activeBoardId || ""}
            onChange={(e) => {
              const found = boards.find((b) => String(b.id) === e.target.value)
              if (found) handleSelectBoard(found)
              else handleNewBoard()
            }}
            className="px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-[#FAF9F5] text-xs font-medium text-[#202B28] max-w-[190px]"
          >
            <option value="">+ Papan Baru</option>
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={boardTitle}
            onChange={(e) => setBoardTitle(e.target.value)}
            aria-label="Judul whiteboard"
            placeholder="Judul papan sketsa..."
            className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-[#E5E1D6] focus:border-[#1F4D3A] text-xs font-semibold text-[#202B28] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {draftSavedAt && (
            <span className="text-[11px] font-medium text-[#1F4D3A] bg-[#E6F0EA] px-2.5 py-1 rounded-full">
              Draft otomatis
            </span>
          )}
          <button
            type="button"
            onClick={handleNewBoard}
            className="px-2.5 py-1.5 rounded-lg border border-[#E5E1D6] hover:bg-[#F7F5EF] text-xs font-medium text-[#202B28] inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Baru
          </button>
          <button
            type="button"
            onClick={handleSaveBoard}
            disabled={saving}
            className="px-3 py-1.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Simpan
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            className="px-2.5 py-1.5 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-xs font-semibold text-[#202B28] inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5 text-[#1F4D3A]" /> PNG
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Keluar layar penuh (Esc / F)" : "Mode layar penuh (F)"}
            title={isFullscreen ? "Keluar layar penuh (Esc / F)" : "Mode layar penuh (F)"}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
              isFullscreen
                ? "bg-[#1F4D3A] border-[#1F4D3A] text-[#F7F5EF]"
                : "border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-[#202B28]"
            }`}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" /> Keluar Layar Penuh
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5 text-[#1F4D3A]" /> Layar Penuh
              </>
            )}
          </button>
          {activeBoardId && (
            <button
              type="button"
              onClick={() => {
                const curr = boards.find((b) => b.id === activeBoardId)
                if (curr) handleDeleteBoard(curr)
              }}
              aria-label="Hapus whiteboard"
              className="p-1.5 rounded-lg border border-[#E5E1D6] hover:bg-[#fdecec] text-[#7B8984] hover:text-[#b42318]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="px-3.5 py-2 rounded-lg bg-[#E6F0EA] text-[#1F4D3A] text-xs font-medium flex justify-between">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg("")} className="font-bold">
            ×
          </button>
        </div>
      )}

      {/* Drawing Toolbar */}
      <div className="bg-white border border-[#E5E1D6] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          {toolButtons.map((t) => {
            const Icon = t.icon
            const active = tool === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTool(t.id)}
                title={t.label}
                aria-label={t.label}
                className={`p-2 rounded-lg text-xs inline-flex items-center gap-1 transition-colors ${
                  active ? "bg-[#1F4D3A] text-[#F7F5EF]" : "text-[#5A6863] hover:bg-[#F7F5EF]"
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            )
          })}

          <div className="w-px h-5 bg-[#E5E1D6] mx-1.5" />

          <button
            type="button"
            onClick={handleAddSticky}
            className="px-2.5 py-1.5 rounded-lg bg-[#FDF0E8] hover:bg-[#F7B896] text-[#202B28] text-xs font-semibold inline-flex items-center gap-1"
          >
            <StickyNote className="w-3.5 h-3.5" /> Sticky Note
          </button>
        </div>

        {/* Colors & Stroke Width */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Warna ${c}`}
                className={`w-5 h-5 rounded-full border border-white shadow-xs ${
                  color === c ? "ring-2 ring-offset-1 ring-[#1F4D3A]" : ""
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>

          <input
            type="range"
            min="1"
            max="12"
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
            aria-label="Ketebalan garis"
            className="w-20 accent-[#1F4D3A]"
          />

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={strokes.length === 0}
              aria-label="Undo (Ctrl+Z)"
              title="Undo (Ctrl+Z)"
              className="p-1.5 rounded-lg border border-[#E5E1D6] hover:bg-[#F7F5EF] text-[#5A6863] disabled:opacity-35"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              aria-label="Redo (Ctrl+Y)"
              title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
              className="p-1.5 rounded-lg border border-[#E5E1D6] hover:bg-[#F7F5EF] text-[#5A6863] disabled:opacity-35"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              aria-label="Toggle grid titik"
              title="Toggle grid titik"
              className={`p-1.5 rounded-lg border ${
                showGrid ? "bg-[#E6F0EA] border-[#A7C4B2] text-[#1F4D3A]" : "border-[#E5E1D6] text-[#5A6863]"
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Bersihkan seluruh gambar & sticky note di papan ini?")) {
                  setStrokes([])
                  setStickies([])
                  setRedoStack([])
                }
              }}
              className="px-2 py-1.5 rounded-lg border border-[#E5E1D6] hover:bg-[#fdecec] text-[11px] font-medium text-[#9A3412]"
            >
              Bersihkan
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Canvas Area + Sticky Notes Layer */}
      <div
        ref={containerRef}
        onPointerMove={handleStickyPointerMove}
        onPointerUp={() => setDraggingSticky(null)}
        className={`relative bg-white border border-[#E5E1D6] rounded-xl overflow-hidden shadow-xs flex flex-col ${
          isFullscreen ? "flex-1 min-h-0" : ""
        }`}
        style={isFullscreen ? undefined : { height: "540px" }}
      >
        {loading && (
          <div className="absolute inset-0 bg-white/70 z-20 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#1F4D3A]" />
          </div>
        )}

        <canvas
          ref={canvasRef}
          width={1400}
          height={760}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="w-full flex-1 min-h-0 touch-none cursor-crosshair block"
        />

        {/* Draggable Sticky Notes */}
        {stickies.map((st) => (
          <div
            key={st.id}
            style={{ left: st.x, top: st.y, backgroundColor: st.color }}
            className="absolute w-44 min-h-[112px] rounded-xl border border-[#CFC9BA] shadow-sm flex flex-col z-10"
          >
            <div
              onPointerDown={(e) => {
                e.stopPropagation()
                const rect = e.currentTarget.parentElement.getBoundingClientRect()
                setDraggingSticky({
                  id: st.id,
                  offsetX: e.clientX - rect.left,
                  offsetY: e.clientY - rect.top,
                })
              }}
              className="px-2.5 py-1.5 flex items-center justify-between border-b border-black/10 cursor-grab active:cursor-grabbing"
            >
              <span className="text-[10px] font-semibold text-[#5A6863]">Catatan</span>
              <button
                type="button"
                onClick={() => setStickies((prev) => prev.filter((x) => x.id !== st.id))}
                aria-label="Hapus sticky note"
                className="text-[#5A6863] hover:text-[#B42318]"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <textarea
              rows={3}
              value={st.text}
              onChange={(e) =>
                setStickies((prev) => prev.map((x) => (x.id === st.id ? { ...x, text: e.target.value } : x)))
              }
              placeholder="Tulis ide..."
              className="w-full flex-1 bg-transparent p-2 text-xs text-[#202B28] focus:outline-none resize-none"
            />
          </div>
        ))}
        {/* Keyboard Shortcuts Legend */}
        <div className="px-3.5 py-2 bg-[#FAF9F5] border-t border-[#E5E1D6] text-[11px] text-[#5A6863] flex flex-wrap items-center gap-x-4 gap-y-1">
          <span><strong>Ctrl+Z</strong> Undo</span>
          <span><strong>Ctrl+Y</strong> Redo</span>
          <span><strong>Ctrl+S</strong> Simpan</span>
          <span><strong>P</strong> Pena</span>
          <span><strong>H</strong> Stabilo</span>
          <span><strong>L</strong> Garis</span>
          <span><strong>A</strong> Panah</span>
          <span><strong>R</strong> Kotak</span>
          <span><strong>O</strong> Lingkaran</span>
          <span><strong>E</strong> Penghapus</span>
          <span><strong>N</strong> Sticky Note</span>
          <span><strong>F</strong> Layar Penuh</span>
        </div>
      </div>
    </div>
  )
}
