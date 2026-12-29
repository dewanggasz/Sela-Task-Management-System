import React, { useEffect, useRef } from "react"
import gsap from "gsap"
import { X } from "lucide-react"

export default function Modal({ isOpen, onClose, title, subtitle, maxWidth = "max-w-xl", children }) {
  const panelRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    const handleEsc = (e) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleEsc)
    return () => window.removeEventListener("keydown", handleEsc)
  }, [isOpen, onClose])

  useEffect(() => {
    if (!isOpen || !panelRef.current) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const ctx = gsap.context(() => {
      gsap.fromTo(
        panelRef.current,
        { y: 10, scale: 0.985, opacity: 0 },
        { y: 0, scale: 1, opacity: 1, duration: 0.18, ease: "power2.out", clearProps: "transform,opacity" }
      )
    })
    return () => ctx.revert()
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-[#1e1f21]/45 z-50 flex justify-center items-center p-4"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`bg-white rounded-xl border border-[#e5e2e1] shadow-[0_16px_48px_rgba(0,0,0,0.16)] w-full ${maxWidth} overflow-hidden flex flex-col max-h-[90vh]`}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#edeae9] bg-white flex-shrink-0">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-[#1e1f21] truncate">{title}</h3>
            {subtitle && <p className="text-xs text-[#6d6e6f] mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="p-1.5 rounded-md text-[#6d6e6f] hover:text-[#1e1f21] hover:bg-[#f5f3f3] transition-colors flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto custom-scrollbar flex-1">{children}</div>
      </div>
    </div>
  )
}
