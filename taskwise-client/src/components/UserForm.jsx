import React, { useState, useEffect } from "react"
import Modal from "./Modal"

const Field = ({ label, name, type = "text", value, onChange, placeholder, error, required = false }) => (
  <div>
    <label htmlFor={name} className="block text-xs font-medium text-[#1e1f21] mb-1">
      {label}
    </label>
    <input
      type={type}
      name={name}
      id={name}
      value={value}
      onChange={onChange}
      required={required}
      placeholder={placeholder}
      className={`w-full px-3 py-2 rounded-lg border bg-white text-[13px] text-[#1e1f21] placeholder:text-[#8b8c8e] focus:outline-none focus:border-[#1e1f21] ${
        error ? "border-[#f06a6a]" : "border-[#cfcbca]"
      }`}
    />
    {error && <p className="mt-1 text-[11px] text-[#b42318]">{Array.isArray(error) ? error[0] : error}</p>}
  </div>
)

export default function UserForm({ isOpen, onClose, onSubmit, initialData, currentUser }) {
  const [formData, setFormData] = useState({
    name: "",
    username: "",
    email: "",
    role: "employee",
    jabatan: "",
    division: "",
    password: "",
    password_confirmation: "",
  })
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)

  const isEditing = !!initialData
  const isFullAdmin = currentUser?.role === "admin"

  useEffect(() => {
    if (isOpen) {
      setFormData({
        name: initialData?.name || "",
        username: initialData?.username || "",
        email: initialData?.email || "",
        role: initialData?.role || "employee",
        jabatan: initialData?.jabatan || "",
        division: initialData?.division || "",
        password: "",
        password_confirmation: "",
      })
      setErrors({})
    }
  }, [initialData, isOpen])

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (formData.password && formData.password !== formData.password_confirmation) {
      setErrors({ password_confirmation: ["Konfirmasi password tidak cocok."] })
      return
    }
    setSubmitting(true)
    setErrors({})
    try {
      await onSubmit(formData)
      onClose()
    } catch (error) {
      if (error.response?.data?.errors) {
        setErrors(error.response.data.errors)
      } else {
        setErrors({ general: [error.response?.data?.message || "Gagal menyimpan pengguna."] })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? "Edit Pengguna" : "Tambah Pengguna Baru"}
      subtitle="Pengguna dapat masuk menggunakan username atau alamat email."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errors.general && (
          <div className="p-2.5 rounded-lg bg-[#fdecec] border border-[#f5c2c2] text-xs text-[#b42318]">
            {errors.general[0]}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="Nama Lengkap" name="name" value={formData.name} onChange={handleChange} placeholder="Budi Santoso" error={errors.name} required />
          <Field label="Username (opsional)" name="username" value={formData.username} onChange={handleChange} placeholder="budi_santoso" error={errors.username} />
        </div>

        <Field label="Alamat Email" name="email" type="email" value={formData.email} onChange={handleChange} placeholder="budi@perusahaan.com" error={errors.email} required />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label htmlFor="role" className="block text-xs font-medium text-[#1e1f21] mb-1">
              Peran
            </label>
            <select
              id="role"
              name="role"
              value={formData.role}
              onChange={handleChange}
              disabled={!isFullAdmin}
              className="w-full px-3 py-2 rounded-lg border border-[#cfcbca] bg-white text-[13px] text-[#1e1f21] disabled:bg-[#f5f3f3]"
            >
              <option value="employee">Employee</option>
              {isFullAdmin && <option value="semi_admin">Semi Admin</option>}
              {isFullAdmin && <option value="admin">Admin</option>}
            </select>
          </div>
          <Field label="Jabatan" name="jabatan" value={formData.jabatan} onChange={handleChange} placeholder="UI Designer" error={errors.jabatan} />
          <Field label="Divisi" name="division" value={formData.division} onChange={handleChange} placeholder="IT / HR / Creative" error={errors.division} />
        </div>

        <div className="border-t border-[#edeae9] pt-3.5 space-y-3">
          <div>
            <p className="text-xs font-semibold text-[#1e1f21]">Keamanan Akun</p>
            <p className="text-[11px] text-[#6d6e6f]">
              {isEditing ? "Kosongkan jika tidak ingin mengganti password." : "Minimal 8 karakter."}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field label="Password" name="password" type="password" value={formData.password} onChange={handleChange} error={errors.password} required={!isEditing} />
            <Field label="Konfirmasi Password" name="password_confirmation" type="password" value={formData.password_confirmation} onChange={handleChange} error={errors.password_confirmation} required={!isEditing || !!formData.password} />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-[#edeae9]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#cfcbca] bg-white hover:bg-[#f5f3f3] text-[#1e1f21] text-xs font-medium"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] text-xs font-semibold disabled:opacity-50"
          >
            {submitting ? "Menyimpan..." : isEditing ? "Simpan Perubahan" : "Buat Pengguna"}
          </button>
        </div>
      </form>
    </Modal>
  )
}
