import { useState, useEffect } from "react"
import { updateUserPreferences, getPermissionsCatalog } from "../services/api"
import {
  SELA_THEMES,
  DEFAULT_USER_PREFERENCES,
  applyUserPreferences,
} from "../utils/userPreferences"
import {
  SlidersHorizontal,
  Palette,
  Layout,
  Bell,
  ShieldCheck,
  Check,
  Save,
  RotateCcw,
  Loader2,
  CheckCircle2,
  Lock,
} from "lucide-react"

export default function SettingsPage({ currentUser, onPreferencesSaved }) {
  const [prefs, setPrefs] = useState(() => ({
    ...DEFAULT_USER_PREFERENCES,
    ...(currentUser?.preferences || {}),
  }))
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState("")
  const [errorMsg, setErrorMsg] = useState("")
  const [permGroups, setPermGroups] = useState([])

  useEffect(() => {
    if (currentUser?.preferences) {
      setPrefs({ ...DEFAULT_USER_PREFERENCES, ...currentUser.preferences })
    }
  }, [currentUser?.preferences])

  useEffect(() => {
    getPermissionsCatalog()
      .then((res) => setPermGroups(res.data.groups || []))
      .catch(() => {})
  }, [])

  const updateField = (key, value) => {
    const next = { ...prefs, [key]: value }
    setPrefs(next)
    // Preview langsung secara instan tanpa menunggu simpan
    applyUserPreferences(next)
  }

  const handleSave = async () => {
    setSaving(true)
    setErrorMsg("")
    setFeedback("")
    try {
      const res = await updateUserPreferences(prefs)
      const saved = res.data.preferences || prefs
      applyUserPreferences(saved)
      setFeedback(res.data.message || "Pengaturan berhasil disimpan.")
      if (onPreferencesSaved) onPreferencesSaved(saved)
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Gagal menyimpan pengaturan.")
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    const def = { ...DEFAULT_USER_PREFERENCES }
    setPrefs(def)
    applyUserPreferences(def)
    setSaving(true)
    setErrorMsg("")
    try {
      const res = await updateUserPreferences(def)
      setFeedback("Pengaturan dikembalikan ke standar khas Sela.")
      if (onPreferencesSaved) onPreferencesSaved(res.data.preferences || def)
    } catch {
      setErrorMsg("Gagal mereset pengaturan.")
    } finally {
      setSaving(false)
    }
  }

  const myPerms = currentUser?.permissions || {}

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="pb-4 border-b border-[#E5E1D6] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal className="w-5 h-5 text-[#1F4D3A]" />
          <div>
            <h1 className="text-xl font-semibold text-[#202B28] tracking-tight">Pengaturan Ruang Kerja</h1>
            <p className="text-xs text-[#5A6863]">
              Sesuaikan tema warna tampilan, kenyamanan baca, perilaku beranda, dan preferensi kerja pribadi Anda.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleReset}
            className="px-3 py-2 rounded-lg border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] text-xs font-medium text-[#202B28] inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Standar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-4 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Simpan Pengaturan
          </button>
        </div>
      </div>

      {feedback && (
        <div className="px-3.5 py-2.5 rounded-lg bg-[#E6F0EA] border border-[#A7C4B2] text-[#1F4D3A] text-xs font-medium flex justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback("")} className="font-bold">×</button>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="px-3.5 py-2.5 rounded-lg bg-[#fdecec] border border-[#f5c2c2] text-[#b42318] text-xs flex justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg("")} className="font-bold">×</button>
        </div>
      )}

      {/* 1. Pemilihan Tema Warna Tampilan */}
      <section className="bg-white border border-[#E5E1D6] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-[#1F4D3A]" />
          <div>
            <h2 className="text-sm font-semibold text-[#202B28]">Tema Tampilan & Palet Warna</h2>
            <p className="text-xs text-[#5A6863]">
              Pilih nuansa warna yang paling nyaman di mata Anda. Perubahan langsung diterapkan di seluruh tampilan.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {SELA_THEMES.map((t) => {
            const active = prefs.theme === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => updateField("theme", t.id)}
                className={`relative text-left p-3.5 rounded-xl border transition-all ${
                  active
                    ? "border-[#1F4D3A] ring-2 ring-[#1F4D3A]/20 bg-[#FAF9F5]"
                    : "border-[#E5E1D6] bg-white hover:border-[#CFC9BA]"
                }`}
              >
                {/* Mini Preview Strip */}
                <div className="flex h-12 rounded-lg overflow-hidden border border-black/10 mb-3">
                  <div className="w-1/3 flex flex-col justify-between p-1.5" style={{ backgroundColor: t.primary }}>
                    <span className="w-6 h-1.5 rounded-full bg-white/80" />
                    <span className="w-8 h-1.5 rounded-full" style={{ backgroundColor: t.accent }} />
                  </div>
                  <div className="flex-1 p-2 flex flex-col justify-between" style={{ backgroundColor: t.bg }}>
                    <div className="flex items-center justify-between">
                      <span className="w-12 h-2 rounded bg-black/15" />
                      <span className="w-4 h-4 rounded-full" style={{ backgroundColor: t.primary }} />
                    </div>
                    <div className="flex gap-1.5">
                      <span className="h-2.5 flex-1 rounded bg-white border border-black/5" />
                      <span className="h-2.5 w-6 rounded" style={{ backgroundColor: t.warm }} />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#202B28]">{t.name}</p>
                    <p className="text-[11px] text-[#5A6863]">{t.subtitle}</p>
                  </div>
                  {active && (
                    <span className="w-5 h-5 rounded-full bg-[#1F4D3A] text-white flex items-center justify-center flex-shrink-0">
                      <Check className="w-3 h-3" strokeWidth={3} />
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* 2. Tata Letak & Kenyamanan Kerja */}
      <section className="bg-white border border-[#E5E1D6] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Layout className="w-4 h-4 text-[#1F4D3A]" />
          <div>
            <h2 className="text-sm font-semibold text-[#202B28]">Tata Letak & Kenyamanan Kerja</h2>
            <p className="text-xs text-[#5A6863]">Atur halaman awal saat masuk, kepadatan tabel, dan ukuran teks.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="pref-start" className="block text-xs font-semibold text-[#202B28] mb-1">
              Halaman Awal Saat Login
            </label>
            <select
              id="pref-start"
              value={prefs.start_page}
              onChange={(e) => updateField("start_page", e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
            >
              <option value="home">Beranda Personal (Ringkasan Hari Ini)</option>
              <option value="myTasks">Tugas Saya</option>
              <option value="allTasks">Semua Tugas</option>
              <option value="tools">Tools & Utilitas Fokus</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-view" className="block text-xs font-semibold text-[#202B28] mb-1">
              Tampilan Default Daftar Tugas
            </label>
            <select
              id="pref-view"
              value={prefs.default_task_view}
              onChange={(e) => updateField("default_task_view", e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
            >
              <option value="list">Daftar (Spreadsheet)</option>
              <option value="board">Papan (Kanban)</option>
              <option value="timeline">Timeline (Gantt)</option>
              <option value="calendar">Kalender</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-density" className="block text-xs font-semibold text-[#202B28] mb-1">
              Kepadatan Baris & Tabel
            </label>
            <select
              id="pref-density"
              value={prefs.density}
              onChange={(e) => updateField("density", e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
            >
              <option value="comfortable">Nyaman (Standar, lega dibaca)</option>
              <option value="compact">Ringkas (Muat lebih banyak baris di layar kecil)</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-font" className="block text-xs font-semibold text-[#202B28] mb-1">
              Ukuran Teks Antarmuka
            </label>
            <select
              id="pref-font"
              value={prefs.font_size}
              onChange={(e) => updateField("font_size", e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
            >
              <option value="small">Kecil (13px)</option>
              <option value="normal">Normal (14px - Disarankan)</option>
              <option value="large">Besar (15px - Lebih jelas dibaca)</option>
            </select>
          </div>
        </div>
      </section>

      {/* 3. Produktivitas, Notifikasi & Performa */}
      <section className="bg-white border border-[#E5E1D6] rounded-xl p-5 space-y-3.5">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#1F4D3A]" />
          <div>
            <h2 className="text-sm font-semibold text-[#202B28]">Produktivitas, Notifikasi & Aksesibilitas</h2>
            <p className="text-xs text-[#5A6863]">Kontrol suara timer, pengingat tenggat, dan mode hemat animasi.</p>
          </div>
        </div>

        <div className="divide-y divide-[#EFECE3]">
          <label className="py-2.5 flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-[#202B28]">Suara Alarm Task Timer</p>
              <p className="text-[11px] text-[#5A6863]">Bunyikan nada lembut ketika sesi fokus Timebox atau Pomodoro selesai.</p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(prefs.timer_sound)}
              onChange={(e) => updateField("timer_sound", e.target.checked)}
              className="w-4 h-4 accent-[#1F4D3A]"
            />
          </label>

          <label className="py-2.5 flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-[#202B28]">Pengingat Tenggat Tugas (Kotak Masuk)</p>
              <p className="text-[11px] text-[#5A6863]">Tampilkan pengingat untuk tugas mendekati H-1 dan tugas terlambat.</p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(prefs.due_reminders)}
              onChange={(e) => updateField("due_reminders", e.target.checked)}
              className="w-4 h-4 accent-[#1F4D3A]"
            />
          </label>

          <label className="py-2.5 flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-[#202B28]">Kurangi Animasi Gerak (Mode Super Ringan)</p>
              <p className="text-[11px] text-[#5A6863]">Mematikan transisi animasi untuk laptop spesifikasi ringan atau fokus maksimal.</p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(prefs.reduce_motion)}
              onChange={(e) => updateField("reduce_motion", e.target.checked)}
              className="w-4 h-4 accent-[#1F4D3A]"
            />
          </label>

          <div className="pt-3 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#202B28]">Format Waktu</p>
              <p className="text-[11px] text-[#5A6863]">Tampilan jam pada jadwal tugas dan log aktivitas.</p>
            </div>
            <select
              aria-label="Format Waktu"
              value={prefs.time_format}
              onChange={(e) => updateField("time_format", e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#CFC9BA] bg-white text-xs text-[#202B28]"
            >
              <option value="24h">24 Jam (14:30)</option>
              <option value="12h">12 Jam (02:30 PM)</option>
            </select>
          </div>
        </div>
      </section>

      {/* 4. Ringkasan Hak Akses Akun Saya (Transparan, Read-Only) */}
      <section className="bg-white border border-[#E5E1D6] rounded-xl p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1F4D3A]" />
            <div>
              <h2 className="text-sm font-semibold text-[#202B28]">Hak Akses Akun Saya</h2>
              <p className="text-xs text-[#5A6863]">
                Daftar fitur yang aktif pada akun Anda saat ini (dikelola oleh Administrator).
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#E6F0EA] text-[#1F4D3A] text-[11px] font-semibold uppercase">
            {currentUser?.role === "admin" ? "Admin Penuh" : currentUser?.role === "semi_admin" ? "Semi Admin" : "Employee"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {permGroups.map((grp) => (
            <div key={grp.group} className="p-3 rounded-lg bg-[#FAF9F5] border border-[#EFECE3] space-y-1.5">
              <p className="text-[11px] font-bold text-[#1F4D3A] uppercase tracking-wider">{grp.label}</p>
              <div className="space-y-1">
                {grp.items.map((item) => {
                  const granted = currentUser?.role === "admin" || Boolean(myPerms[item.key])
                  return (
                    <div key={item.key} className="flex items-center gap-2 text-xs">
                      {granted ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#1F4D3A] flex-shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-[#9AA5A0] flex-shrink-0" />
                      )}
                      <span className={granted ? "text-[#202B28]" : "text-[#8B9792] line-through"}>
                        {item.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
