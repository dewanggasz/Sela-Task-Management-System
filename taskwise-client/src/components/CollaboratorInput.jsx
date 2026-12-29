import React, { useState, useRef, useEffect } from "react"
import { X, Users } from "lucide-react"

export default function CollaboratorInput({ allUsers = [], collaborators = [], setCollaborators, currentUser }) {
  const [searchTerm, setSearchTerm] = useState("")
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const wrapperRef = useRef(null)

  const filteredUsers = allUsers.filter(
    (user) =>
      user.id !== currentUser?.id &&
      !collaborators.some((c) => c.user_id === user.id) &&
      (user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (user.username && user.username.toLowerCase().includes(searchTerm.toLowerCase())))
  )

  const addCollaborator = (user) => {
    setCollaborators([...collaborators, { user_id: user.id, name: user.name, permission: "view" }])
    setSearchTerm("")
    setIsDropdownOpen(false)
  }

  const removeCollaborator = (userId) => {
    setCollaborators(collaborators.filter((c) => c.user_id !== userId))
  }

  const updatePermission = (userId, permission) => {
    setCollaborators(collaborators.map((c) => (c.user_id === userId ? { ...c, permission } : c)))
  }

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsDropdownOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  return (
    <div ref={wrapperRef}>
      <label className="block text-xs font-medium text-[#1e1f21] mb-1.5 flex items-center gap-1.5">
        <Users className="w-3.5 h-3.5 text-[#6d6e6f]" aria-hidden="true" />
        Kolaborator & Izin Akses
      </label>

      {collaborators.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2 p-2 border border-[#edeae9] rounded-lg bg-[#f9f8f8]">
          {collaborators.map((collab) => (
            <div
              key={collab.user_id}
              className="bg-white border border-[#e5e2e1] text-[#1e1f21] pl-2.5 pr-1.5 py-1 rounded-full flex items-center gap-1.5 text-xs"
            >
              <span className="font-medium">{collab.name}</span>
              <select
                value={collab.permission}
                onChange={(e) => updatePermission(collab.user_id, e.target.value)}
                aria-label={`Izin untuk ${collab.name}`}
                className="bg-[#f5f3f3] border-none rounded px-1.5 py-0.5 text-[11px] text-[#6d6e6f] focus:outline-none"
              >
                <option value="view">Lihat</option>
                <option value="comment">Komentar</option>
                <option value="edit">Edit</option>
              </select>
              <button
                type="button"
                onClick={() => removeCollaborator(collab.user_id)}
                aria-label={`Hapus ${collab.name}`}
                className="p-0.5 text-[#8b8c8e] hover:text-[#1e1f21] rounded-full"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="relative">
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value)
            setIsDropdownOpen(true)
          }}
          onFocus={() => setIsDropdownOpen(true)}
          placeholder="Cari nama atau username untuk ditambahkan sebagai kolaborator..."
          className="w-full px-3 py-2 border border-[#cfcbca] rounded-lg text-[13px] text-[#1e1f21] placeholder:text-[#8b8c8e] focus:outline-none focus:border-[#1e1f21]"
        />
        {isDropdownOpen && filteredUsers.length > 0 && (
          <div className="absolute z-20 w-full mt-1 bg-white border border-[#e5e2e1] rounded-lg shadow-lg max-h-44 overflow-y-auto custom-scrollbar py-1">
            {filteredUsers.map((user) => (
              <button
                key={user.id}
                type="button"
                onClick={() => addCollaborator(user)}
                className="w-full text-left px-3 py-2 hover:bg-[#f5f3f3] text-xs flex items-center justify-between gap-2"
              >
                <span className="font-medium text-[#1e1f21]">{user.name}</span>
                {user.jabatan && <span className="text-[#8b8c8e] truncate">{user.jabatan}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
