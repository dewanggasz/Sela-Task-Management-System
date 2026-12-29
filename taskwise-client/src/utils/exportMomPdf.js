const A4_WIDTH_MM = 210
const A4_HEIGHT_MM = 297

const sanitizeFileName = (title, meetingDate) => {
  const base = (title || `MoM_${meetingDate || "Sela"}`)
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 80)
  return `${base || "Minutes_of_Meeting"}.pdf`
}

const waitForImages = async (rootEl) => {
  const imgs = Array.from(rootEl.querySelectorAll("img"))
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve()
            return
          }
          const done = () => {
            img.removeEventListener("load", done)
            img.removeEventListener("error", done)
            resolve()
          }
          img.addEventListener("load", done)
          img.addEventListener("error", done)
          setTimeout(done, 4000)
        })
    )
  )
}

/**
 * Ekspor seluruh halaman `.mom-a4-page` di dalam container menjadi file PDF A4 multi-halaman
 * secara langsung tanpa membuka popup print browser.
 *
 * @returns {Promise<{ filename: string, pageCount: number }>}
 */
export async function exportMomToPdf(containerEl, { title, meetingDate } = {}) {
  if (!containerEl) {
    throw new Error("Pratinjau dokumen A4 belum siap.")
  }

  const pageNodes = Array.from(containerEl.querySelectorAll(".mom-a4-page"))
  if (pageNodes.length === 0) {
    throw new Error("Tidak ada halaman A4 yang ditemukan untuk diekspor.")
  }

  if (document.fonts?.ready) {
    await document.fonts.ready
  }
  await waitForImages(containerEl)

  const [{ jsPDF }, { toCanvas }] = await Promise.all([
    import("jspdf"),
    import("html-to-image"),
  ])

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  })

  let totalPdfPages = 0

  /**
   * Deteksi apakah potongan canvas sisa di akhir halaman kosong (hanya putih / margin tipis).
   */
  const isSliceMostlyBlank = (sliceCanvas) => {
    const ctx = sliceCanvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) return false
    const { width, height } = sliceCanvas
    // Sampling cepat setiap 8 piksel agar instan namun akurat
    const data = ctx.getImageData(0, 0, width, height).data
    let nonWhite = 0
    let sampled = 0
    for (let y = 0; y < height; y += 8) {
      for (let x = 0; x < width; x += 8) {
        const idx = (y * width + x) * 4
        const r = data[idx]
        const g = data[idx + 1]
        const b = data[idx + 2]
        const a = data[idx + 3]
        sampled += 1
        if (a > 10 && (r < 245 || g < 245 || b < 245)) {
          nonWhite += 1
        }
      }
    }
    return sampled > 0 && nonWhite / sampled < 0.0025
  }

  const excludedEls = Array.from(containerEl.querySelectorAll(".pdf-exclude"))
  const prevDisplays = excludedEls.map((el) => el.style.display)
  excludedEls.forEach((el) => {
    el.style.display = "none"
  })

  try {
  for (const pageEl of pageNodes) {
    const captureOpts = {
      pixelRatio: 2,
      backgroundColor: "#ffffff",
      cacheBust: false,
      style: {
        border: "none",
        boxShadow: "none",
        margin: "0",
      },
      filter: (node) => {
        if (node instanceof HTMLElement && node.classList?.contains("pdf-exclude")) {
          return false
        }
        return true
      },
    }

    let canvas
    try {
      canvas = await toCanvas(pageEl, captureOpts)
    } catch {
      canvas = await toCanvas(pageEl, { ...captureOpts, skipFonts: true })
    }

    const singleA4HeightPx = Math.round(canvas.width * (A4_HEIGHT_MM / A4_WIDTH_MM))

    // Jika halaman ini pas dalam 1 lembar A4 (toleransi 36px / ~4.5mm untuk rounding & padding bawah)
    if (canvas.height <= singleA4HeightPx + 36) {
      if (totalPdfPages > 0) pdf.addPage("a4", "portrait")
      const renderHeightMm = Math.min(A4_HEIGHT_MM, (canvas.height / canvas.width) * A4_WIDTH_MM)
      const imgData = canvas.toDataURL("image/jpeg", 0.94)
      pdf.addImage(imgData, "JPEG", 0, 0, A4_WIDTH_MM, renderHeightMm, undefined, "FAST")
      totalPdfPages += 1
      continue
    }

    // Jika 1 blok konten benar-benar lebih tinggi dari 297mm (misal topik pembahasan sangat banyak),
    // potong rapi menjadi beberapa halaman A4 penuh dan lewati sisa margin kosong di akhir.
    let offsetY = 0
    while (offsetY < canvas.height) {
      const sliceHeightPx = Math.min(singleA4HeightPx, canvas.height - offsetY)
      // Abaikan sisa tipis (< 60px) di akhir halaman agar tidak memunculkan halaman kosong
      if (offsetY > 0 && sliceHeightPx < 60) break

      const sliceCanvas = document.createElement("canvas")
      sliceCanvas.width = canvas.width
      sliceCanvas.height = sliceHeightPx
      const ctx = sliceCanvas.getContext("2d")
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height)
      ctx.drawImage(
        canvas,
        0,
        offsetY,
        canvas.width,
        sliceHeightPx,
        0,
        0,
        canvas.width,
        sliceHeightPx
      )

      // Jika potongan lanjutan (offsetY > 0) hanya berisi ruang putih kosong, hentikan
      if (offsetY > 0 && isSliceMostlyBlank(sliceCanvas)) {
        break
      }

      if (totalPdfPages > 0) pdf.addPage("a4", "portrait")
      const sliceHeightMm = (sliceHeightPx / canvas.width) * A4_WIDTH_MM
      const sliceData = sliceCanvas.toDataURL("image/jpeg", 0.94)
      pdf.addImage(sliceData, "JPEG", 0, 0, A4_WIDTH_MM, sliceHeightMm, undefined, "FAST")

      totalPdfPages += 1
      offsetY += singleA4HeightPx
    }
  }
  } finally {
    excludedEls.forEach((el, idx) => {
      el.style.display = prevDisplays[idx]
    })
  }

  const filename = sanitizeFileName(title, meetingDate)
  pdf.save(filename)
  return { filename, pageCount: totalPdfPages }
}
