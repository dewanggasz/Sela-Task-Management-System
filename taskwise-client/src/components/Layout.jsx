import { useState, useRef, useEffect } from "react"
import { SelaWordmark } from "./SelaLogo"
import { hasPermission } from "../utils/userPreferences"
import {
  Menu,
  LogOut,
  User,
  X,
  BarChart3,
  CheckCircle2,
  Inbox,
  BookOpen,
  CalendarDays,
  ShieldCheck,
  Plus,
  Search,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  PanelLeftClose,
  PanelLeftOpen,
  HelpCircle,
  Home,
  Star,
  Layers,
  Wrench,
  MessageSquareWarning,
  DatabaseBackup,
  SlidersHorizontal,
  FolderArchive,
  Vote,
} from "lucide-react"

export default function SelaLayout({
  activePage,
  setActivePage,
  selectedProjectId,
  onSelectProject,
  projects = [],
  onOpenNewProject,
  onQuickCreateTask,
  globalSearch,
  setGlobalSearch,
  unreadCount = 0,
  onLogout,
  currentUser,
  children,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [projectsExpanded, setProjectsExpanded] = useState(true)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const profileRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileMenuOpen(false)
      }
    }
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        setProfileMenuOpen(false)
        setMobileMenuOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    document.addEventListener("keydown", handleEsc)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
      document.removeEventListener("keydown", handleEsc)
    }
  }, [])

  const primaryNav = [
    { id: "home", label: "Beranda", icon: Home },
    { id: "myTasks", label: "Tugas Saya", icon: CheckCircle2 },
    { id: "allTasks", label: "Semua Tugas", icon: FolderKanban },
    { id: "inbox", label: "Kotak Masuk", icon: Inbox, badge: unreadCount },
  ]

  const canCreateTask = hasPermission(currentUser, "tasks.create")
  const canManageProjects = hasPermission(currentUser, "projects.manage")
  const canAccessTools = hasPermission(currentUser, "tools.access")
  const canViewStats = hasPermission(currentUser, "analytics.view_own") || hasPermission(currentUser, "analytics.view_all_users")
  const canViewUsers = hasPermission(currentUser, "users.view") || currentUser?.role === "admin" || currentUser?.role === "semi_admin"
  const canViewSystemAdmin =
    currentUser?.role === "admin" ||
    hasPermission(currentUser, "system.view_logs") ||
    hasPermission(currentUser, "system.manage_backups")

  const insightNav = [
    ...(canAccessTools ? [{ id: "tools", label: "Tools", icon: Wrench }] : []),
    { id: "documents", label: "Arsip & Modul", icon: FolderArchive },
    { id: "polls", label: "Polling Tim", icon: Vote },
    ...(canViewStats ? [{ id: "statistics", label: "Pelaporan & KPI", icon: BarChart3 }] : []),
    { id: "journal", label: "Jurnal Harian", icon: BookOpen },
    { id: "announcements", label: "Pengumuman", icon: CalendarDays },
    { id: "complaints", label: "Pengajuan Keluhan", icon: MessageSquareWarning },
    { id: "settings", label: "Pengaturan", icon: SlidersHorizontal },
    { id: "guide", label: "Panduan Penggunaan", icon: HelpCircle },
  ]

  const handleNavClick = (id) => {
    setActivePage(id)
    setMobileMenuOpen(false)
  }

  const handleProjectClick = (projId) => {
    onSelectProject(String(projId))
    setMobileMenuOpen(false)
  }

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-[#1F4D3A] text-[#F7F5EF] select-none">
      {/* Forest Green Brand Header with Official Sela Wordmark */}
      <div className="h-13 px-3.5 flex items-center justify-between border-b border-[#2B5E49] flex-shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick("home")}
          className="flex items-center py-1 rounded-md hover:opacity-90 transition-opacity"
          aria-label="Beranda Sela"
        >
          <SelaWordmark variant="dark-bg" className="h-6 w-auto" />
        </button>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Sembunyikan sidebar"
          className="hidden lg:flex p-1.5 rounded-md text-[#A7C4B2] hover:text-[#F7F5EF] hover:bg-[#285E48]"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Tutup menu"
          className="lg:hidden p-1.5 rounded-md text-[#A7C4B2] hover:text-[#F7F5EF] hover:bg-[#285E48]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Warm Cream + Soft Peach Quick Create Button */}
      {canCreateTask && (
        <div className="px-3 pt-3 pb-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false)
              onQuickCreateTask()
            }}
            className="w-full h-9 px-3 rounded-full bg-[#285E48] hover:bg-[#2E6B52] border border-[#3B775E] text-[13px] font-semibold text-[#F7F5EF] flex items-center gap-2.5 transition-colors"
          >
            <span className="w-5 h-5 rounded-full bg-[#F7B896] text-[#202B28] flex items-center justify-center flex-shrink-0">
              <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
            </span>
            <span>Buat Tugas</span>
          </button>
        </div>
      )}

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto sidebar-scrollbar px-2.5 py-1 space-y-4">
        <nav aria-label="Navigasi utama" className="space-y-0.5">
          {primaryNav.map((item) => {
            const Icon = item.icon
            const active = activePage === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                  active
                    ? "bg-[#2E6B52] text-[#F7F5EF]"
                    : "text-[#DCE9E1] hover:bg-[#285E48] hover:text-[#F7F5EF]"
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`w-4 h-4 flex-shrink-0 ${active ? "text-[#F7F5EF]" : "text-[#A7C4B2]"}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge > 0 && (
                  <span className="ml-2 px-1.5 py-0.5 rounded-full bg-[#F7B896] text-[#202B28] text-[11px] font-bold leading-none">
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="border-t border-[#2B5E49] pt-3 space-y-0.5">
          <p className="px-2.5 pb-1 text-[11px] font-semibold text-[#A7C4B2] uppercase tracking-wider">
            Ruang Kerja
          </p>
          {insightNav.map((item) => {
            const Icon = item.icon
            const active = activePage === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                  active
                    ? "bg-[#2E6B52] text-[#F7F5EF]"
                    : "text-[#DCE9E1] hover:bg-[#285E48] hover:text-[#F7F5EF]"
                }`}
              >
                <Icon
                  className={`w-4 h-4 flex-shrink-0 ${active ? "text-[#F7F5EF]" : "text-[#A7C4B2]"}`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </button>
            )
          })}

          {canViewUsers && (
            <button
              type="button"
              onClick={() => handleNavClick("userManagement")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                activePage === "userManagement"
                  ? "bg-[#2E6B52] text-[#F7F5EF]"
                  : "text-[#DCE9E1] hover:bg-[#285E48] hover:text-[#F7F5EF]"
              }`}
            >
              <ShieldCheck
                className={`w-4 h-4 flex-shrink-0 ${
                  activePage === "userManagement" ? "text-[#F7F5EF]" : "text-[#A7C4B2]"
                }`}
                aria-hidden="true"
              />
              <span className="truncate">Tim & Pengguna</span>
            </button>
          )}

          {canViewSystemAdmin && (
            <button
              type="button"
              onClick={() => handleNavClick("adminControl")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                activePage === "adminControl"
                  ? "bg-[#2E6B52] text-[#F7F5EF]"
                  : "text-[#DCE9E1] hover:bg-[#285E48] hover:text-[#F7F5EF]"
              }`}
            >
              <DatabaseBackup
                className={`w-4 h-4 flex-shrink-0 ${
                  activePage === "adminControl" ? "text-[#F7F5EF]" : "text-[#A7C4B2]"
                }`}
                aria-hidden="true"
              />
              <span className="truncate">Log & Backup Sistem</span>
            </button>
          )}
        </div>

        {/* Projects Section */}
        <div className="border-t border-[#2B5E49] pt-3">
          <div className="flex items-center justify-between px-2 pb-1">
            <button
              type="button"
              onClick={() => setProjectsExpanded((v) => !v)}
              className="flex items-center gap-1 text-[11px] font-semibold text-[#A7C4B2] hover:text-[#F7F5EF] uppercase tracking-wider"
            >
              {projectsExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              <span>Proyek</span>
            </button>
            {canManageProjects && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  onOpenNewProject()
                }}
                aria-label="Buat proyek baru"
                title="Buat proyek baru"
                className="p-1 rounded text-[#A7C4B2] hover:text-[#F7F5EF] hover:bg-[#285E48]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {projectsExpanded && (
            <div className="space-y-0.5 mt-0.5">
              {projects.length === 0 ? (
                <p className="px-2.5 py-2 text-xs text-[#A7C4B2]">Belum ada proyek.</p>
              ) : (
                projects.map((proj) => {
                  const active = activePage === "project" && String(selectedProjectId) === String(proj.id)
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => handleProjectClick(proj.id)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[13px] transition-colors ${
                        active
                          ? "bg-[#2E6B52] text-[#F7F5EF] font-semibold"
                          : "text-[#DCE9E1] hover:bg-[#285E48] hover:text-[#F7F5EF]"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-[4px] flex-shrink-0 ring-1 ring-white/25"
                          style={{ backgroundColor: proj.color || "#A7C4B2" }}
                        />
                        <span className="truncate">{proj.name}</span>
                        {proj.is_favorite && <Star className="w-3 h-3 text-[#F7B896] fill-[#F7B896] flex-shrink-0" />}
                        {proj.is_template && <Layers className="w-3 h-3 text-[#A7C4B2] flex-shrink-0" title="Template" />}
                      </span>
                      {((proj.active_tasks_count ?? 0) > 0) && (
                        <span
                          title={`${proj.active_tasks_count} tugas aktif`}
                          className="text-[11px] text-[#A7C4B2] flex-shrink-0"
                        >
                          {proj.active_tasks_count}
                        </span>
                      )}
                    </button>
                  )
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom User Strip */}
      <div className="p-2.5 border-t border-[#2B5E49] flex-shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick("profile")}
          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-[#285E48] text-left transition-colors"
        >
          <img
            src={currentUser?.profile_photo_url}
            alt={currentUser?.name || "User"}
            width={28}
            height={28}
            className="w-7 h-7 rounded-full object-cover flex-shrink-0 border border-[#A7C4B2]/40"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#F7F5EF] truncate">{currentUser?.name}</p>
            <p className="text-[11px] text-[#A7C4B2] truncate">@{currentUser?.username || currentUser?.email}</p>
          </div>
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F7F5EF] text-[#202B28] print:block print:h-auto print:overflow-visible">
      {sidebarOpen && (
        <aside className="hidden lg:block w-60 flex-shrink-0 h-full border-r border-[#173B2C]">
          <SidebarContent />
        </aside>
      )}

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#202B28]/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] h-full z-10 shadow-xl">
            <SidebarContent />
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden print:block print:h-auto print:overflow-visible">
        {/* Clean White Topbar */}
        <header className="h-12 bg-white border-b border-[#E5E1D6] px-3 sm:px-4 flex items-center justify-between gap-3 flex-shrink-0 z-30">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-1.5 rounded-md text-[#5A6863] hover:bg-[#F7F5EF] hover:text-[#202B28]"
            >
              <Menu className="w-5 h-5" />
            </button>
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Tampilkan sidebar"
                className="hidden lg:flex p-1.5 rounded-md text-[#5A6863] hover:bg-[#F7F5EF] hover:text-[#202B28]"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex-1 max-w-md mx-auto">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[#7B8984] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => {
                  setGlobalSearch(e.target.value)
                  if (!["myTasks", "allTasks", "project"].includes(activePage) && e.target.value.trim()) {
                    setActivePage("allTasks")
                  }
                }}
                placeholder="Cari tugas, proyek, atau deskripsi..."
                aria-label="Cari tugas"
                className="w-full h-8 pl-8 pr-7 rounded-full bg-[#F7F5EF] hover:bg-[#EFECE3] focus:bg-white border border-transparent focus:border-[#1F4D3A] text-[13px] text-[#202B28] placeholder:text-[#7B8984] focus:outline-none transition-colors"
              />
              {globalSearch && (
                <button
                  type="button"
                  onClick={() => setGlobalSearch("")}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7B8984] hover:text-[#202B28]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onQuickCreateTask}
              aria-label="Buat tugas baru"
              title="Buat tugas baru"
              className="w-7 h-7 rounded-full bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] flex items-center justify-center transition-colors flex-shrink-0"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
            </button>

            <button
              type="button"
              onClick={() => handleNavClick("inbox")}
              aria-label={`Kotak Masuk (${unreadCount} belum dibaca)`}
              className="relative p-1.5 rounded-md text-[#5A6863] hover:bg-[#F7F5EF] hover:text-[#202B28]"
            >
              <Inbox className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-[#F7B896] ring-1 ring-[#1F4D3A]/30" />
              )}
            </button>

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                aria-label="Menu akun"
                className="flex items-center gap-1 p-0.5 rounded-full hover:ring-2 hover:ring-[#A7C4B2] transition-all"
              >
                <img
                  src={currentUser?.profile_photo_url}
                  alt={currentUser?.name || "User"}
                  width={28}
                  height={28}
                  className="w-7 h-7 rounded-full object-cover border border-[#E5E1D6]"
                />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-[#E5E1D6] py-1 z-50">
                  <div className="px-3.5 py-2.5 border-b border-[#E5E1D6]">
                    <p className="text-[13px] font-semibold text-[#202B28] truncate">{currentUser?.name}</p>
                    <p className="text-[11px] text-[#5A6863] truncate">{currentUser?.email}</p>
                  </div>
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        setActivePage("profile")
                      }}
                      className="w-full text-left flex items-center gap-2 px-3.5 py-2 text-[13px] text-[#202B28] hover:bg-[#F7F5EF]"
                    >
                      <User className="w-4 h-4 text-[#5A6863]" />
                      Profil & Avatar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        setActivePage("settings")
                      }}
                      className="w-full text-left flex items-center gap-2 px-3.5 py-2 text-[13px] text-[#202B28] hover:bg-[#F7F5EF]"
                    >
                      <SlidersHorizontal className="w-4 h-4 text-[#5A6863]" />
                      Pengaturan & Tema
                    </button>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="w-full text-left flex items-center gap-2 px-3.5 py-2 text-[13px] text-[#9A3412] hover:bg-[#FDF0E8]"
                    >
                      <LogOut className="w-4 h-4 text-[#9A3412]" />
                      Keluar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto custom-scrollbar bg-[#F7F5EF] print:overflow-visible print:h-auto print:bg-white">
          {children}
        </main>
      </div>
    </div>
  )
}
