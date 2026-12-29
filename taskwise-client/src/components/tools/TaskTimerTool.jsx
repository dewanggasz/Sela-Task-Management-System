import { useState, useEffect, useRef, useCallback } from "react"
import { getTasks, postTaskUpdate } from "../../services/api"
import { loadCachedPreferences } from "../../utils/userPreferences"
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  CheckCircle2,
  Clock,
  Coffee,
  Flame,
  Send,
  Bell,
} from "lucide-react"

const playChime = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const notes = [523.25, 659.25, 783.99] // C5 - E5 - G5 calm triad
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = "sine"
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.16)
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.16)
      gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + idx * 0.16 + 0.04)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.55)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(ctx.currentTime + idx * 0.16)
      osc.stop(ctx.currentTime + idx * 0.16 + 0.6)
    })
  } catch {
    // ignore audio restrictions
  }
}

const fmtClock = (totalSec) => {
  const s = Math.max(0, Math.floor(totalSec))
  const hrs = Math.floor(s / 3600)
  const mins = Math.floor((s % 3600) / 60)
  const secs = s % 60
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
}

const STORAGE_KEY = "sela_focus_sessions_v1"
const TIMER_STATE_KEY = "sela_task_timer_state_v1"

const loadTodaySessions = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]")
    const today = new Date().toDateString()
    return Array.isArray(raw) ? raw.filter((item) => new Date(item.finishedAt).toDateString() === today) : []
  } catch {
    return []
  }
}

const loadTimerState = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(TIMER_STATE_KEY) || "null")
    if (!saved || typeof saved !== "object") return null

    let remaining = typeof saved.remainingSec === "number" ? saved.remainingSec : 25 * 60
    let elapsed = typeof saved.elapsedSec === "number" ? saved.elapsedSec : 0
    let running = Boolean(saved.isRunning)

    // Jika timer sedang berjalan saat ter-refresh, lanjutkan hitungan akurat sesuai jam dinding!
    if (running && saved.updatedAtMs) {
      const delta = Math.max(0, Math.floor((Date.now() - saved.updatedAtMs) / 1000))
      if (saved.mode === "stopwatch") {
        elapsed = elapsed + delta
      } else {
        remaining = Math.max(0, remaining - delta)
        if (remaining === 0) running = false
      }
    }

    return {
      mode: saved.mode || "countdown",
      pomodoroPhase: saved.pomodoroPhase || "focus",
      pomodoroRounds: saved.pomodoroRounds || 0,
      durationSec: saved.durationSec || 25 * 60,
      remainingSec: remaining,
      elapsedSec: elapsed,
      customMinutes: saved.customMinutes || "25",
      isRunning: running,
      soundEnabled: saved.soundEnabled !== false,
      selectedTaskId: saved.selectedTaskId || "",
      customSessionTitle: saved.customSessionTitle || "",
    }
  } catch {
    return null
  }
}

export default function TaskTimerTool() {
  const initialRef = useRef(loadTimerState())
  const init = initialRef.current

  const [mode, setMode] = useState(init?.mode || "countdown")
  const [pomodoroPhase, setPomodoroPhase] = useState(init?.pomodoroPhase || "focus")
  const [pomodoroRounds, setPomodoroRounds] = useState(init?.pomodoroRounds || 0)

  const [durationSec, setDurationSec] = useState(init?.durationSec || 25 * 60)
  const [remainingSec, setRemainingSec] = useState(init?.remainingSec ?? 25 * 60)
  const [elapsedSec, setElapsedSec] = useState(init?.elapsedSec || 0)
  const [customMinutes, setCustomMinutes] = useState(init?.customMinutes || "25")
  const [isRunning, setIsRunning] = useState(init?.isRunning || false)
  const [soundEnabled, setSoundEnabled] = useState(() =>
    init ? init.soundEnabled : loadCachedPreferences().timer_sound !== false
  )
  const [isFullscreen, setIsFullscreen] = useState(false)

  // Sela task linking
  const [myTasks, setMyTasks] = useState([])
  const [selectedTaskId, setSelectedTaskId] = useState(init?.selectedTaskId || "")
  const [customSessionTitle, setCustomSessionTitle] = useState(init?.customSessionTitle || "")
  const [loggingTask, setLoggingTask] = useState(false)
  const [logFeedback, setLogFeedback] = useState("")
  const [sessions, setSessions] = useState(loadTodaySessions)

  // Persist timer state terus-menerus agar anti-reset saat ter-refresh
  useEffect(() => {
    try {
      localStorage.setItem(
        TIMER_STATE_KEY,
        JSON.stringify({
          mode,
          pomodoroPhase,
          pomodoroRounds,
          durationSec,
          remainingSec,
          elapsedSec,
          customMinutes,
          isRunning,
          soundEnabled,
          selectedTaskId,
          customSessionTitle,
          updatedAtMs: Date.now(),
        })
      )
    } catch {
      // ignore storage quota errors
    }
  }, [
    mode,
    pomodoroPhase,
    pomodoroRounds,
    durationSec,
    remainingSec,
    elapsedSec,
    customMinutes,
    isRunning,
    soundEnabled,
    selectedTaskId,
    customSessionTitle,
  ])

  const originalTitleRef = useRef(document.title)

  useEffect(() => {
    getTasks({ per_page: 50 })
      .then((res) => {
        const active = (res.data.data || []).filter((t) => !["completed", "cancelled"].includes(t.status))
        setMyTasks(active)
      })
      .catch(() => {})
  }, [])

  const recordSession = useCallback(
    (minutes, label) => {
      if (minutes < 1) return
      const entry = {
        id: Date.now(),
        label: label || "Sesi Fokus",
        minutes,
        taskId: selectedTaskId ? Number(selectedTaskId) : null,
        finishedAt: new Date().toISOString(),
      }
      setSessions((prev) => {
        const next = [entry, ...prev].slice(0, 20)
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        return next
      })
    },
    [selectedTaskId]
  )

  const selectedTask = myTasks.find((t) => String(t.id) === String(selectedTaskId))
  const activeLabel = selectedTask?.title || customSessionTitle.trim() || (mode === "pomodoro" ? `Pomodoro (${pomodoroPhase})` : "Sesi Fokus Sela")

  // Accurate interval tick
  useEffect(() => {
    if (!isRunning) {
      document.title = originalTitleRef.current
      return
    }

    const timer = setInterval(() => {
      if (mode === "stopwatch") {
        setElapsedSec((prev) => {
          const next = prev + 1
          document.title = `${fmtClock(next)} · Stopwatch | Sela`
          return next
        })
      } else {
        setRemainingSec((prev) => {
          if (prev <= 1) {
            setIsRunning(false)
            if (soundEnabled) playChime()
            const mins = Math.max(1, Math.round(durationSec / 60))
            if (mode === "pomodoro") {
              if (pomodoroPhase === "focus") {
                recordSession(mins, activeLabel)
                setPomodoroRounds((r) => r + 1)
              }
            } else {
              recordSession(mins, activeLabel)
            }
            document.title = "Selesai! | Sela Timer"
            return 0
          }
          const next = prev - 1
          document.title = `${fmtClock(next)} · Fokus | Sela`
          return next
        })
      }
    }, 1000)

    return () => clearInterval(timer)
  }, [isRunning, mode, soundEnabled, durationSec, pomodoroPhase, recordSession, activeLabel])

  useEffect(() => {
    return () => {
      document.title = originalTitleRef.current
    }
  }, [])

  useEffect(() => {
    if (!isFullscreen) return
    const onKey = (e) => {
      if (e.key === "Escape") setIsFullscreen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [isFullscreen])

  const switchMode = (nextMode) => {
    setIsRunning(false)
    setMode(nextMode)
    setLogFeedback("")
    if (nextMode === "pomodoro") {
      setPomodoroPhase("focus")
      setDurationSec(25 * 60)
      setRemainingSec(25 * 60)
    } else if (nextMode === "countdown") {
      const m = Math.max(1, Math.min(240, parseInt(customMinutes || "25", 10) || 25))
      setDurationSec(m * 60)
      setRemainingSec(m * 60)
    } else {
      setElapsedSec(0)
    }
  }

  const applyPreset = (minutes) => {
    setIsRunning(false)
    setCustomMinutes(String(minutes))
    setDurationSec(minutes * 60)
    setRemainingSec(minutes * 60)
    setLogFeedback("")
  }

  const switchPomodoroPhase = (phase) => {
    setIsRunning(false)
    setPomodoroPhase(phase)
    const sec = phase === "focus" ? 25 * 60 : phase === "short" ? 5 * 60 : 15 * 60
    setDurationSec(sec)
    setRemainingSec(sec)
  }

  const handleReset = () => {
    setIsRunning(false)
    if (mode === "stopwatch") {
      setElapsedSec(0)
    } else {
      setRemainingSec(durationSec)
    }
    setLogFeedback("")
  }

  const handleLogToTask = async () => {
    if (!selectedTaskId) return
    const workedSec = mode === "stopwatch" ? elapsedSec : Math.max(0, durationSec - remainingSec)
    const mins = Math.max(1, Math.round(workedSec / 60))
    setLoggingTask(true)
    setLogFeedback("")
    try {
      await postTaskUpdate(Number(selectedTaskId), {
        message: `Menyelesaikan sesi fokus Task Timer selama ${mins} menit.`,
      })
      recordSession(mins, selectedTask?.title || "Tugas Sela")
      setLogFeedback(`Durasi ${mins} menit berhasil dicatat ke riwayat aktivitas tugas.`)
    } catch {
      setLogFeedback("Gagal mencatat ke tugas. Pastikan Anda memiliki izin edit pada tugas ini.")
    } finally {
      setLoggingTask(false)
    }
  }

  const progress =
    mode === "stopwatch"
      ? (elapsedSec % 60) / 60
      : durationSec > 0
      ? (durationSec - remainingSec) / durationSec
      : 0

  const radius = 112
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference * (1 - progress)
  const displayClock = mode === "stopwatch" ? fmtClock(elapsedSec) : fmtClock(remainingSec)
  const totalFocusedMinutes = sessions.reduce((acc, s) => acc + (s.minutes || 0), 0)

  const TimerDial = ({ dark = false }) => (
    <div className="relative inline-flex items-center justify-center">
      <svg width={dark ? 290 : 256} height={dark ? 290 : 256} viewBox="0 0 260 260" className="-rotate-90">
        <circle
          cx="130"
          cy="130"
          r={radius}
          fill="none"
          stroke={dark ? "rgba(167,196,178,0.22)" : "#EFECE3"}
          strokeWidth="10"
        />
        <circle
          cx="130"
          cy="130"
          r={radius}
          fill="none"
          stroke={
            dark
              ? "#F7B896"
              : mode === "pomodoro" && pomodoroPhase !== "focus"
              ? "#7DA6F7"
              : "#1F4D3A"
          }
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-300"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
        <span className={`text-[11px] font-semibold uppercase tracking-wider ${dark ? "text-[#A7C4B2]" : "text-[#5A6863]"}`}>
          {mode === "stopwatch"
            ? "Stopwatch"
            : mode === "pomodoro"
            ? pomodoroPhase === "focus"
              ? "Fokus Pomodoro"
              : pomodoroPhase === "short"
              ? "Istirahat Singkat"
              : "Istirahat Panjang"
            : "Timebox Tugas"}
        </span>
        <span
          className={`font-semibold tabular-nums tracking-tight mt-1 ${
            dark ? "text-6xl text-[#F7F5EF]" : "text-5xl text-[#202B28]"
          }`}
        >
          {displayClock}
        </span>
        <span className={`text-xs mt-2 truncate max-w-[190px] ${dark ? "text-[#DCE9E1]" : "text-[#5A6863]"}`}>
          {activeLabel}
        </span>
      </div>
    </div>
  )

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main Timer Studio */}
        <section className="lg:col-span-8 bg-white border border-[#E5E1D6] rounded-xl p-6 flex flex-col items-center">
          {/* Mode Switcher */}
          <div className="w-full flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFECE3]">
            <div className="inline-flex bg-[#F7F5EF] p-1 rounded-lg border border-[#E5E1D6]">
              {[
                { id: "countdown", label: "Timebox", icon: Clock },
                { id: "pomodoro", label: "Pomodoro", icon: Coffee },
                { id: "stopwatch", label: "Stopwatch", icon: Flame },
              ].map((m) => {
                const Icon = m.icon
                const active = mode === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => switchMode(m.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                      active ? "bg-[#1F4D3A] text-[#F7F5EF]" : "text-[#5A6863] hover:text-[#202B28]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {m.label}
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={playChime}
                title="Tes suara lonceng"
                className="p-2 rounded-lg border border-[#E5E1D6] hover:bg-[#F7F5EF] text-[#5A6863]"
                aria-label="Tes suara lonceng"
              >
                <Bell className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSoundEnabled((v) => !v)}
                title={soundEnabled ? "Matikan suara" : "Aktifkan suara"}
                aria-label={soundEnabled ? "Matikan suara" : "Aktifkan suara"}
                className="p-2 rounded-lg border border-[#E5E1D6] hover:bg-[#F7F5EF] text-[#5A6863]"
              >
                {soundEnabled ? <Volume2 className="w-4 h-4 text-[#1F4D3A]" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreen(true)}
                title="Mode Fokus Layar Penuh"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E1D6] hover:bg-[#F7F5EF] text-xs font-semibold text-[#202B28]"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#1F4D3A]" />
                Layar Penuh
              </button>
            </div>
          </div>

          {/* Presets / Pomodoro Sub-tabs */}
          {mode === "countdown" && (
            <div className="flex flex-wrap items-center justify-center gap-2 mt-5">
              {[5, 15, 25, 45, 60].map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => applyPreset(min)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                    durationSec === min * 60
                      ? "bg-[#A7C4B2] border-[#8FB29C] text-[#202B28]"
                      : "bg-white border-[#E5E1D6] text-[#5A6863] hover:bg-[#F7F5EF]"
                  }`}
                >
                  {min} mnt
                </button>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const m = Math.max(1, Math.min(240, parseInt(customMinutes || "25", 10) || 25))
                  applyPreset(m)
                }}
                className="inline-flex items-center gap-1 ml-1"
              >
                <input
                  type="number"
                  min="1"
                  max="240"
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  aria-label="Durasi custom dalam menit"
                  className="w-16 px-2 py-1 rounded-lg border border-[#CFC9BA] text-xs text-center text-[#202B28]"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-lg bg-[#F7F5EF] border border-[#E5E1D6] hover:bg-[#EFECE3] text-xs font-semibold text-[#202B28]"
                >
                  Atur
                </button>
              </form>
            </div>
          )}

          {mode === "pomodoro" && (
            <div className="flex flex-wrap items-center justify-center gap-2 mt-5">
              {[
                { id: "focus", label: "Fokus 25 mnt" },
                { id: "short", label: "Istirahat 5 mnt" },
                { id: "long", label: "Istirahat Panjang 15 mnt" },
              ].map((ph) => (
                <button
                  key={ph.id}
                  type="button"
                  onClick={() => switchPomodoroPhase(ph.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                    pomodoroPhase === ph.id
                      ? "bg-[#A7C4B2] border-[#8FB29C] text-[#202B28]"
                      : "bg-white border-[#E5E1D6] text-[#5A6863] hover:bg-[#F7F5EF]"
                  }`}
                >
                  {ph.label}
                </button>
              ))}
              <span className="text-xs font-semibold text-[#1F4D3A] ml-2">Putaran: {pomodoroRounds}</span>
            </div>
          )}

          {/* Circular Visual Clock */}
          <div className="my-6">
            <TimerDial dark={false} />
          </div>

          {/* Primary Play / Pause / Reset Controls */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsRunning((r) => !r)}
              className="px-7 py-2.5 rounded-full bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {isRunning ? "Jeda" : "Mulai Fokus"}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2.5 rounded-full border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-[#202B28] text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" /> Reset
            </button>
          </div>
        </section>

        {/* Right Panel: Link to Sela Task + Today's Focus Log */}
        <div className="lg:col-span-4 space-y-5">
          <section className="bg-white border border-[#E5E1D6] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#202B28]">Tautkan ke Tugas Sela</h2>
            <p className="text-xs text-[#5A6863]">
              Pilih tugas yang sedang Anda kerjakan agar durasi fokus dapat dicatat ke riwayat aktivitas tugas.
            </p>

            <select
              aria-label="Pilih tugas Sela"
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
            >
              <option value="">Tanpa tautan tugas (fokus bebas)</option>
              {myTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>

            {!selectedTaskId && (
              <input
                type="text"
                value={customSessionTitle}
                onChange={(e) => setCustomSessionTitle(e.target.value)}
                placeholder="Nama aktivitas fokus (opsional)..."
                className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
              />
            )}

            {selectedTaskId && (
              <button
                type="button"
                onClick={handleLogToTask}
                disabled={loggingTask}
                className="w-full px-3 py-2 rounded-lg bg-[#E6F0EA] hover:bg-[#D5E6DC] text-[#1F4D3A] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {loggingTask ? "Mencatat..." : "Catat Log Waktu ke Tugas"}
              </button>
            )}

            {logFeedback && (
              <p className="text-xs text-[#1F4D3A] bg-[#F7F5EF] border border-[#E5E1D6] rounded-lg px-3 py-2">
                {logFeedback}
              </p>
            )}
          </section>

          <section className="bg-white border border-[#E5E1D6] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#202B28]">Ringkasan Fokus Hari Ini</h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#A7C4B2] text-[#202B28]">
                {totalFocusedMinutes} mnt
              </span>
            </div>

            {sessions.length === 0 ? (
              <p className="text-xs text-[#7B8984] py-4 text-center">
                Belum ada sesi selesai hari ini. Mulai 1 sesi untuk melacak waktu fokus Anda.
              </p>
            ) : (
              <ul className="divide-y divide-[#EFECE3] max-h-56 overflow-y-auto custom-scrollbar">
                {sessions.map((s) => (
                  <li key={s.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1F4D3A] flex-shrink-0" />
                      <span className="truncate text-[#202B28] font-medium">{s.label}</span>
                    </span>
                    <span className="text-[#5A6863] flex-shrink-0 font-semibold">{s.minutes} mnt</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Distraction-Free Fullscreen Forest Green Focus Overlay */}
      {isFullscreen && (
        <div
          role="dialog"
          aria-label="Mode fokus layar penuh"
          className="fixed inset-0 z-50 bg-[#1F4D3A] text-[#F7F5EF] flex flex-col items-center justify-center p-6"
        >
          <button
            type="button"
            onClick={() => setIsFullscreen(false)}
            className="absolute top-5 right-5 px-3.5 py-2 rounded-lg bg-[#285E48] hover:bg-[#2E6B52] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Minimize2 className="w-4 h-4" /> Keluar Layar Penuh (Esc)
          </button>

          <TimerDial dark={true} />

          <div className="flex items-center gap-3 mt-8">
            <button
              type="button"
              onClick={() => setIsRunning((r) => !r)}
              className="px-8 py-3 rounded-full bg-[#F7B896] hover:bg-[#F2A67E] text-[#202B28] text-sm font-bold inline-flex items-center gap-2"
            >
              {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {isRunning ? "Jeda" : "Mulai Fokus"}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-5 py-3 rounded-full bg-[#285E48] hover:bg-[#2E6B52] text-[#F7F5EF] text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" /> Reset
            </button>
          </div>
        </div>
      )}
    </>
  )
}
