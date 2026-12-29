import React, { useState, useEffect } from "react"
import {
  uploadProfilePhoto,
  selectProfileAvatar,
  updateProfileInfo,
  updatePassword,
  resolveMediaUrl,
} from "../services/api"
import { UploadCloud, Save, KeyRound, User, Sparkles, Check, Loader2 } from "lucide-react"

const CUTE_AVATARS = [
  { id: "kucing-teh", label: "Kucing Teh" },
  { id: "panda-fokus", label: "Panda Fokus" },
  { id: "rubah-kreatif", label: "Rubah Kreatif" },
  { id: "burung-hantu", label: "Burung Hantu" },
  { id: "beruang-hangat", label: "Beruang Hangat" },
  { id: "kelinci-gesit", label: "Kelinci Gesit" },
  { id: "koala-santai", label: "Koala Santai" },
  { id: "shiba-ceria", label: "Shiba Ceria" },
  { id: "pinguin-rapi", label: "Pinguin Rapi" },
  { id: "tupai-sigap", label: "Tupai Sigap" },
  { id: "kapibara-tenang", label: "Kapibara Tenang" },
  { id: "kura-sabar", label: "Kura Sabar" },
  { id: "astronot-sela", label: "Astronot Sela" },
  { id: "robot-ramah", label: "Robot Ramah" },
  { id: "lebah-sigap", label: "Lebah Sigap" },
  { id: "kaktus-senyum", label: "Kaktus Senyum" },
]

const Feedback = ({ message }) => {
  if (!message.text) return null
  const cls =
    message.type === "success"
      ? "mb-3 text-xs p-2.5 rounded-lg bg-[#E6F0EA] border border-[#A7C4B2] text-[#1F4D3A]"
      : "mb-3 text-xs p-2.5 rounded-lg bg-[#fdecec] border border-[#f5c2c2] text-[#b42318]"
  return <p className={cls}>{message.text}</p>
}

export default function ProfilePage({ currentUser, onUpdateSuccess }) {
  const [photo, setPhoto] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(null)
  const [isUploading, setIsUploading] = useState(false)
  const [savingAvatarId, setSavingAvatarId] = useState(null)
  const [photoMessage, setPhotoMessage] = useState({ type: "", text: "" })

  const [name, setName] = useState("")
  const [username, setUsername] = useState("")
  const [isSavingInfo, setIsSavingInfo] = useState(false)
  const [infoMessage, setInfoMessage] = useState({ type: "", text: "" })

  const [passwordData, setPasswordData] = useState({
    current_password: "",
    password: "",
    password_confirmation: "",
  })
  const [isSavingPassword, setIsSavingPassword] = useState(false)
  const [passwordMessage, setPasswordMessage] = useState({ type: "", text: "" })

  useEffect(() => {
    if (currentUser) {
      setName(currentUser.name || "")
      setUsername(currentUser.username || "")
    }
  }, [currentUser])

  const activePresetId =
    typeof currentUser?.profile_photo_url === "string" && currentUser.profile_photo_url.startsWith("/avatars/")
      ? currentUser.profile_photo_url.replace("/avatars/", "").replace(".svg", "")
      : ""

  const handlePhotoChange = (e) => {
    const file = e.target.files[0]
    if (file) {
      setPhoto(file)
      setPhotoPreview(URL.createObjectURL(file))
      setPhotoMessage({ type: "", text: "" })
    }
  }

  const handleUpload = async () => {
    if (!photo) return
    setIsUploading(true)
    setPhotoMessage({ type: "", text: "" })
    try {
      await uploadProfilePhoto(photo)
      setPhotoMessage({ type: "success", text: "Foto profil berhasil diperbarui." })
      setPhoto(null)
      setPhotoPreview(null)
      onUpdateSuccess()
    } catch (err) {
      setPhotoMessage({ type: "error", text: err.response?.data?.message || "Gagal mengunggah foto (PNG/JPG/WEBP maks 2MB)." })
    } finally {
      setIsUploading(false)
    }
  }

  const handleSelectAvatar = async (avatarId) => {
    setSavingAvatarId(avatarId)
    setPhotoMessage({ type: "", text: "" })
    try {
      await selectProfileAvatar(avatarId)
      setPhoto(null)
      setPhotoPreview(null)
      setPhotoMessage({ type: "success", text: "Avatar profil berhasil diperbarui." })
      onUpdateSuccess()
    } catch (err) {
      setPhotoMessage({ type: "error", text: err.response?.data?.message || "Gagal memilih avatar." })
    } finally {
      setSavingAvatarId(null)
    }
  }

  const handleInfoSubmit = async (e) => {
    e.preventDefault()
    setIsSavingInfo(true)
    setInfoMessage({ type: "", text: "" })
    try {
      await updateProfileInfo({ name, username })
      setInfoMessage({ type: "success", text: "Informasi profil berhasil diperbarui." })
      onUpdateSuccess()
    } catch (err) {
      setInfoMessage({ type: "error", text: err.response?.data?.message || "Gagal memperbarui profil." })
    } finally {
      setIsSavingInfo(false)
    }
  }

  const handlePasswordChange = (e) => {
    setPasswordData({ ...passwordData, [e.target.name]: e.target.value })
  }

  const handlePasswordSubmit = async (e) => {
    e.preventDefault()
    setIsSavingPassword(true)
    setPasswordMessage({ type: "", text: "" })
    try {
      await updatePassword(passwordData)
      setPasswordMessage({ type: "success", text: "Password berhasil diperbarui." })
      setPasswordData({ current_password: "", password: "", password_confirmation: "" })
    } catch (err) {
      const errorMsg = err.response?.data?.errors
        ? Object.values(err.response.data.errors).flat().join(" ")
        : err.response?.data?.message || "Gagal memperbarui password."
      setPasswordMessage({ type: "error", text: errorMsg })
    } finally {
      setIsSavingPassword(false)
    }
  }

  const inputCls =
    "w-full px-3 py-2 border border-[#CFC9BA] rounded-lg bg-white text-[13px] text-[#202B28] focus:outline-none focus:border-[#1F4D3A]"

  return (
    <div className="space-y-5">
      <div className="pb-4 border-b border-[#E5E1D6] flex items-center gap-2.5">
        <User className="w-5 h-5 text-[#1F4D3A]" />
        <div>
          <h1 className="text-xl font-semibold text-[#202B28] tracking-tight">Pengaturan Profil</h1>
          <p className="text-xs text-[#5A6863]">Atur foto profil atau pilih avatar ilustrasi lucu, username login, dan password akun Anda.</p>
        </div>
      </div>

      <section className="bg-white p-5 rounded-xl border border-[#E5E1D6] space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-[#202B28] mb-3">Foto Profil & Avatar</h2>
          <Feedback message={photoMessage} />
          <div className="flex flex-wrap items-center gap-4">
            <img
              src={photoPreview || resolveMediaUrl(currentUser.profile_photo_url)}
              alt="Foto Profil"
              width={64}
              height={64}
              className="h-16 w-16 rounded-full object-cover border-2 border-[#A7C4B2] bg-[#F7F5EF]"
            />
            <input type="file" id="photo-upload" className="hidden" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoChange} />
            <label
              htmlFor="photo-upload"
              className="px-3.5 py-2 border border-[#CFC9BA] bg-white hover:bg-[#F7F5EF] rounded-lg text-xs font-medium text-[#202B28]"
            >
              Unggah Foto Sendiri
            </label>
            {photo && (
              <button
                type="button"
                onClick={handleUpload}
                disabled={isUploading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] rounded-lg text-xs font-medium disabled:opacity-50"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                {isUploading ? "Mengunggah..." : "Simpan Foto"}
              </button>
            )}
          </div>
        </div>

        {/* Cute Avatar Presets */}
        <div className="pt-4 border-t border-[#EFECE3]">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-xs font-semibold text-[#202B28] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#D97A4A]" /> Pilih Avatar Lucu Sela
              </h3>
              <p className="text-[11px] text-[#5A6863] mt-0.5">Klik salah satu karakter ilustrasi untuk langsung dipasang sebagai foto profil Anda.</p>
            </div>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
            {CUTE_AVATARS.map((av) => {
              const selected = activePresetId === av.id
              const busy = savingAvatarId === av.id
              return (
                <button
                  key={av.id}
                  type="button"
                  disabled={savingAvatarId !== null}
                  onClick={() => handleSelectAvatar(av.id)}
                  title={av.label}
                  aria-label={`Pilih avatar ${av.label}`}
                  className={`group relative flex flex-col items-center p-2 rounded-xl border transition-all ${
                    selected
                      ? "border-[#1F4D3A] bg-[#E6F0EA] ring-1 ring-[#1F4D3A]"
                      : "border-[#E5E1D6] bg-[#FAF9F5] hover:border-[#A7C4B2] hover:bg-white"
                  }`}
                >
                  <div className="relative w-12 h-12 rounded-full overflow-hidden">
                    <img
                      src={`/avatars/${av.id}.svg`}
                      alt={av.label}
                      width={48}
                      height={48}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                    {busy && (
                      <div className="absolute inset-0 bg-white/75 flex items-center justify-center">
                        <Loader2 className="w-4 h-4 animate-spin text-[#1F4D3A]" />
                      </div>
                    )}
                  </div>
                  <span className="mt-1.5 text-[10px] font-medium text-[#202B28] truncate w-full text-center">
                    {av.label}
                  </span>
                  {selected && (
                    <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#1F4D3A] text-white flex items-center justify-center">
                      <Check className="w-2.5 h-2.5" strokeWidth={3} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <section className="bg-white p-5 rounded-xl border border-[#E5E1D6]">
        <h2 className="text-sm font-semibold text-[#202B28] mb-3">Informasi Akun</h2>
        <form onSubmit={handleInfoSubmit} className="space-y-3.5 max-w-md">
          <Feedback message={infoMessage} />
          <div>
            <label htmlFor="p-name" className="block text-xs font-medium text-[#202B28] mb-1">
              Nama Lengkap
            </label>
            <input id="p-name" type="text" value={name} onChange={(e) => setName(e.target.value)} required className={inputCls} />
          </div>
          <div>
            <label htmlFor="p-username" className="block text-xs font-medium text-[#202B28] mb-1">
              Username (untuk login)
            </label>
            <input
              id="p-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Contoh: rizal"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="p-email" className="block text-xs font-medium text-[#202B28] mb-1">
              Alamat Email
            </label>
            <input
              id="p-email"
              type="email"
              value={currentUser.email}
              disabled
              className="w-full px-3 py-2 border border-[#E5E1D6] rounded-lg bg-[#F7F5EF] text-[13px] text-[#5A6863]"
            />
          </div>
          <button
            type="submit"
            disabled={isSavingInfo}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] rounded-lg text-xs font-medium disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {isSavingInfo ? "Menyimpan..." : "Simpan Perubahan"}
          </button>
        </form>
      </section>

      <section className="bg-white p-5 rounded-xl border border-[#E5E1D6]">
        <h2 className="text-sm font-semibold text-[#202B28] mb-3">Ubah Password</h2>
        <form onSubmit={handlePasswordSubmit} className="space-y-3.5 max-w-md">
          <Feedback message={passwordMessage} />
          <div>
            <label htmlFor="pw-curr" className="block text-xs font-medium text-[#202B28] mb-1">
              Password Saat Ini
            </label>
            <input
              id="pw-curr"
              type="password"
              name="current_password"
              value={passwordData.current_password}
              onChange={handlePasswordChange}
              required
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="pw-new" className="block text-xs font-medium text-[#202B28] mb-1">
              Password Baru
            </label>
            <input
              id="pw-new"
              type="password"
              name="password"
              value={passwordData.password}
              onChange={handlePasswordChange}
              required
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="pw-conf" className="block text-xs font-medium text-[#202B28] mb-1">
              Konfirmasi Password Baru
            </label>
            <input
              id="pw-conf"
              type="password"
              name="password_confirmation"
              value={passwordData.password_confirmation}
              onChange={handlePasswordChange}
              required
              className={inputCls}
            />
          </div>
          <button
            type="submit"
            disabled={isSavingPassword}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] rounded-lg text-xs font-medium disabled:opacity-50"
          >
            <KeyRound className="w-3.5 h-3.5" />
            {isSavingPassword ? "Menyimpan..." : "Ubah Password"}
          </button>
        </form>
      </section>
    </div>
  )
}
