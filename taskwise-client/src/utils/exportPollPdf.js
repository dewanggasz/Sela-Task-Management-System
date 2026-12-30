const A4_WIDTH_MM = 210
const A4_HEIGHT_MM = 297

const sanitizeFileName = (title) => {
  const base = (title || "Hasil_Polling_Sela")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 80)
  return `Hasil_Polling_${base || "Sela"}.pdf`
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

const isSliceMostlyBlank = (sliceCanvas) => {
  const ctx = sliceCanvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) return false
  const { width, height } = sliceCanvas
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

/**
 * Ekspor node laporan hasil polling menjadi file PDF A4 yang rapi.
 */
export async function exportPollToPdf(reportEl, title) {
  if (!reportEl) {
    throw new Error("Dokumen laporan polling belum siap untuk dicetak.")
  }

  if (document.fonts?.ready) {
    await document.fonts.ready
  }
  await waitForImages(reportEl)

  const [{ jsPDF }, { toCanvas }] = await Promise.all([
    import("jspdf"),
    import("html-to-image"),
  ])

  const captureOpts = {
    pixelRatio: 2,
    backgroundColor: "#ffffff",
    cacheBust: false,
    style: {
      margin: "0",
      boxShadow: "none",
    },
  }

  let canvas
  try {
    canvas = await toCanvas(reportEl, captureOpts)
  } catch {
    canvas = await toCanvas(reportEl, { ...captureOpts, skipFonts: true })
  }

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  })

  const singleA4HeightPx = Math.round(canvas.width * (A4_HEIGHT_MM / A4_WIDTH_MM))

  if (canvas.height <= singleA4HeightPx + 36) {
    const renderHeightMm = Math.min(A4_HEIGHT_MM, (canvas.height / canvas.width) * A4_WIDTH_MM)
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.94), "JPEG", 0, 0, A4_WIDTH_MM, renderHeightMm, undefined, "FAST")
  } else {
    let offsetY = 0
    let pageCount = 0
    while (offsetY < canvas.height) {
      const sliceHeightPx = Math.min(singleA4HeightPx, canvas.height - offsetY)
      if (offsetY > 0 && sliceHeightPx < 60) break

      const sliceCanvas = document.createElement("canvas")
      sliceCanvas.width = canvas.width
      sliceCanvas.height = sliceHeightPx
      const ctx = sliceCanvas.getContext("2d")
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height)
      ctx.drawImage(canvas, 0, offsetY, canvas.width, sliceHeightPx, 0, 0, canvas.width, sliceHeightPx)

      if (offsetY > 0 && isSliceMostlyBlank(sliceCanvas)) break
      if (pageCount > 0) pdf.addPage("a4", "portrait")

      const sliceHeightMm = (sliceHeightPx / canvas.width) * A4_WIDTH_MM
      pdf.addImage(sliceCanvas.toDataURL("image/jpeg", 0.94), "JPEG", 0, 0, A4_WIDTH_MM, sliceHeightMm, undefined, "FAST")
      pageCount += 1
      offsetY += singleA4HeightPx
    }
  }

  const filename = sanitizeFileName(title)
  pdf.save(filename)
  return { filename }
}
