import { useState, useEffect, useRef, useMemo } from "react"
import { Keyboard, RotateCcw, Trophy, Target, Zap, Clock, RefreshCw } from "lucide-react"

const CORPUS = {
  id_bisnis: [
    "koordinasi tim lintas divisi membantu mempercepat penyelesaian proyek strategis perusahaan dengan standar kualitas tinggi",
    "rapat evaluasi mingguan membahas pencapaian target bulanan kendala operasional serta rencana tindak lanjut setiap bagian",
    "pengelolaan tugas yang terstruktur menciptakan ruang kerja tenang fokus jelas dan alur kolaborasi yang lebih produktif",
    "laporan keuangan bulanan harus melalui proses rekonsiliasi data verifikasi dokumen serta persetujuan manajemen tepat waktu",
    "komunikasi yang transparan antara penanggung jawab proyek dan kolaborator mengurangi risiko revisi berulang di akhir pekan",
    "pengembangan sistem internal memerlukan pengujian menyeluruh pencadangan basis data berkala serta dokumentasi teknis lengkap",
    "pelayanan pelanggan yang ramah cepat dan solutif merupakan fondasi utama dalam menjaga kepercayaan mitra bisnis jangka panjang",
    "penyusunan notulen rapat yang rapi memastikan setiap keputusan penting tercatat dengan penanggung jawab dan tenggat yang pasti",
  ],
  en_business: [
    "clear communication across teams reduces bottlenecks and helps everyone focus on meaningful work without unnecessary meetings",
    "consistent project tracking enables managers to spot delays early balance workloads fairly and deliver milestones on schedule",
    "structured documentation and clean workflows make onboarding new team members faster smoother and far more reliable",
    "weekly sprint reviews align priorities clarify blockers and turn meeting decisions directly into accountable action items",
    "sustainable productivity comes from calm focus realistic deadlines and transparent metrics rather than constant urgency",
    "reliable backup strategies strong access controls and regular audits protect critical company operations every single day",
  ],
  id_angka: [
    "Nomor invoice 2026/NPS/084 sebesar Rp 14.750.000 jatuh tempo tanggal 28 Desember 2026 pukul 17:00 WIB.",
    "Rekap kehadiran 17 karyawan bulan ini mencatat 98,5% tepat waktu, 2 izin resmi, dan 0 keterlambatan berat.",
    "Pengadaan 5 unit laptop (RAM 16GB, SSD 512GB) disetujui dengan nomor PO-4021 dan estimasi kirim 3 hari kerja.",
    "Rapat koordinasi Zoom dimulai pukul 10:00 WIB dengan agenda: 1) Aktivasi 13 akun email; 2) Migrasi Exchange Cloud.",
    "Target KPI Q4 ditetapkan minimal skor 85/100, bobot minimal 30 poin/bulan, dan tingkat revisi di bawah 10%.",
  ],
}

const HISTORY_KEY = "sela_typing_history_v1"
const SETTINGS_KEY = "sela_typing_settings_v1"

const loadHistory = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]")
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

const loadSettings = () => {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null") || {}
  } catch {
    return {}
  }
}

const buildPromptText = (category, wordTarget = 42) => {
  const pool = CORPUS[category] || CORPUS.id_bisnis
  const shuffled = [...pool].sort(() => Math.random() - 0.5)
  if (category === "id_angka") {
    return shuffled.slice(0, 3).join(" ")
  }
  const combined = shuffled.join(" ").split(/\s+/)
  return combined.slice(0, wordTarget).join(" ")
}

export default function TypingExerciseTool() {
  const initCfg = useRef(loadSettings()).current

  const [category, setCategory] = useState(initCfg.category || "id_bisnis")
  const [duration, setDuration] = useState(initCfg.duration || 30) // 15 | 30 | 60 seconds
  const [promptText, setPromptText] = useState(() => buildPromptText(initCfg.category || "id_bisnis", 48))
  const [typed, setTyped] = useState("")
  const [timeLeft, setTimeLeft] = useState(initCfg.duration || 30)
  const [status, setStatus] = useState("idle") // idle | running | finished
  const [startedAt, setStartedAt] = useState(null)
  const [history, setHistory] = useState(loadHistory)

  const inputRef = useRef(null)

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ category, duration }))
  }, [category, duration])

  const resetTest = (nextCategory = category, nextDuration = duration) => {
    setStatus("idle")
    setTyped("")
    setTimeLeft(nextDuration)
    setStartedAt(null)
    setPromptText(buildPromptText(nextCategory, nextDuration >= 60 ? 75 : 48))
    setTimeout(() => inputRef.current?.focus(), 30)
  }

  // Countdown tick
  useEffect(() => {
    if (status !== "running") return
    const id = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setStatus("finished")
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [status])

  const metrics = useMemo(() => {
    let correct = 0
    let wrong = 0
    for (let i = 0; i < typed.length; i++) {
      if (typed[i] === promptText[i]) correct++
      else wrong++
    }
    const elapsedSec =
      status === "idle"
        ? 0
        : status === "finished"
        ? Math.max(1, duration - timeLeft || duration)
        : Math.max(1, Math.round((Date.now() - (startedAt || Date.now())) / 1000))

    const wpm = elapsedSec > 0 ? Math.round((correct / 5) / (elapsedSec / 60)) : 0
    const accuracy = typed.length > 0 ? Math.round((correct / typed.length) * 100) : 100
    return { correct, wrong, wpm, accuracy, elapsedSec }
  }, [typed, promptText, status, duration, timeLeft, startedAt])

  // Record finished session once
  const savedFinishedRef = useRef(false)
  useEffect(() => {
    if (status !== "finished") {
      savedFinishedRef.current = false
      return
    }
    if (savedFinishedRef.current || typed.length < 5) return
    savedFinishedRef.current = true

    const entry = {
      id: Date.now(),
      wpm: metrics.wpm,
      accuracy: metrics.accuracy,
      wrong: metrics.wrong,
      duration,
      category,
      finishedAt: new Date().toISOString(),
    }
    setHistory((prev) => {
      const next = [entry, ...prev].slice(0, 12)
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
      return next
    })
  }, [status, typed.length, metrics, duration, category])

  const handleTypingChange = (e) => {
    if (status === "finished") return
    const val = e.target.value
    if (status === "idle" && val.length > 0) {
      setStatus("running")
      setStartedAt(Date.now())
    }
    setTyped(val)
    if (val.length >= promptText.length) {
      setStatus("finished")
    }
  }

  const bestWpm = history.reduce((max, item) => Math.max(max, item.wpm || 0), 0)

  const categoryLabels = {
    id_bisnis: "Indonesia Kantor",
    en_business: "English Bisnis",
    id_angka: "Angka & Tanda Baca",
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Main Typing Arena */}
      <section className="lg:col-span-8 bg-white border border-[#E5E1D6] rounded-xl p-6 space-y-5">
        {/* Top Mode & Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFECE3]">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "id_bisnis", label: "Indonesia Kantor" },
              { id: "en_business", label: "English Bisnis" },
              { id: "id_angka", label: "Angka & Tanda Baca" },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategory(cat.id)
                  resetTest(cat.id, duration)
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  category === cat.id
                    ? "bg-[#1F4D3A] border-[#1F4D3A] text-[#F7F5EF]"
                    : "bg-white border-[#E5E1D6] text-[#5A6863] hover:bg-[#F7F5EF]"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {[15, 30, 60].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => {
                  setDuration(sec)
                  resetTest(category, sec)
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                  duration === sec
                    ? "bg-[#A7C4B2] border-[#8FB29C] text-[#202B28]"
                    : "bg-white border-[#E5E1D6] text-[#5A6863]"
                }`}
              >
                {sec} dtk
              </button>
            ))}
          </div>
        </div>

        {/* Live Telemetry Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E1D6]">
            <span className="text-[11px] font-medium text-[#5A6863] flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-[#1F4D3A]" /> Kecepatan
            </span>
            <p className="text-2xl font-bold text-[#202B28] tabular-nums mt-0.5">{metrics.wpm} WPM</p>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E1D6]">
            <span className="text-[11px] font-medium text-[#5A6863] flex items-center gap-1">
              <Target className="w-3.5 h-3.5 text-[#7DA6F7]" /> Akurasi
            </span>
            <p className="text-2xl font-bold text-[#202B28] tabular-nums mt-0.5">{metrics.accuracy}%</p>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E1D6]">
            <span className="text-[11px] font-medium text-[#5A6863] flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#D97A4A]" /> Sisa Waktu
            </span>
            <p className="text-2xl font-bold text-[#202B28] tabular-nums mt-0.5">{timeLeft} dtk</p>
          </div>
          <div className="p-3 rounded-xl bg-[#FAF9F5] border border-[#E5E1D6]">
            <span className="text-[11px] font-medium text-[#5A6863] flex items-center gap-1">
              <Trophy className="w-3.5 h-3.5 text-[#1F4D3A]" /> Rekor Terbaik
            </span>
            <p className="text-2xl font-bold text-[#1F4D3A] tabular-nums mt-0.5">{bestWpm} WPM</p>
          </div>
        </div>

        {/* Typing Canvas Box */}
        <div
          onClick={() => inputRef.current?.focus()}
          className="relative p-5 rounded-xl bg-[#FAF9F5] border border-[#CFC9BA] focus-within:border-[#1F4D3A] cursor-text select-none"
        >
          <p className="text-[17px] leading-[1.9] tracking-wide font-medium break-words">
            {promptText.split("").map((ch, idx) => {
              let cls = "text-[#8B9893]"
              if (idx < typed.length) {
                cls =
                  typed[idx] === ch
                    ? "text-[#1F4D3A]"
                    : "text-[#B42318] bg-[#FDECEC] rounded-[2px] underline decoration-[#B42318]"
              } else if (idx === typed.length && status !== "finished") {
                cls = "text-[#202B28] bg-[#F7B896] rounded-[2px]"
              }
              return (
                <span key={idx} className={cls}>
                  {ch}
                </span>
              )
            })}
          </p>

          <textarea
            ref={inputRef}
            value={typed}
            onChange={handleTypingChange}
            disabled={status === "finished"}
            aria-label="Ketik teks latihan di sini"
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            rows={2}
            placeholder="Klik di sini dan mulai mengetik teks di atas (timer berjalan otomatis saat tombol pertama ditekan)..."
            className="mt-4 w-full px-3 py-2 rounded-lg border border-[#E5E1D6] bg-white text-sm text-[#202B28] placeholder:text-[#7B8984] focus:outline-none focus:border-[#1F4D3A] disabled:bg-[#F7F5EF]"
          />
        </div>

        {/* Finished Banner */}
        {status === "finished" && (
          <div className="p-4 rounded-xl bg-[#E6F0EA] border border-[#A7C4B2] flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-[#1F4D3A]">
                Latihan Selesai! Kecepatan {metrics.wpm} WPM · Akurasi {metrics.accuracy}%
              </p>
              <p className="text-xs text-[#202B28] mt-0.5">
                Benar: {metrics.correct} karakter · Salah: {metrics.wrong} karakter.
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetTest()}
              className="px-4 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Latihan Lagi
            </button>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#5A6863]">
            Tips: Fokus pada akurasi di atas 95% terlebih dahulu, kecepatan akan naik alami.
          </span>
          <button
            type="button"
            onClick={() => resetTest()}
            className="px-3.5 py-2 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-xs font-semibold text-[#202B28] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#1F4D3A]" /> Teks Baru / Reset
          </button>
        </div>
      </section>

      {/* Right Panel: History */}
      <aside className="lg:col-span-4 bg-white border border-[#E5E1D6] rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#202B28] flex items-center gap-1.5">
            <Keyboard className="w-4 h-4 text-[#1F4D3A]" /> Riwayat Latihan
          </h2>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem(HISTORY_KEY)
                setHistory([])
              }}
              className="text-[11px] text-[#7B8984] hover:text-[#b42318]"
            >
              Bersihkan
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-[#7B8984] py-8 text-center">
            Belum ada riwayat tes mengetik. Selesaikan 1 sesi untuk mencatat kecepatan WPM & akurasi Anda.
          </p>
        ) : (
          <ul className="divide-y divide-[#EFECE3] max-h-[380px] overflow-y-auto custom-scrollbar">
            {history.map((item) => (
              <li key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold text-[#202B28]">
                    {item.wpm} WPM <span className="font-medium text-[#1F4D3A]">({item.accuracy}%)</span>
                  </p>
                  <p className="text-[11px] text-[#7B8984]">
                    {categoryLabels[item.category] || item.category} · {item.duration} dtk
                  </p>
                </div>
                <span className="text-[11px] text-[#7B8984]">
                  {new Date(item.finishedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  )
}
