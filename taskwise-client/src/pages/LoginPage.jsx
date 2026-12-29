import { useState, useEffect, useRef } from "react"
import gsap from "gsap"
import { login } from "../services/api"
import { SelaWordmark } from "../components/SelaLogo"
import SelaLoader from "../components/SelaLoader"
import { Loader2, User, Lock, Eye, EyeOff, AlertCircle } from "lucide-react"

export default function LoginPage({ onLoginSuccess }) {
  const [loginId, setLoginId] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const formPanelRef = useRef(null)
  const brandPanelRef = useRef(null)

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const ctx = gsap.context(() => {
      if (brandPanelRef.current) {
        gsap.from(brandPanelRef.current.querySelectorAll(".sela-reveal"), {
          y: 14,
          opacity: 0,
          duration: 0.55,
          stagger: 0.08,
          ease: "power2.out",
          clearProps: "transform,opacity",
        })
      }
      if (formPanelRef.current) {
        gsap.from(formPanelRef.current, {
          y: 14,
          opacity: 0,
          duration: 0.45,
          ease: "power2.out",
          clearProps: "transform,opacity",
        })
      }
    })
    return () => ctx.revert()
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError("")
    setIsLoading(true)
    try {
      const response = await login({ login: loginId.trim(), password })
      onLoginSuccess(response.data.token)
    } catch (err) {
      const msg =
        err.response?.data?.errors?.login?.[0] ||
        err.response?.data?.errors?.email?.[0] ||
        err.response?.data?.message ||
        "Login gagal. Periksa kembali email/username dan password Anda."
      setError(msg)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5EF] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Sela Forest Green Editorial Brand Panel + Official Three.js Breathing Mark */}
      <section
        ref={brandPanelRef}
        className="hidden lg:flex lg:col-span-6 bg-[#1F4D3A] text-[#F7F5EF] flex-col justify-between p-12"
      >
        <div className="sela-reveal">
          <SelaWordmark variant="dark-bg" className="h-8 w-auto" />
        </div>

        <div className="max-w-md space-y-6">
          <div className="sela-reveal">
            <SelaLoader size={120} variant="dark" mode="hero" />
          </div>

          <div className="space-y-3 sela-reveal">
            <h1 className="text-3xl font-bold tracking-tight leading-snug text-[#F7F5EF]">
              Make room for meaningful work.
            </h1>
            <p className="text-sm text-[#DCE9E1] leading-relaxed">
              Sebuah ruang kerja digital yang membantu tim mengurangi kekacauan, menemukan fokus, dan menyelesaikan pekerjaan yang benar-benar penting.
            </p>
          </div>

          <div className="flex items-center gap-2 pt-1 sela-reveal">
            {["Focus", "Clarity", "Flow"].map((pillar) => (
              <span
                key={pillar}
                className="px-3 py-1 rounded-full bg-[#A7C4B2] text-[#202B28] text-xs font-semibold"
              >
                {pillar}
              </span>
            ))}
          </div>
        </div>

        <p className="text-xs text-[#A7C4B2] sela-reveal">
          sela · A calmer way to work.
        </p>
      </section>

      {/* Right Warm Cream Login Form Panel */}
      <main className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 bg-[#F7F5EF]">
        <div
          ref={formPanelRef}
          className="w-full max-w-sm bg-white border border-[#E5E1D6] rounded-2xl p-7 shadow-[0_4px_24px_rgba(31,77,58,0.05)]"
        >
          <div className="mb-6">
            <div className="mb-5 lg:hidden">
              <SelaWordmark variant="light-bg" className="h-7 w-auto" />
            </div>
            <h2 className="text-xl font-bold text-[#202B28] tracking-tight">Masuk ke Sela</h2>
            <p className="text-xs text-[#5A6863] mt-1">
              A calmer way to work. Gunakan username atau email Anda.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 rounded-lg bg-[#FDF0E8] border border-[#F7B896] text-[#6E2E14] text-xs"
              >
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="login" className="block text-xs font-semibold text-[#202B28] mb-1.5">
                Email atau Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#7B8984] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  id="login"
                  name="login"
                  autoComplete="username"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-white border border-[#CFC9BA] rounded-lg text-[13px] text-[#202B28] placeholder:text-[#7B8984] focus:outline-none focus:border-[#1F4D3A]"
                  placeholder="admin atau admin@example.com"
                  required
                  disabled={isLoading}
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-[#202B28] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#7B8984] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? "text" : "password"}
                  id="password"
                  name="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-10 py-2.5 bg-white border border-[#CFC9BA] rounded-lg text-[13px] text-[#202B28] placeholder:text-[#7B8984] focus:outline-none focus:border-[#1F4D3A]"
                  placeholder="Masukkan password"
                  required
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#7B8984] hover:text-[#202B28]"
                  disabled={isLoading}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full min-h-[42px] bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] py-2.5 px-4 rounded-lg font-semibold text-sm transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memverifikasi...</span>
                </>
              ) : (
                <span>Masuk ke Ruang Kerja</span>
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}
