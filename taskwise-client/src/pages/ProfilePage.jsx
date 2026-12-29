import React, { useState, useEffect } from "react"
import { uploadProfilePhoto, updateProfileInfo, updatePassword, resolveMediaUrl } from "../services/api"
import { UploadCloud, Save, KeyRound, User } from "lucide-react"

const Feedback = ({ message }) => {
  if (!message.text) return null
  const cls =
    message.type === "success"
      ? "mb-3 text-xs p-2.5 rounded-lg bg-[#e7f7ef] border border-[#b7e4ce] text-[#17724a]"
      : "mb-3 text-xs p-2.5 rounded-lg bg-[#fdecec] border border-[#f5c2c2] text-[#b42318]"
  return <p className={cls}>{message.text}</p>
}

export default function ProfilePage({ currentUser, onUpdateSuccess }) {
  const [photo, setPhoto] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(null)
  const [isUploading, setIsUploading] = useState(false)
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

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      setPhotoMessage({ type: "error", text: "Ukuran file maksimal 2MB." })
      return
    }
    setPhoto(file)
    const reader = new FileReader()
    reader.onloadend = () => setPhotoPreview(reader.result)
    reader.readAsDataURL(file)
  }

  const handleUpload = async () => {
    if (!photo) return
    setIsUploading(true)
    setPhotoMessage({ type: "", text: "" })
    try {
      await uploadProfilePhoto(photo)
      setPhotoMessage({ type: "success", text: "Foto profil diperbarui." })
      onUpdateSuccess()
      setPhoto(null)
      setPhotoPreview(null)
    } catch {
      setPhotoMessage({ type: "error", text: "Gagal mengunggah foto." })
    } finally {
      setIsUploading(false)
    }
  }

  const handleInfoSubmit = async (e) => {
    e.preventDefault()
    setIsSavingInfo(true)
    setInfoMessage({ type: "", text: "" })
    try {
      await updateProfileInfo({ name: name.trim(), username: username.trim() || null })
      setInfoMessage({ type: "success", text: "Profil berhasil disimpan." })
      onUpdateSuccess()
    } catch (error) {
      setInfoMessage({
        type: "error",
        text: error.response?.data?.errors?.username?.[0] || error.response?.data?.message || "Gagal memperbarui profil.",
      })
    } finally {
      setIsSavingInfo(false)
    }
  }

  const handlePasswordSubmit = async (e) => {
    e.preventDefault()
    if (passwordData.password !== passwordData.password_confirmation) {
      setPasswordMessage({ type: "error", text: "Konfirmasi password baru tidak cocok." })
      return
    }
    setIsSavingPassword(true)
    setPasswordMessage({ type: "", text: "" })
    try {
      await updatePassword(passwordData)
      setPasswordMessage({ type: "success", text: "Password berhasil diperbarui." })
      setPasswordData({ current_password: "", password: "", password_confirmation: "" })
    } catch (error) {
      setPasswordMessage({ type: "error", text: error.response?.data?.message || "Gagal memperbarui password." })
    } finally {
      setIsSavingPassword(false)
    }
  }

  const inputCls =
    "w-full px-3 py-2 border border-[#cfcbca] rounded-lg bg-white text-[13px] text-[#1e1f21] focus:outline-none focus:border-[#1e1f21]"

  return (
    <div className="space-y-5">
      <div className="pb-4 border-b border-[#edeae9] flex items-center gap-2.5">
        <User className="w-5 h-5 text-[#1e1f21]" />
        <div>
          <h1 className="text-xl font-semibold text-[#1e1f21] tracking-tight">Pengaturan Profil</h1>
          <p className="text-xs text-[#6d6e6f]">Atur foto profil, username login, dan password akun Anda.</p>
        </div>
      </div>

      <section className="bg-white p-5 rounded-lg border border-[#e5e2e1]">
        <h2 className="text-sm font-semibold text-[#1e1f21] mb-3">Foto Profil</h2>
        <Feedback message={photoMessage} />
        <div className="flex flex-wrap items-center gap-4">
          <img
            src={photoPreview || resolveMediaUrl(currentUser.profile_photo_url)}
            alt="Foto Profil"
            width={64}
            height={64}
            className="h-16 w-16 rounded-full object-cover border border-[#e5e2e1]"
          />
          <input type="file" id="photo-upload" className="hidden" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoChange} />
          <label
            htmlFor="photo-upload"
            className="px-3.5 py-2 border border-[#cfcbca] bg-white hover:bg-[#f5f3f3] rounded-lg text-xs font-medium text-[#1e1f21]"
          >
            Pilih Foto Baru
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
      </section>

      <section className="bg-white p-5 rounded-lg border border-[#e5e2e1]">
        <h2 className="text-sm font-semibold text-[#1e1f21] mb-3">Informasi Akun</h2>
        <form onSubmit={handleInfoSubmit} className="space-y-3.5 max-w-md">
          <Feedback message={infoMessage} />
          <div>
            <label htmlFor="p-name" className="block text-xs font-medium text-[#1e1f21] mb-1">
              Nama Lengkap
            </label>
            <input id="p-name" type="text" value={name} onChange={(e) => setName(e.target.value)} required className={inputCls} />
          </div>
          <div>
            <label htmlFor="p-user" className="block text-xs font-medium text-[#1e1f21] mb-1">
              Username Login
            </label>
            <input id="p-user" type="text" value={username} onChange={(e) => setUsername(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="p-email" className="block text-xs font-medium text-[#1e1f21] mb-1">
              Email
            </label>
            <input id="p-email" type="email" value={currentUser.email} disabled className="w-full px-3 py-2 border border-[#edeae9] rounded-lg bg-[#f5f3f3] text-[13px] text-[#6d6e6f]" />
          </div>
          <button
            type="submit"
            disabled={isSavingInfo}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] rounded-lg text-xs font-medium disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {isSavingInfo ? "Menyimpan..." : "Simpan Profil"}
          </button>
        </form>
      </section>

      <section className="bg-white p-5 rounded-lg border border-[#e5e2e1]">
        <h2 className="text-sm font-semibold text-[#1e1f21] mb-3">Ubah Password</h2>
        <form onSubmit={handlePasswordSubmit} className="space-y-3.5 max-w-md">
          <Feedback message={passwordMessage} />
          <div>
            <label htmlFor="cur-pw" className="block text-xs font-medium text-[#1e1f21] mb-1">
              Password Saat Ini
            </label>
            <input
              id="cur-pw"
              type="password"
              value={passwordData.current_password}
              onChange={(e) => setPasswordData((p) => ({ ...p, current_password: e.target.value }))}
              required
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="new-pw" className="block text-xs font-medium text-[#1e1f21] mb-1">
              Password Baru
            </label>
            <input
              id="new-pw"
              type="password"
              value={passwordData.password}
              onChange={(e) => setPasswordData((p) => ({ ...p, password: e.target.value }))}
              required
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="conf-pw" className="block text-xs font-medium text-[#1e1f21] mb-1">
              Konfirmasi Password Baru
            </label>
            <input
              id="conf-pw"
              type="password"
              value={passwordData.password_confirmation}
              onChange={(e) => setPasswordData((p) => ({ ...p, password_confirmation: e.target.value }))}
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
            {isSavingPassword ? "Memperbarui..." : "Perbarui Password"}
          </button>
        </form>
      </section>
    </div>
  )
}
