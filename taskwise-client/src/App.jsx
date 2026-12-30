import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react"
import AsanaLayout from "./components/Layout"
import SelaLoader from "./components/SelaLoader"
import { getUser, logout, getProjects, getUsers, getUnreadNotificationCount } from "./services/api"
import { applyUserPreferences } from "./utils/userPreferences"

// Route-level code splitting: setiap halaman berat (Recharts, TipTap, DnD, Three.js) hanya diunduh saat dibuka
const LoginPage = lazy(() => import("./pages/LoginPage"))
const HomePage = lazy(() => import("./pages/HomePage"))
const TasksPage = lazy(() => import("./pages/TasksPage"))
const InboxPage = lazy(() => import("./pages/InboxPage"))
const StatisticsPage = lazy(() => import("./pages/StatisticsPage"))
const ProfilePage = lazy(() => import("./pages/ProfilePage"))
const UserManagementPage = lazy(() => import("./pages/UserManagementPage"))
const JournalPage = lazy(() => import("./pages/JournalPage"))
const AnnouncementPage = lazy(() => import("./pages/AnnouncementPage"))
const GuidePage = lazy(() => import("./pages/GuidePage"))
const ToolsPage = lazy(() => import("./pages/ToolsPage"))
const DocumentsPage = lazy(() => import("./pages/DocumentsPage"))
const PollsPage = lazy(() => import("./pages/PollsPage"))
const ComplaintsPage = lazy(() => import("./pages/ComplaintsPage"))
const AdminControlPage = lazy(() => import("./pages/AdminControlPage"))
const SettingsPage = lazy(() => import("./pages/SettingsPage"))
const ProjectModal = lazy(() => import("./components/ProjectModal"))

const PageFallback = () => (
  <div className="h-full min-h-[260px] flex items-center justify-center bg-[#F7F5EF]">
    <SelaLoader size={64} variant="light" mode="loader" />
  </div>
)

const getInitialPage = () => {
  const saved = localStorage.getItem("activePage")
  const valid = ["home", "myTasks", "allTasks", "project", "inbox", "tools", "documents", "polls", "statistics", "journal", "announcements", "complaints", "adminControl", "settings", "guide", "userManagement", "profile"]
  return valid.includes(saved) ? saved : "home"
}

function App() {
  const [token, setToken] = useState(localStorage.getItem("authToken"))
  const [activePage, setActivePage] = useState(getInitialPage())
  const [applyStartPageOnLoad, setApplyStartPageOnLoad] = useState(false)
  const [selectedProjectId, setSelectedProjectId] = useState(localStorage.getItem("selectedProjectId") || "")
  const [currentUser, setCurrentUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [userRefetchTrigger, setUserRefetchTrigger] = useState(0)

  const [projects, setProjects] = useState([])
  const [users, setUsers] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [globalSearch, setGlobalSearch] = useState("")
  const [pendingTaskId, setPendingTaskId] = useState(null)
  const [quickCreateCounter, setQuickCreateCounter] = useState(0)
  const [workspaceRefreshTick, setWorkspaceRefreshTick] = useState(0)

  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false)
  const [editingProject, setEditingProject] = useState(null)

  useEffect(() => {
    localStorage.setItem("activePage", activePage)
  }, [activePage])

  useEffect(() => {
    if (selectedProjectId) localStorage.setItem("selectedProjectId", selectedProjectId)
  }, [selectedProjectId])

  const clearSession = useCallback(() => {
    localStorage.removeItem("authToken")
    localStorage.removeItem("activePage")
    setToken(null)
    setCurrentUser(null)
    setProjects([])
    projectsLoadedRef.current = false
  }, [])

  const handleLogout = useCallback(async () => {
    try {
      if (localStorage.getItem("authToken")) {
        await logout()
      }
    } catch (err) {
      console.error("Logout gagal:", err)
    } finally {
      clearSession()
    }
  }, [clearSession])

  useEffect(() => {
    const onUnauthorized = () => clearSession()
    window.addEventListener("auth:unauthorized", onUnauthorized)
    return () => window.removeEventListener("auth:unauthorized", onUnauthorized)
  }, [clearSession])

  const fetchCurrentUser = useCallback(async () => {
    if (!token) {
      setAuthLoading(false)
      return
    }
    try {
      const response = await getUser()
      const userData = response.data.data
      setCurrentUser(userData)
      if (userData?.preferences) {
        applyUserPreferences(userData.preferences)
        if (applyStartPageOnLoad && userData.preferences.start_page) {
          setActivePage(userData.preferences.start_page)
          setApplyStartPageOnLoad(false)
        }
      }
    } catch {
      clearSession()
    } finally {
      setAuthLoading(false)
    }
  }, [token, clearSession])

  useEffect(() => {
    fetchCurrentUser()
  }, [token, userRefetchTrigger, fetchCurrentUser])

  const projectsLoadedRef = useRef(false)

  const fetchWorkspaceMeta = useCallback(async () => {
    if (!currentUser?.id) return
    try {
      const [pRes, uRes, nRes] = await Promise.all([getProjects(), getUsers(), getUnreadNotificationCount()])
      setProjects(pRes.data.data || [])
      setUsers(uRes.data.data || [])
      setUnreadCount(nRes.data.unread_count || 0)
      projectsLoadedRef.current = true
    } catch (err) {
      console.error("Gagal memuat workspace:", err)
    }
  }, [currentUser?.id])

  // Refresh ringan hanya untuk daftar proyek & unread badge (tanpa fetch ulang seluruh user)
  const refreshProjectsOnly = useCallback(async () => {
    if (!currentUser?.id) return
    try {
      const [pRes, nRes] = await Promise.all([getProjects(), getUnreadNotificationCount()])
      setProjects(pRes.data.data || [])
      setUnreadCount(nRes.data.unread_count || 0)
      projectsLoadedRef.current = true
    } catch (err) {
      console.error("Gagal menyegarkan proyek:", err)
    }
  }, [currentUser?.id])

  useEffect(() => {
    fetchWorkspaceMeta()
  }, [fetchWorkspaceMeta])

  useEffect(() => {
    if (workspaceRefreshTick === 0) return
    refreshProjectsOnly()
  }, [workspaceRefreshTick, refreshProjectsOnly])

  // Validasi selectedProjectId secara murni di sisi klien (tanpa menembak API setiap ganti tab sidebar)
  useEffect(() => {
    if (!projectsLoadedRef.current || activePage !== "project") return
    if (!projects.some((p) => String(p.id) === String(selectedProjectId))) {
      if (projects[0]) {
        setSelectedProjectId(String(projects[0].id))
      } else {
        setActivePage("home")
      }
    }
  }, [activePage, selectedProjectId, projects])

  // Polling ringan (< 50 byte) setiap 45 detik hanya saat tab aktif
  useEffect(() => {
    if (!currentUser) return
    const timer = setInterval(async () => {
      if (document.hidden) return
      try {
        const res = await getUnreadNotificationCount()
        setUnreadCount(res.data.unread_count || 0)
      } catch {
        // ignore transient network errors
      }
    }, 45000)
    return () => clearInterval(timer)
  }, [currentUser])

  const handleLoginSuccess = (newToken) => {
    localStorage.setItem("authToken", newToken)
    setApplyStartPageOnLoad(true)
    setToken(newToken)
    setActivePage("home")
  }

  const handleSelectProject = (projectId) => {
    setSelectedProjectId(String(projectId))
    setActivePage("project")
  }

  const handleQuickCreateTask = () => {
    if (!["myTasks", "allTasks", "project"].includes(activePage)) {
      setActivePage("myTasks")
    }
    setQuickCreateCounter((c) => c + 1)
  }

  const handleOpenTaskFromInbox = (taskId) => {
    setPendingTaskId(taskId)
    if (!["myTasks", "allTasks", "project"].includes(activePage)) {
      setActivePage("allTasks")
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F5EF]">
        <SelaLoader size={88} variant="light" mode="loader" label="Menyiapkan ruang kerja Sela..." />
      </div>
    )
  }

  if (!token || !currentUser) {
    return (
      <Suspense fallback={<PageFallback />}>
        <LoginPage onLoginSuccess={handleLoginSuccess} />
      </Suspense>
    )
  }

  const isTasksWorkspace = ["myTasks", "allTasks", "project"].includes(activePage)

  return (
    <AsanaLayout
      activePage={activePage}
      setActivePage={setActivePage}
      selectedProjectId={selectedProjectId}
      onSelectProject={handleSelectProject}
      projects={projects}
      onOpenNewProject={() => {
        setEditingProject(null)
        setIsProjectModalOpen(true)
      }}
      onQuickCreateTask={handleQuickCreateTask}
      globalSearch={globalSearch}
      setGlobalSearch={setGlobalSearch}
      unreadCount={unreadCount}
      onLogout={handleLogout}
      currentUser={currentUser}
    >
      <Suspense fallback={<PageFallback />}>
        {activePage === "home" && (
          <HomePage
            currentUser={currentUser}
            users={users}
            projects={projects}
            onSelectProject={handleSelectProject}
            onOpenNewProject={() => {
              setEditingProject(null)
              setIsProjectModalOpen(true)
            }}
            onQuickCreateTask={handleQuickCreateTask}
            onNavigate={setActivePage}
            onRefreshProjects={() => setWorkspaceRefreshTick((t) => t + 1)}
          />
        )}

        {isTasksWorkspace && (
          <TasksPage
            currentUser={currentUser}
            workspaceMode={activePage}
            projectId={activePage === "project" ? selectedProjectId : "all"}
            projects={projects}
            users={users}
            globalSearch={globalSearch}
            externalTaskId={pendingTaskId}
            onClearExternalTaskId={() => setPendingTaskId(null)}
            quickCreateCounter={quickCreateCounter}
            onEditProject={(proj) => {
              setEditingProject(proj)
              setIsProjectModalOpen(true)
            }}
            onRefreshProjects={() => setWorkspaceRefreshTick((t) => t + 1)}
          />
        )}

        {activePage === "inbox" && (
          <InboxPage
            onOpenTask={handleOpenTaskFromInbox}
            onNavigate={setActivePage}
            onUnreadChanged={setUnreadCount}
          />
        )}

        {activePage === "tools" && (
          <ToolsPage
            currentUser={currentUser}
            users={users}
            projects={projects}
            onRefreshProjects={() => setWorkspaceRefreshTick((t) => t + 1)}
          />
        )}

        {activePage === "documents" && (
          <DocumentsPage currentUser={currentUser} users={users} />
        )}

        {activePage === "polls" && (
          <PollsPage currentUser={currentUser} users={users} />
        )}

        {activePage === "statistics" && (
          <div className="p-5 sm:p-6 max-w-7xl mx-auto">
            <StatisticsPage currentUser={currentUser} />
          </div>
        )}

        {activePage === "profile" && (
          <div className="p-5 sm:p-6 max-w-4xl mx-auto">
            <ProfilePage
              currentUser={currentUser}
              onUpdateSuccess={() => setUserRefetchTrigger((c) => c + 1)}
            />
          </div>
        )}

        {activePage === "journal" && (
          <div className="p-5 sm:p-6 max-w-7xl mx-auto">
            <JournalPage currentUser={currentUser} />
          </div>
        )}

        {activePage === "userManagement" && (
          <div className="p-5 sm:p-6 max-w-7xl mx-auto">
            <UserManagementPage currentUser={currentUser} />
          </div>
        )}

        {activePage === "announcements" && (
          <div className="p-5 sm:p-6 max-w-7xl mx-auto h-full">
            <AnnouncementPage currentUser={currentUser} users={users} />
          </div>
        )}

        {activePage === "complaints" && (
          <div className="p-5 sm:p-6 max-w-6xl mx-auto">
            <ComplaintsPage currentUser={currentUser} />
          </div>
        )}

        {activePage === "adminControl" && (
          <div className="p-5 sm:p-6 max-w-7xl mx-auto">
            <AdminControlPage currentUser={currentUser} users={users} />
          </div>
        )}

        {activePage === "settings" && (
          <div className="p-5 sm:p-6 max-w-4xl mx-auto">
            <SettingsPage
              currentUser={currentUser}
              onPreferencesSaved={(savedPrefs) => {
                setCurrentUser((prev) => (prev ? { ...prev, preferences: savedPrefs } : prev))
              }}
            />
          </div>
        )}

        {activePage === "guide" && (
          <div className="p-5 sm:p-6 max-w-5xl mx-auto">
            <GuidePage />
          </div>
        )}

        {isProjectModalOpen && (
          <ProjectModal
            isOpen={isProjectModalOpen}
            onClose={() => setIsProjectModalOpen(false)}
            project={editingProject}
            projects={projects}
            users={users}
            onSaved={(wasDeleted) => {
              if (wasDeleted) setActivePage("home")
              setWorkspaceRefreshTick((t) => t + 1)
            }}
          />
        )}
      </Suspense>
    </AsanaLayout>
  )
}

export default App
