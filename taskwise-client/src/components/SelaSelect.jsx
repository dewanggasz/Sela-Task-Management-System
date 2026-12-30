import { useState, useRef, useEffect, useMemo, useCallback } from "react"
import { createPortal } from "react-dom"
import { ChevronDown, Check, Search } from "lucide-react"

/**
 * Custom Dropdown Sela (menggantikan popup <select> bawaan OS/browser yang kaku).
 * Mendukung:
 * - options: [{ value, label, sublabel?, dotColor?, disabled?, hint? }]
 * - groups:  [{ label, options: [...] }] (pengganti <optgroup>)
 * - searchable: boolean (otomatis aktif jika opsi > 10 atau diset eksplisit)
 * - portal positioning agar tidak pernah terpotong di dalam modal atau drawer.
 */
export default function SelaSelect({
  value,
  onChange,
  options = [],
  groups = null,
  placeholder = "Pilih...",
  disabled = false,
  searchable = "auto",
  size = "md", // sm | md
  className = "",
  ariaLabel,
  id,
  emptyText = "Tidak ada pilihan",
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [highlightIdx, setHighlightIdx] = useState(-1)
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0, width: 220, openUp: false })

  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  const searchRef = useRef(null)

  // Normalisasi daftar menjadi array rata untuk navigasi keyboard & pencarian nilai aktif
  const flatOptions = useMemo(() => {
    if (Array.isArray(groups) && groups.length > 0) {
      return groups.flatMap((g) => g.options || [])
    }
    return options || []
  }, [groups, options])

  const selectedOption = useMemo(
    () => flatOptions.find((o) => String(o.value ?? "") === String(value ?? "")) || null,
    [flatOptions, value]
  )

  const showSearch = searchable === true || (searchable === "auto" && flatOptions.length > 9)

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase()
    const matchOpt = (o) =>
      !q ||
      String(o.label || "").toLowerCase().includes(q) ||
      String(o.sublabel || "").toLowerCase().includes(q)

    if (Array.isArray(groups) && groups.length > 0) {
      return groups
        .map((g) => ({
          label: g.label,
          options: (g.options || []).filter(matchOpt),
        }))
        .filter((g) => g.options.length > 0)
    }
    const list = (options || []).filter(matchOpt)
    return list.length > 0 ? [{ label: null, options: list }] : []
  }, [groups, options, query])

  const selectableVisible = useMemo(
    () => filteredSections.flatMap((s) => s.options).filter((o) => !o.disabled),
    [filteredSections]
  )

  const computePosition = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const viewportH = window.innerHeight
    const viewportW = window.innerWidth
    const estHeight = Math.min(280, Math.max(120, flatOptions.length * 36 + (showSearch ? 48 : 16)))
    const spaceBelow = viewportH - rect.bottom - 12
    const spaceAbove = rect.top - 12
    const openUp = spaceBelow < estHeight && spaceAbove > spaceBelow
    const width = Math.max(rect.width, 196)
    const clampedLeft = Math.min(rect.left, Math.max(8, viewportW - width - 8))

    setMenuPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: clampedLeft,
      width,
      openUp,
    })
  }, [flatOptions.length, showSearch])

  useEffect(() => {
    if (!open) return
    computePosition()
    setQuery("")
    const activeIdx = selectableVisible.findIndex((o) => String(o.value ?? "") === String(value ?? ""))
    setHighlightIdx(activeIdx >= 0 ? activeIdx : 0)

    const onScrollOrResize = () => computePosition()
    const onPointerDown = (e) => {
      if (triggerRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return
      setOpen(false)
    }
    window.addEventListener("resize", onScrollOrResize)
    window.addEventListener("scroll", onScrollOrResize, true)
    document.addEventListener("mousedown", onPointerDown)

    if (showSearch) {
      requestAnimationFrame(() => searchRef.current?.focus())
    }

    return () => {
      window.removeEventListener("resize", onScrollOrResize)
      window.removeEventListener("scroll", onScrollOrResize, true)
      document.removeEventListener("mousedown", onPointerDown)
    }
  }, [open, computePosition, showSearch])

  const handleSelect = (opt) => {
    if (opt.disabled) return
    if (onChange) onChange(opt.value)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const handleKeyDown = (e) => {
    if (disabled) return
    if (!open) {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
        e.preventDefault()
        setOpen(true)
      }
      return
    }
    if (e.key === "Escape") {
      e.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    } else if (e.key === "ArrowDown") {
      e.preventDefault()
      setHighlightIdx((prev) => (selectableVisible.length ? (prev + 1) % selectableVisible.length : -1))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setHighlightIdx((prev) =>
        selectableVisible.length ? (prev - 1 + selectableVisible.length) % selectableVisible.length : -1
      )
    } else if (e.key === "Enter") {
      e.preventDefault()
      const target = selectableVisible[highlightIdx]
      if (target) handleSelect(target)
    }
  }

  const sizeCls =
    size === "sm"
      ? "px-2.5 py-1.5 text-xs min-h-[32px]"
      : "px-3 py-2 text-[13px] min-h-[38px]"

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className={`sela-select-trigger inline-flex items-center justify-between gap-2 rounded-lg border text-left transition-all focus:outline-none ${sizeCls} ${
          disabled
            ? "bg-[#F7F5EF] border-[#E5E1D6] text-[#7B8984] cursor-not-allowed"
            : open
            ? "bg-white border-[#1F4D3A] ring-2 ring-[#1F4D3A]/15 text-[#202B28]"
            : "bg-white border-[#CFC9BA] hover:border-[#1F4D3A]/60 text-[#202B28]"
        } ${className}`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {selectedOption?.dotColor && (
            <span
              className="w-2 h-2 rounded-full flex-shrink-0"
              style={{ backgroundColor: selectedOption.dotColor }}
            />
          )}
          <span className={`truncate ${selectedOption ? "font-medium" : "text-[#7B8984]"}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#5A6863] flex-shrink-0 transition-transform duration-150 ${
            open ? "rotate-180 text-[#1F4D3A]" : ""
          }`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            onKeyDown={handleKeyDown}
            style={{
              position: "fixed",
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              transform: menuPos.openUp ? "translateY(-100%)" : "none",
              zIndex: 9999,
            }}
            className="rounded-xl bg-white border border-[#DCD7C9] shadow-[0_12px_32px_rgba(32,43,40,0.14)] overflow-hidden"
          >
            {showSearch && (
              <div className="p-2 border-b border-[#EFECE3] bg-[#FAF9F5]">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-[#7B8984] absolute left-2.5 pointer-events-none" />
                  <input
                    ref={searchRef}
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value)
                      setHighlightIdx(0)
                    }}
                    placeholder="Cari pilihan..."
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-[#E5E1D6] bg-white text-xs text-[#202B28] placeholder:text-[#8b8c8e] focus:outline-none focus:border-[#1F4D3A]"
                  />
                </div>
              </div>
            )}

            <div className="max-h-60 overflow-y-auto custom-scrollbar p-1.5 space-y-0.5">
              {filteredSections.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-[#7B8984]">{emptyText}</p>
              ) : (
                filteredSections.map((sec, sIdx) => (
                  <div key={sec.label || `sec-${sIdx}`} className={sIdx > 0 ? "pt-1.5 mt-1 border-t border-[#EFECE3]" : ""}>
                    {sec.label && (
                      <div className="px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-[#5A6863]">
                        {sec.label}
                      </div>
                    )}
                    {sec.options.map((opt) => {
                      const isSelected = String(opt.value ?? "") === String(value ?? "")
                      const selIndex = selectableVisible.indexOf(opt)
                      const isHighlighted = !opt.disabled && selIndex === highlightIdx

                      return (
                        <button
                          key={String(opt.value ?? "") + opt.label}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          disabled={opt.disabled}
                          onMouseEnter={() => {
                            if (!opt.disabled && selIndex >= 0) setHighlightIdx(selIndex)
                          }}
                          onClick={() => handleSelect(opt)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors ${
                            opt.disabled
                              ? "text-[#9AA5A0] cursor-not-allowed bg-transparent"
                              : isSelected
                              ? "bg-[#E6F0EA] text-[#1F4D3A] font-semibold"
                              : isHighlighted
                              ? "bg-[#F7F5EF] text-[#202B28]"
                              : "text-[#202B28] hover:bg-[#F7F5EF]"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {opt.dotColor && (
                              <span
                                className="w-2 h-2 rounded-full flex-shrink-0"
                                style={{ backgroundColor: opt.dotColor }}
                              />
                            )}
                            <div className="min-w-0">
                              <span className="block truncate">{opt.label}</span>
                              {(opt.sublabel || opt.hint) && (
                                <span className="block text-[10.5px] text-[#7B8984] font-normal truncate">
                                  {opt.sublabel || opt.hint}
                                </span>
                              )}
                            </div>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-[#1F4D3A] flex-shrink-0" />}
                        </button>
                      )
                    })}
                  </div>
                ))
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
