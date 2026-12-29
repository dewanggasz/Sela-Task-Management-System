import { useEffect, useRef } from "react"
import * as THREE from "three"

const TOP_PATH =
  "M8 44C8 24 24 8 44 8H80C86.6 8 92 13.4 92 20C92 26.6 86.6 32 80 32H52C40 32 36 56 20 56C13.4 56 8 50.6 8 44Z"
const BOTTOM_PATH =
  "M92 56C92 76 76 92 56 92H20C13.4 92 8 86.6 8 80C8 73.4 13.4 68 20 68H48C60 68 64 44 80 44C86.6 44 92 49.4 92 56Z"

function svgPathToShape(d) {
  const s = new THREE.Shape()
  let x = 0
  let y = 0
  for (const [, k, a] of d.matchAll(/([MCHZ])([^MCHZ]*)/g)) {
    const n = (a.match(/[\d.]+/g) || []).map(Number)
    const X = (v) => v - 50
    const Y = (v) => 50 - v
    if (k === "M") {
      ;[x, y] = n
      s.moveTo(X(x), Y(y))
    }
    if (k === "H") {
      x = n[0]
      s.lineTo(X(x), Y(y))
    }
    if (k === "C") {
      for (let i = 0; i < n.length; i += 6) {
        s.bezierCurveTo(X(n[i]), Y(n[i + 1]), X(n[i + 2]), Y(n[i + 3]), X(n[i + 4]), Y(n[i + 5]))
        x = n[i + 4]
        y = n[i + 5]
      }
    }
  }
  return s
}

/**
 * Lazy-loaded Three.js WebGL hero mark used exclusively on the Login screen.
 * Keeps Three.js (~600KB) out of the main logged-in workspace bundle.
 */
export default function SelaLoader3D({ size = 128, variant = "dark" }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" })
    } catch {
      return
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    renderer.setPixelRatio(dpr)
    renderer.setSize(size, size, false)

    const scene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(-68, 68, 68, -68, 0.1, 10)
    camera.position.z = 5

    const topColor = variant === "dark" ? "#F7F5EF" : "#1F4D3A"
    const bottomColor = variant === "dark" ? "#A7C4B2" : "#1F4D3A"

    const topGeo = new THREE.ShapeGeometry(svgPathToShape(TOP_PATH), 48)
    const bottomGeo = new THREE.ShapeGeometry(svgPathToShape(BOTTOM_PATH), 48)
    const topMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(topColor) })
    const bottomMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(bottomColor) })

    const topMesh = new THREE.Mesh(topGeo, topMat)
    const bottomMesh = new THREE.Mesh(bottomGeo, bottomMat)
    scene.add(topMesh, bottomMesh)

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const t0 = performance.now()
    let frameId = null

    const renderFrame = (now) => {
      if (reducedMotion) {
        topMesh.position.y = 0
        bottomMesh.position.y = 0
        renderer.render(scene, camera)
        return
      }

      const elapsed = now - t0
      const p = Math.min(elapsed / 1400, 1)
      const intro = 18 * Math.pow(1 - p, 3)
      const breathe = p >= 1 ? (1 - Math.cos(((elapsed - 1400) / 3600) * Math.PI * 2)) * 2.2 : 0
      const gap = intro + breathe
      topMesh.position.y = gap / 2
      bottomMesh.position.y = -gap / 2

      if (!document.hidden) {
        renderer.render(scene, camera)
      }
      frameId = requestAnimationFrame(renderFrame)
    }

    renderFrame(t0)

    return () => {
      if (frameId) cancelAnimationFrame(frameId)
      topGeo.dispose()
      bottomGeo.dispose()
      topMat.dispose()
      bottomMat.dispose()
      renderer.dispose()
    }
  }, [size, variant])

  return <canvas ref={canvasRef} style={{ width: size, height: size }} aria-hidden="true" />
}
