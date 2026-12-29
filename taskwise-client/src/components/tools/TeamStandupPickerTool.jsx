import { useState, useEffect, useRef } from "react"
import { Shuffle, Play, Pause, RotateCcw, Users, Plus, CheckCircle2, Sparkles, Clock } from "lucide-react"

const fmtSec = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
const PICKER_STATE_KEY = "sela_standup_picker_state_v1"

const loadPickerState = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(PICKER_STATE_KEY) || "null")
    if (!saved || typeof saved !== "object") return null
    let left = typeof saved.speakerLeft === "number" ? saved.speakerLeft : 120
    let running = Boolean(saved.timerOn)
    if (running && saved.updatedAtMs) {
      const delta = Math.max(0, Math.floor((Date.now() - saved.updatedAtMs) / 1000))
      left = Math.max(0, left - delta)
      if (left === 0) running = false
    }
    return {
      participants: Array.isArray(saved.participants) ? saved.participants : [],
      queue: Array.isArray(saved.queue) ? saved.queue : [],
      pickedPerson: saved.pickedPerson || null,
      doneIds: Array.isArray(saved.doneIds) ? saved.doneIds : [],
      speakerLimit: saved.speakerLimit || 120,
      speakerLeft: left,
      timerOn: running,
    }
  } catch {
    return null
  }
}

export default function TeamStandupPickerTool({ users = [] }) {
  const initRef = useRef(loadPickerState())
  const init = initRef.current

  const [participants, setParticipants] = useState(init?.participants || [])
  const [customName, setCustomName] = useState("")
  const [queue, setQueue] = useState(init?.queue || [])
  const [pickedPerson, setPickedPerson] = useState(init?.pickedPerson || null)
  const [isSpinning, setIsSpinning] = useState(false)
  const [doneIds, setDoneIds] = useState(init?.doneIds || [])

  // Per-speaker timer (default 2 minutes)
  const [speakerLimit, setSpeakerLimit] = useState(init?.speakerLimit || 120)
  const [speakerLeft, setSpeakerLeft] = useState(init?.speakerLeft ?? 120)
  const [timerOn, setTimerOn] = useState(init?.timerOn || false)

  useEffect(() => {
    if (users.length > 0 && participants.length === 0) {
      setParticipants(
        users.map((u) => ({
          id: `u-${u.id}`,
          name: u.name,
          subtitle: u.jabatan || u.division || "",
          checked: true,
        }))
      )
    }
  }, [users, participants.length])

  useEffect(() => {
    if (participants.length === 0) return
    try {
      localStorage.setItem(
        PICKER_STATE_KEY,
        JSON.stringify({
          participants,
          queue,
          pickedPerson,
          doneIds,
          speakerLimit,
          speakerLeft,
          timerOn,
          updatedAtMs: Date.now(),
        })
      )
    } catch {
      // ignore
    }
  }, [participants, queue, pickedPerson, doneIds, speakerLimit, speakerLeft, timerOn])

  useEffect(() => {
    if (!timerOn) return
    const id = setInterval(() => {
      setSpeakerLeft((prev) => {
        if (prev <= 1) {
          setTimerOn(false)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [timerOn])

  const activePool = participants.filter((p) => p.checked)
  const remainingPool = activePool.filter((p) => !doneIds.includes(p.id))

  const toggleParticipant = (id) => {
    setParticipants((prev) => prev.map((p) => (p.id === id ? { ...p, checked: !p.checked } : p)))
  }

  const handleAddCustom = (e) => {
    e.preventDefault()
    if (!customName.trim()) return
    setParticipants((prev) => [
      ...prev,
      { id: `c-${Date.now()}`, name: customName.trim(), subtitle: "Opsi Tambahan", checked: true },
    ])
    setCustomName("")
  }

  const handleShuffleQueue = () => {
    const arr = [...activePool]
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    setQueue(arr)
    setDoneIds([])
    setPickedPerson(arr[0] || null)
    setSpeakerLeft(speakerLimit)
    setTimerOn(false)
  }

  const handlePickOneRandom = () => {
    const pool = remainingPool.length > 0 ? remainingPool : activePool
    if (pool.length === 0 || isSpinning) return
    setIsSpinning(true)
    setTimerOn(false)

    let ticks = 0
    const spinInterval = setInterval(() => {
      const randomCandidate = pool[Math.floor(Math.random() * pool.length)]
      setPickedPerson(randomCandidate)
      ticks++
      if (ticks >= 14) {
        clearInterval(spinInterval)
        const winner = pool[Math.floor(Math.random() * pool.length)]
        setPickedPerson(winner)
        setDoneIds((prev) => (prev.includes(winner.id) ? prev : [...prev, winner.id]))
        setSpeakerLeft(speakerLimit)
        setIsSpinning(false)
      }
    }, 75)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Participant Checklist */}
      <section className="lg:col-span-5 bg-white border border-[#E5E1D6] rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#202B28] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#1F4D3A]" />
            Peserta / Pilihan ({activePool.length})
          </h2>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setParticipants((prev) => prev.map((p) => ({ ...p, checked: true })))}
              className="text-[#1F4D3A] font-semibold hover:underline"
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => setParticipants((prev) => prev.map((p) => ({ ...p, checked: false })))}
              className="text-[#5A6863] hover:underline"
            >
              Kosongkan
            </button>
          </div>
        </div>

        <form onSubmit={handleAddCustom} className="flex gap-2">
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Tambah nama atau opsi keputusan..."
            className="flex-1 px-3 py-1.5 rounded-lg border border-[#CFC9BA] text-xs text-[#202B28]"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-lg bg-[#F7F5EF] border border-[#E5E1D6] hover:bg-[#EFECE3] text-xs font-semibold text-[#202B28] inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah
          </button>
        </form>

        <div className="divide-y divide-[#EFECE3] max-h-[380px] overflow-y-auto custom-scrollbar pr-1">
          {participants.map((p) => {
            const done = doneIds.includes(p.id)
            return (
              <label key={p.id} className="flex items-center justify-between gap-2 py-2 cursor-pointer">
                <span className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={p.checked}
                    onChange={() => toggleParticipant(p.id)}
                    className="accent-[#1F4D3A]"
                  />
                  <span className="min-w-0">
                    <span className={`block text-xs font-semibold truncate ${done ? "line-through text-[#7B8984]" : "text-[#202B28]"}`}>
                      {p.name}
                    </span>
                    {p.subtitle && <span className="block text-[11px] text-[#7B8984] truncate">{p.subtitle}</span>}
                  </span>
                </span>
                {done && <CheckCircle2 className="w-3.5 h-3.5 text-[#1F4D3A] flex-shrink-0" />}
              </label>
            )
          })}
        </div>
      </section>

      {/* Right: Picker Stage + Per-Speaker Timer + Queue */}
      <div className="lg:col-span-7 space-y-5">
        <section className="bg-white border border-[#E5E1D6] rounded-xl p-6 text-center space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F0EA] text-[#1F4D3A] text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" /> Giliran Standup & Pengacak Keputusan Adil
          </div>

          <div
            className={`py-8 px-5 rounded-xl border transition-colors ${
              isSpinning
                ? "bg-[#FDF0E8] border-[#F7B896]"
                : pickedPerson
                ? "bg-[#1F4D3A] border-[#173B2C] text-[#F7F5EF]"
                : "bg-[#F7F5EF] border-[#E5E1D6]"
            }`}
          >
            {pickedPerson ? (
              <>
                <p className={`text-xs font-medium ${isSpinning ? "text-[#6E2E14]" : "text-[#A7C4B2]"}`}>
                  {isSpinning ? "Mengacak..." : "Giliran Terpilih"}
                </p>
                <p className={`text-2xl sm:text-3xl font-bold mt-1 ${isSpinning ? "text-[#202B28]" : "text-[#F7F5EF]"}`}>
                  {pickedPerson.name}
                </p>
                {pickedPerson.subtitle && (
                  <p className={`text-xs mt-1 ${isSpinning ? "text-[#6E2E14]" : "text-[#DCE9E1]"}`}>
                    {pickedPerson.subtitle}
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-[#5A6863]">
                Klik tombol di bawah untuk mengacak urutan bicara rapat atau memilih 1 orang secara adil.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handlePickOneRandom}
              disabled={activePool.length === 0 || isSpinning}
              className="px-5 py-2.5 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <Shuffle className="w-4 h-4" />
              Pilih 1 Berikutnya ({remainingPool.length} tersisa)
            </button>
            <button
              type="button"
              onClick={handleShuffleQueue}
              disabled={activePool.length === 0}
              className="px-4 py-2.5 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-[#202B28] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              Acak Semua Urutan
            </button>
            <button
              type="button"
              onClick={() => {
                setDoneIds([])
                setPickedPerson(null)
                setQueue([])
              }}
              className="px-3.5 py-2.5 rounded-lg border border-[#E5E1D6] text-xs text-[#5A6863] hover:bg-[#F7F5EF]"
            >
              Reset Giliran
            </button>
          </div>

          {/* Built-in Per-Speaker Timer */}
          <div className="pt-4 border-t border-[#EFECE3] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#1F4D3A]" />
              <span className="text-xs font-semibold text-[#202B28]">Timer Bicara:</span>
              {[60, 120, 180, 300].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    setTimerOn(false)
                    setSpeakerLimit(sec)
                    setSpeakerLeft(sec)
                  }}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                    speakerLimit === sec
                      ? "bg-[#A7C4B2] border-[#8FB29C] text-[#202B28]"
                      : "bg-white border-[#E5E1D6] text-[#5A6863]"
                  }`}
                >
                  {sec / 60}m
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`text-lg font-bold tabular-nums ${
                  speakerLeft <= 15 ? "text-[#B42318]" : "text-[#202B28]"
                }`}
              >
                {fmtSec(speakerLeft)}
              </span>
              <button
                type="button"
                onClick={() => setTimerOn((v) => !v)}
                className="p-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF]"
                aria-label={timerOn ? "Jeda timer bicara" : "Mulai timer bicara"}
              >
                {timerOn ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerOn(false)
                  setSpeakerLeft(speakerLimit)
                }}
                className="p-2 rounded-lg border border-[#E5E1D6] hover:bg-[#F7F5EF] text-[#5A6863]"
                aria-label="Reset timer bicara"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Shuffled Order Queue */}
        {queue.length > 0 && (
          <section className="bg-white border border-[#E5E1D6] rounded-xl p-5 space-y-2.5">
            <h3 className="text-xs font-semibold text-[#5A6863] uppercase tracking-wider">
              Urutan Giliran Hasil Acak
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {queue.map((person, idx) => {
                const done = doneIds.includes(person.id)
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => {
                      setPickedPerson(person)
                      setSpeakerLeft(speakerLimit)
                      setDoneIds((prev) =>
                        prev.includes(person.id) ? prev.filter((x) => x !== person.id) : [...prev, person.id]
                      )
                    }}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left text-xs transition-colors ${
                      done
                        ? "bg-[#F7F5EF] border-[#E5E1D6] text-[#7B8984] line-through"
                        : "bg-white border-[#E5E1D6] hover:border-[#1F4D3A] text-[#202B28]"
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-[#E6F0EA] text-[#1F4D3A] font-bold flex items-center justify-center flex-shrink-0">
                      {idx + 1}
                    </span>
                    <span className="truncate font-medium">{person.name}</span>
                  </button>
                )
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
