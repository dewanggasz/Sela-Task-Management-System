import { lazy, Suspense } from "react"

const SelaLoader3D = lazy(() => import("./SelaLoader3D"))

const TOP_PATH =
  "M8 44C8 24 24 8 44 8H80C86.6 8 92 13.4 92 20C92 26.6 86.6 32 80 32H52C40 32 36 56 20 56C13.4 56 8 50.6 8 44Z"
const BOTTOM_PATH =
  "M92 56C92 76 76 92 56 92H20C13.4 92 8 86.6 8 80C8 73.4 13.4 68 20 68H48C60 68 64 44 80 44C86.6 44 92 49.4 92 56Z"

const SvgBreathingMark = ({ size, variant }) => {
  const topColor = variant === "dark" ? "#F7F5EF" : "#1F4D3A"
  const bottomColor = variant === "dark" ? "#A7C4B2" : "#1F4D3A"

  return (
    <svg
      width={size}
      height={size}
      viewBox="-8 -12 116 124"
      fill="none"
      aria-hidden="true"
      className="overflow-visible"
    >
      <path d={TOP_PATH} fill={topColor} className="sela-breathe-top" />
      <path d={BOTTOM_PATH} fill={bottomColor} className="sela-breathe-bottom" />
    </svg>
  )
}

/**
 * Sela breathing logo mark ("ruang di antara").
 * - mode="loader": ultra-lightweight GPU-composited CSS SVG animation (0 WebGL overhead, safe for many panels at once).
 * - mode="hero": lazy-loads Three.js WebGL canvas exclusively on the Login brand screen.
 */
export default function SelaLoader({
  size = 76,
  variant = "light",
  mode = "loader",
  label = "",
  className = "",
}) {
  return (
    <div className={`inline-flex flex-col items-center justify-center gap-3 ${className}`}>
      {mode === "hero" ? (
        <Suspense fallback={<SvgBreathingMark size={size} variant={variant} />}>
          <SelaLoader3D size={size} variant={variant} />
        </Suspense>
      ) : (
        <SvgBreathingMark size={size} variant={variant} />
      )}
      {label && <p className="text-xs font-medium text-[#56635E]">{label}</p>}
    </div>
  )
}
