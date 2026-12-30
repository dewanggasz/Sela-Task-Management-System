import React from "react"
import { ZoomIn, ZoomOut, RotateCcw } from "lucide-react"
import { resolveMediaUrl } from "../../services/api"

export const MOM_FONTS = {
  manrope: {
    id: "manrope",
    label: "Manrope (Modern)",
    css: '"Manrope", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  jakarta: {
    id: "jakarta",
    label: "Plus Jakarta Sans (Korporat)",
    css: '"Plus Jakarta Sans", "Manrope", -apple-system, sans-serif',
  },
  inter: {
    id: "inter",
    label: "Inter (Minimalis)",
    css: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  roboto: {
    id: "roboto",
    label: "Roboto (Resmi)",
    css: '"Roboto", Arial, Helvetica, sans-serif',
  },
  merriweather: {
    id: "merriweather",
    label: "Merriweather (Serif Formal)",
    css: '"Merriweather", Georgia, "Times New Roman", serif',
  },
  georgia: {
    id: "georgia",
    label: "Georgia / Serif Klasik",
    css: 'Georgia, "Times New Roman", Times, serif',
  },
}

export const resolveMomFont = (fontKey) => MOM_FONTS[fontKey] || MOM_FONTS.manrope

export const MOM_THEMES = {
  forest: {
    id: "forest",
    label: "Hijau Korporat",
    headerBg: "#1F4D3A",
    headerText: "#FFFFFF",
    accentBorder: "#1F4D3A",
    zebraBg: "#F7FAF8",
    softBadgeBg: "#E6F0EA",
    softBadgeText: "#1F4D3A",
    swatch: "#1F4D3A",
  },
  navy: {
    id: "navy",
    label: "Biru Navy",
    headerBg: "#1E3A5F",
    headerText: "#FFFFFF",
    accentBorder: "#1E3A5F",
    zebraBg: "#F6F9FC",
    softBadgeBg: "#EBF2FA",
    softBadgeText: "#1E3A5F",
    swatch: "#1E3A5F",
  },
  gold: {
    id: "gold",
    label: "Emas & Charcoal",
    headerBg: "#2B302E",
    headerText: "#F7F5EF",
    accentBorder: "#B59344",
    zebraBg: "#FCFBF7",
    softBadgeBg: "#F7F1E1",
    softBadgeText: "#7C5F1C",
    swatch: "#B59344",
  },
  slate: {
    id: "slate",
    label: "Slate Minimalis",
    headerBg: "#334155",
    headerText: "#FFFFFF",
    accentBorder: "#334155",
    zebraBg: "#F8FAFC",
    softBadgeBg: "#F1F5F9",
    softBadgeText: "#334155",
    swatch: "#334155",
  },
  teal: {
    id: "teal",
    label: "Teal Eksekutif",
    headerBg: "#0F5257",
    headerText: "#FFFFFF",
    accentBorder: "#0F5257",
    zebraBg: "#F4FAFA",
    softBadgeBg: "#E3F4F4",
    softBadgeText: "#0F5257",
    swatch: "#0F5257",
  },
}

export const hexToRgb = (hex) => {
  const clean = (hex || "#1F4D3A").replace("#", "")
  if (clean.length !== 6) return { r: 31, g: 77, b: 58 }
  return {
    r: parseInt(clean.slice(0, 2), 16) || 0,
    g: parseInt(clean.slice(2, 4), 16) || 0,
    b: parseInt(clean.slice(4, 6), 16) || 0,
  }
}

export const rgbToHex = (r, g, b) => {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(Number(n) || 0)))
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  )
}

export const resolveMomTheme = (themeKey) => {
  if (MOM_THEMES[themeKey]) return MOM_THEMES[themeKey]
  if (typeof themeKey === "string" && /^#[0-9a-fA-F]{6}$/.test(themeKey)) {
    const { r, g, b } = hexToRgb(themeKey)
    // Relative luminance for guaranteed readable header text
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    const headerText = luminance > 0.62 ? "#1A2421" : "#FFFFFF"
    // Soft 6% tint for zebra striping
    const zR = Math.round(255 - (255 - r) * 0.06)
    const zG = Math.round(255 - (255 - g) * 0.06)
    const zB = Math.round(255 - (255 - b) * 0.06)
    return {
      id: themeKey,
      label: "Custom RGB",
      headerBg: themeKey,
      headerText,
      accentBorder: themeKey,
      zebraBg: `rgb(${zR}, ${zG}, ${zB})`,
      softBadgeBg: `rgba(${r}, ${g}, ${b}, 0.12)`,
      softBadgeText: themeKey,
      swatch: themeKey,
    }
  }
  return MOM_THEMES.forest
}

const formatIndoDayDate = (dateStr) => {
  if (!dateStr) return "-"
  const d = new Date(`${dateStr}T00:00:00`)
  if (isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })
}

const A4PageShell = ({ letterhead, fontCss, children, isBreakBefore = false }) => {
  const mode = letterhead?.mode || null
  const topMm = letterhead?.margin_top_mm ?? 24
  const bottomMm = letterhead?.margin_bottom_mm ?? 22
  const xMm = letterhead?.margin_x_mm ?? 16

  return (
    <div
      className={`mom-a4-page relative bg-white mx-auto shadow-md border border-[#E5E1D6] overflow-hidden print:shadow-none print:border-0 print:overflow-visible ${
        isBreakBefore ? "mom-page-break" : ""
      }`}
      style={{
        width: "210mm",
        minHeight: "297mm",
        boxSizing: "border-box",
        fontFamily: fontCss,
      }}
    >
      {/* Mode 1: Full-Page A4 Letterhead Background (Header + Watermark + Footer) */}
      {mode === "full_page" && letterhead?.full_page_url && (
        <img
          src={resolveMediaUrl(letterhead.full_page_url)}
          alt="Kop A4"
          className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none z-0"
        />
      )}

      {/* Mode 2: Separate A4 Header & Footer (dibatasi aman agar tidak pernah menimpa isi dokumen) */}
      {mode === "header_footer" && letterhead?.header_url && (
        <div
          className="absolute top-0 left-0 right-0 z-0 pointer-events-none overflow-hidden"
          style={{ maxHeight: `${Math.max(12, topMm - 3)}mm` }}
        >
          <img
            src={resolveMediaUrl(letterhead.header_url)}
            alt="Header A4"
            className="w-full h-full block object-contain object-top"
            style={{ maxHeight: `${Math.max(12, topMm - 3)}mm` }}
          />
        </div>
      )}

      {mode === "header_footer" && letterhead?.footer_url && (
        <div
          className="absolute bottom-0 left-0 right-0 z-0 pointer-events-none overflow-hidden"
          style={{ maxHeight: `${Math.max(10, bottomMm - 3)}mm` }}
        >
          <img
            src={resolveMediaUrl(letterhead.footer_url)}
            alt="Footer A4"
            className="w-full h-full block object-contain object-bottom"
            style={{ maxHeight: `${Math.max(10, bottomMm - 3)}mm` }}
          />
        </div>
      )}

      {/* Content Layer with exact A4 safe margins */}
      <div
        className="relative z-10 text-[#1F2925]"
        style={{
          paddingTop: `${topMm}mm`,
          paddingBottom: `${bottomMm}mm`,
          paddingLeft: `${xMm}mm`,
          paddingRight: `${xMm}mm`,
        }}
      >
        {children}
      </div>
    </div>
  )
}

export default function MomA4Preview({
  title,
  meetingDate,
  meetingTime,
  location,
  infoHeaderLabel = "Informasi Rapat",
  attendees = [],
  summary = "",
  topics = [],
  actionItems = [],
  showActionItemsInPdf = true,
  evidenceImages = [],
  onResizeEvidence,
  themeKey = "forest",
  fontKey = "manrope",
  letterhead = null,
  users = [],
}) {
  const theme = resolveMomTheme(themeKey)
  const font = resolveMomFont(fontKey)

  // Chunk evidence images cleanly (2 images per A4 page for sharp readable Zoom/meeting screenshots)
  const evidencePages = []
  for (let i = 0; i < evidenceImages.length; i += 2) {
    evidencePages.push(evidenceImages.slice(i, i + 2))
  }

  return (
    <div id="mom-a4-export-root" className="mom-print-root space-y-6 print:space-y-0">
      {/* PAGE 1: MoM Info & Discussion Tables */}
      <A4PageShell letterhead={letterhead} fontCss={font.css}>
        {/* Document Title */}
        <div className="text-center mb-5">
          <h1 className="text-[16px] font-bold tracking-tight text-[#1A2421]">
            {title || "Minutes of Meeting (MoM)"}
          </h1>
          <div
            className="w-16 h-[2.5px] mx-auto mt-2 rounded-full"
            style={{ backgroundColor: theme.accentBorder }}
          />
        </div>

        {/* Table 1: Modern Meeting Info Table */}
        <div className="rounded-lg overflow-hidden border border-[#DCD8CD] mb-6">
          <table className="w-full border-collapse text-[11.5px]">
            <thead>
              <tr style={{ backgroundColor: theme.headerBg, color: theme.headerText }}>
                <th className="w-[34%] px-3.5 py-2.5 text-left font-semibold border-r border-white/15">
                  {infoHeaderLabel || "Informasi Rapat"}
                </th>
                <th className="w-[66%] px-3.5 py-2.5 text-left font-semibold">Isian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2D8]">
              <tr className="bg-white">
                <td className="px-3.5 py-2 font-semibold text-[#3C4944] border-r border-[#E6E2D8]">Hari / Tanggal</td>
                <td className="px-3.5 py-2 text-[#1A2421]">{formatIndoDayDate(meetingDate)}</td>
              </tr>
              <tr style={{ backgroundColor: theme.zebraBg }}>
                <td className="px-3.5 py-2 font-semibold text-[#3C4944] border-r border-[#E6E2D8]">Waktu</td>
                <td className="px-3.5 py-2 text-[#1A2421]">{meetingTime || "-"}</td>
              </tr>
              <tr className="bg-white">
                <td className="px-3.5 py-2 font-semibold text-[#3C4944] border-r border-[#E6E2D8]">Lokasi / Area</td>
                <td className="px-3.5 py-2 text-[#1A2421]">{location || "-"}</td>
              </tr>
              <tr style={{ backgroundColor: theme.zebraBg }}>
                <td className="px-3.5 py-2.5 font-semibold text-[#3C4944] align-top border-r border-[#E6E2D8]">Peserta</td>
                <td className="px-3.5 py-2.5 text-[#1A2421]">
                  {attendees.length > 0 ? (
                    <ol className="list-decimal pl-4 space-y-0.5 leading-snug">
                      {attendees.map((person, idx) => (
                        <li key={idx}>{person}</li>
                      ))}
                    </ol>
                  ) : (
                    "-"
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Optional Executive Summary */}
        {summary && summary.trim() !== "" && (
          <div
            className="mb-5 px-3.5 py-2.5 rounded-lg border text-[11px] leading-relaxed"
            style={{
              backgroundColor: theme.zebraBg,
              borderColor: "#DCD8CD",
            }}
          >
            <span className="font-bold text-[#1A2421] block mb-0.5">Ringkasan:</span>
            <p className="text-[#34403C] whitespace-pre-line">{summary}</p>
          </div>
        )}

        {/* Table 2: Pembahasan */}
        <div className="mb-6">
          <h2 className="text-[12.5px] font-bold text-[#1A2421] mb-2">Pembahasan:</h2>
          <div className="rounded-lg overflow-hidden border border-[#DCD8CD]">
            <table className="w-full border-collapse text-[11.5px]">
              <thead>
                <tr style={{ backgroundColor: theme.headerBg, color: theme.headerText }}>
                  <th className="w-[7%] px-2.5 py-2.5 text-center font-semibold border-r border-white/15">No</th>
                  <th className="w-[27%] px-3 py-2.5 text-left font-semibold border-r border-white/15">Topik</th>
                  <th className="w-[66%] px-3.5 py-2.5 text-left font-semibold">Pembahasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E2D8]">
                {topics.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-center text-[#7B8984]">
                      Belum ada topik pembahasan yang dicatat.
                    </td>
                  </tr>
                ) : (
                  topics.map((t, idx) => {
                    const cleanPts = (t.points || []).filter((p) => p && p.trim() !== "")
                    return (
                      <tr
                        key={t.id || idx}
                        style={{ backgroundColor: idx % 2 === 1 ? theme.zebraBg : "#FFFFFF" }}
                        className="break-inside-avoid"
                      >
                        <td className="px-2.5 py-2.5 text-center font-semibold text-[#3C4944] align-top border-r border-[#E6E2D8]">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[#1A2421] align-top border-r border-[#E6E2D8] leading-snug">
                          {t.topic || t.title || "-"}
                        </td>
                        <td className="px-3.5 py-2.5 text-[#1A2421] align-top leading-relaxed">
                          {cleanPts.length > 0 ? (
                            <ol className="list-decimal pl-4 space-y-1">
                              {cleanPts.map((pt, pIdx) => (
                                <li key={pIdx}>{pt}</li>
                              ))}
                            </ol>
                          ) : (
                            "-"
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Optional Table 3: Action Items / Tindak Lanjut */}
        {showActionItemsInPdf && actionItems.length > 0 && (
          <div className="break-inside-avoid">
            <h2 className="text-[12.5px] font-bold text-[#1A2421] mb-2">Tindak Lanjut (Action Items):</h2>
            <div className="rounded-lg overflow-hidden border border-[#DCD8CD]">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr style={{ backgroundColor: theme.headerBg, color: theme.headerText }}>
                    <th className="w-[7%] px-2 py-2 text-center font-semibold border-r border-white/15">No</th>
                    <th className="w-[53%] px-3 py-2 text-left font-semibold border-r border-white/15">Rencana Aksi</th>
                    <th className="w-[22%] px-3 py-2 text-left font-semibold border-r border-white/15">PIC</th>
                    <th className="w-[18%] px-3 py-2 text-left font-semibold">Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E2D8]">
                  {actionItems.map((it, idx) => {
                    const pic = users.find((u) => u.id === it.assignee_id)?.name || it.pic_name || it.pic || "-"
                    return (
                      <tr key={it.id || idx} style={{ backgroundColor: idx % 2 === 1 ? theme.zebraBg : "#FFFFFF" }}>
                        <td className="px-2 py-2 text-center font-semibold text-[#3C4944] border-r border-[#E6E2D8]">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2 text-[#1A2421] border-r border-[#E6E2D8]">{it.text || it.task || "-"}</td>
                        <td className="px-3 py-2 text-[#3C4944] border-r border-[#E6E2D8]">{pic}</td>
                        <td className="px-3 py-2 text-[#3C4944]">{it.due_date || it.due || "-"}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </A4PageShell>

      {/* PAGE 2+: Evidence / Dokumentasi Rapat */}
      {evidencePages.map((pageImgs, pIdx) => {
        const topMm = letterhead?.margin_top_mm ?? 24
        const bottomMm = letterhead?.margin_bottom_mm ?? 22
        const safeContentMm = Math.max(120, 297 - topMm - bottomMm - 24)
        const baseMaxMm =
          pageImgs.length > 1
            ? Math.max(60, Math.floor((safeContentMm - 24) / pageImgs.length))
            : Math.min(175, safeContentMm - 10)

        return (
        <A4PageShell key={`ev-page-${pIdx}`} letterhead={letterhead} fontCss={font.css} isBreakBefore={true}>
          <div className="text-center mb-4">
            <h2 className="text-[14px] font-bold text-[#1A2421]">
              Evidence{evidencePages.length > 1 ? ` (${pIdx + 1}/${evidencePages.length})` : ""}
            </h2>
            <div
              className="w-12 h-[2px] mx-auto mt-1.5 rounded-full"
              style={{ backgroundColor: theme.accentBorder }}
            />
          </div>

          <div className="space-y-3">
            {pageImgs.map((img, iIdx) => {
              const scale = Math.max(35, Math.min(100, Number(img.scale) || 100))
              const maxHeightMm = Math.round((baseMaxMm * scale) / 100)
              return (
                <figure
                  key={img.id || iIdx}
                  style={{ width: `${scale}%` }}
                  className="mx-auto rounded-lg overflow-hidden border border-[#DCD8CD] bg-white p-1.5 transition-[width] duration-150"
                >
                  {onResizeEvidence && (
                    <div className="pdf-exclude print:hidden flex items-center justify-between gap-2 px-2 py-1 mb-1.5 rounded bg-[#F7F5EF] border border-[#E5E1D6] text-[11px] text-[#202B28]">
                      <span className="font-semibold text-[#5A6863]">Ukuran Gambar: {scale}%</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onResizeEvidence(img.id, Math.max(35, scale - 10))}
                          aria-label="Perkecil gambar dokumentasi"
                          title="Perkecil (-10%)"
                          className="p-1 rounded bg-white border border-[#CFC9BA] hover:bg-[#EFECE3]"
                        >
                          <ZoomOut className="w-3 h-3" />
                        </button>
                        <input
                          type="range"
                          min="35"
                          max="100"
                          step="5"
                          value={scale}
                          onChange={(e) => onResizeEvidence(img.id, Number(e.target.value))}
                          aria-label="Atur skala ukuran gambar"
                          className="w-24 accent-[#1F4D3A]"
                        />
                        <button
                          type="button"
                          onClick={() => onResizeEvidence(img.id, Math.min(100, scale + 10))}
                          aria-label="Perbesar gambar dokumentasi"
                          title="Perbesar (+10%)"
                          className="p-1 rounded bg-white border border-[#CFC9BA] hover:bg-[#EFECE3]"
                        >
                          <ZoomIn className="w-3 h-3" />
                        </button>
                        {scale !== 100 && (
                          <button
                            type="button"
                            onClick={() => onResizeEvidence(img.id, 100)}
                            aria-label="Reset ukuran gambar"
                            title="Reset 100%"
                            className="p-1 rounded bg-white border border-[#CFC9BA] hover:bg-[#EFECE3]"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  <img
                    src={resolveMediaUrl(img.url)}
                    alt={img.caption || `Evidence ${pIdx * 2 + iIdx + 1}`}
                    style={{ maxHeight: `${maxHeightMm}mm` }}
                    className="w-full object-contain mx-auto rounded"
                  />
                  {img.show_caption !== false && img.caption && img.caption.trim() !== "" && (
                    <figcaption className="text-center text-[10.5px] text-[#5A6863] mt-1.5 pb-0.5">
                      {img.caption}
                    </figcaption>
                  )}
                </figure>
              )
            })}
          </div>
        </A4PageShell>
        )
      })}
    </div>
  )
}
