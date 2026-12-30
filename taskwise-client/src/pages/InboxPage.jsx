import { useState, useEffect, useCallback } from "react"
import { getNotifications, markNotificationRead, markAllNotificationsRead } from "../services/api"
import SelaLoader from "../components/SelaLoader"
import {
  Inbox,
  CheckCheck,
  AtSign,
  CheckCircle2,
  FolderKanban,
  MessageSquare,
  UserCheck,
  ExternalLink,
  ClipboardCheck,
  RotateCcw,
  Clock,
  AlertTriangle,
  Megaphone,
  MessageSquareWarning,
  FolderArchive,
  Vote,
} from "lucide-react"

const typeIcon = (type) => {
  switch (type) {
    case "mention":
      return <AtSign className="w-4 h-4 text-[#1F4D3A]" />
    case "announcement":
      return <Megaphone className="w-4 h-4 text-[#1F4D3A]" />
    case "complaint_new":
    case "complaint_updated":
      return <MessageSquareWarning className="w-4 h-4 text-[#9A3412]" />
    case "document_shared":
    case "document_uploaded":
      return <FolderArchive className="w-4 h-4 text-[#1F4D3A]" />
    case "poll_invited":
    case "poll_closed":
      return <Vote className="w-4 h-4 text-[#1F4D3A]" />
    case "task_completed":
      return <CheckCircle2 className="w-4 h-4 text-[#1F4D3A]" />
    case "project_added":
      return <FolderKanban className="w-4 h-4 text-[#1F4D3A]" />
    case "comment_added":
      return <MessageSquare className="w-4 h-4 text-[#5A6863]" />
    case "review_requested":
      return <ClipboardCheck className="w-4 h-4 text-[#1F4D3A]" />
    case "revision_requested":
      return <RotateCcw className="w-4 h-4 text-[#9A3412]" />
    case "deadline_soon":
      return <Clock className="w-4 h-4 text-[#6E2E14]" />
    case "task_overdue":
      return <AlertTriangle className="w-4 h-4 text-[#B42318]" />
    default:
      return <UserCheck className="w-4 h-4 text-[#6E2E14]" />
  }
}

export default function InboxPage({ onOpenTask, onNavigate, onUnreadChanged }) {
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState("all") // all | unread | mention | announcement

  const fetchInbox = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getNotifications()
      setNotifications(res.data.data || [])
      if (onUnreadChanged) onUnreadChanged(res.data.unread_count || 0)
    } catch (err) {
      console.error("Gagal memuat kotak masuk:", err)
    } finally {
      setLoading(false)
    }
  }, [onUnreadChanged])

  useEffect(() => {
    fetchInbox()
  }, [fetchInbox])

  const handleMarkRead = async (notif) => {
    if (!notif.read_at) {
      try {
        await markNotificationRead(notif.id)
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, read_at: new Date().toISOString() } : n))
        )
        const nextUnread = notifications.filter((n) => !n.read_at && n.id !== notif.id).length
        if (onUnreadChanged) onUnreadChanged(nextUnread)
      } catch (err) {
        console.error(err)
      }
    }
    if (notif.task_id && onOpenTask) {
      onOpenTask(notif.task_id)
    } else if (notif.type === "announcement" && onNavigate) {
      onNavigate("announcements")
    } else if ((notif.type === "complaint_new" || notif.type === "complaint_updated") && onNavigate) {
      onNavigate("complaints")
    } else if ((notif.type === "document_shared" || notif.type === "document_uploaded") && onNavigate) {
      onNavigate("documents")
    } else if ((notif.type === "poll_invited" || notif.type === "poll_closed") && onNavigate) {
      onNavigate("polls")
    }
  }

  const handleMarkAll = async () => {
    try {
      await markAllNotificationsRead()
      setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })))
      if (onUnreadChanged) onUnreadChanged(0)
    } catch (err) {
      console.error(err)
    }
  }

  const filtered = notifications.filter((n) => {
    if (tab === "unread") return !n.read_at
    if (tab === "mention") return n.type === "mention"
    if (tab === "announcement") return n.type === "announcement"
    return true
  })

  const unreadCount = notifications.filter((n) => !n.read_at).length
  const announcementCount = notifications.filter((n) => n.type === "announcement").length

  const formatTime = (iso) => {
    if (!iso) return ""
    const d = new Date(iso)
    return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
  }

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Header + Underline Tabs */}
      <div className="px-6 pt-5 border-b border-[#E5E1D6] bg-white">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div className="flex items-center gap-2.5">
            <Inbox className="w-5 h-5 text-[#1F4D3A]" aria-hidden="true" />
            <h1 className="text-xl font-semibold text-[#202B28] tracking-tight">Kotak Masuk</h1>
            {unreadCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F7B896] text-[#202B28]">
                {unreadCount} baru
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#E5E1D6] bg-white hover:bg-[#F7F5EF] text-xs font-medium text-[#202B28]"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#1F4D3A]" />
              Tandai semua dibaca
            </button>
          )}
        </div>

        <div className="flex items-center gap-6 overflow-x-auto" role="tablist">
          {[
            { id: "all", label: "Semua Aktivitas" },
            { id: "unread", label: `Belum Dibaca (${unreadCount})` },
            { id: "announcement", label: `Pengumuman (${announcementCount})` },
            { id: "mention", label: "Mention (@)" },
          ].map((t) => {
            const active = tab === t.id
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`pb-2.5 text-[13px] font-semibold border-b-2 whitespace-nowrap transition-colors ${
                  active
                    ? "border-[#1F4D3A] text-[#1F4D3A]"
                    : "border-transparent text-[#5A6863] hover:text-[#202B28]"
                }`}
              >
                {t.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Inbox Feed */}
      <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-[#EFECE3]">
        {loading ? (
          <div className="py-16 flex items-center justify-center">
            <SelaLoader size={64} variant="light" mode="loader" label="Memuat kotak masuk..." />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-20 text-center">
            <Inbox className="w-9 h-9 text-[#CFC9BA] mx-auto mb-3" />
            <p className="text-sm font-semibold text-[#202B28]">Kotak masuk bersih</p>
            <p className="text-xs text-[#5A6863] mt-1">
              Penugasan baru, pengumuman, komentar, @mention, review, dan keluhan akan muncul di sini.
            </p>
          </div>
        ) : (
          filtered.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => handleMarkRead(n)}
              className={`w-full text-left px-6 py-4 flex items-start gap-3.5 hover:bg-[#F7F5EF] transition-colors ${
                !n.read_at ? "bg-[#F7F5EF]/80" : "bg-white"
              }`}
            >
              <div className="mt-1 flex-shrink-0 w-7 h-7 rounded-full bg-[#E6F0EA] flex items-center justify-center">
                {typeIcon(n.type)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {!n.read_at && <span className="w-2 h-2 rounded-full bg-[#1F4D3A] flex-shrink-0" />}
                    <p className="text-[13px] font-semibold text-[#202B28] truncate">{n.title}</p>
                  </div>
                  <span className="text-xs text-[#7B8984] flex-shrink-0">{formatTime(n.created_at)}</span>
                </div>
                <p className="text-[13px] text-[#5A6863] mt-1 leading-relaxed">{n.message}</p>
                {n.task_id && (
                  <span className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-[#1F4D3A]">
                    Buka detail tugas <ExternalLink className="w-3 h-3" />
                  </span>
                )}
                {n.type === "announcement" && (
                  <span className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-[#1F4D3A]">
                    Buka kalender pengumuman <ExternalLink className="w-3 h-3" />
                  </span>
                )}
                {(n.type === "complaint_new" || n.type === "complaint_updated") && (
                  <span className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-[#1F4D3A]">
                    Buka halaman keluhan <ExternalLink className="w-3 h-3" />
                  </span>
                )}
                {(n.type === "document_shared" || n.type === "document_uploaded") && (
                  <span className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-[#1F4D3A]">
                    Buka Arsip & Modul <ExternalLink className="w-3 h-3" />
                  </span>
                )}
                {(n.type === "poll_invited" || n.type === "poll_closed") && (
                  <span className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-[#1F4D3A]">
                    Buka Polling Tim <ExternalLink className="w-3 h-3" />
                  </span>
                )}
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  )
}
