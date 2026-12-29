import { useState, useEffect } from "react"
import { getTaskComments, postTaskComment } from "../services/api"
import { Send, Loader2, AtSign } from "lucide-react"

const renderCommentText = (body) => {
  if (!body) return null
  const parts = body.split(/(@[A-Za-z0-9._-]+)/g)
  return parts.map((part, i) =>
    part.startsWith("@") ? (
      <span key={i} className="font-semibold text-[#1e1f21] bg-[#f5f3f3] px-1 rounded">
        {part}
      </span>
    ) : (
      <span key={i}>{part}</span>
    )
  )
}

const MentionInput = ({ value, onChange, users = [], placeholder, rows = 2, onMentionAdded }) => {
  const [mentionQuery, setMentionQuery] = useState(null)

  const handleTextChange = (e) => {
    const val = e.target.value
    onChange(val)
    const match = val.match(/(?:^|\s)@([A-Za-z0-9._-]*)$/)
    setMentionQuery(match ? match[1].toLowerCase() : null)
  }

  const matchedUsers =
    mentionQuery !== null
      ? users
          .filter(
            (u) =>
              u.name?.toLowerCase().includes(mentionQuery) ||
              u.username?.toLowerCase().includes(mentionQuery)
          )
          .slice(0, 5)
      : []

  const selectUser = (user) => {
    const handle = user.username || user.name.split(" ")[0]
    const replaced = value.replace(/(^|\s)@[A-Za-z0-9._-]*$/, `$1@${handle} `)
    onChange(replaced)
    setMentionQuery(null)
    if (onMentionAdded) onMentionAdded(user.id)
  }

  return (
    <div className="relative">
      <textarea
        value={value}
        onChange={handleTextChange}
        placeholder={placeholder}
        rows={rows}
        className="w-full px-3 py-2 border border-[#cfcbca] rounded-lg focus:outline-none focus:border-[#1e1f21] text-[13px] text-[#1e1f21] resize-y placeholder:text-[#8b8c8e]"
      />
      {mentionQuery !== null && matchedUsers.length > 0 && (
        <ul className="absolute left-0 bottom-full mb-1 w-64 bg-white border border-[#e5e2e1] rounded-lg shadow-lg py-1 z-30">
          {matchedUsers.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                onClick={() => selectUser(u)}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-[#f5f3f3] flex items-center gap-2"
              >
                <img src={u.profile_photo_url} alt="" width={20} height={20} className="w-5 h-5 rounded-full object-cover" />
                <span className="font-medium text-[#1e1f21] truncate">{u.name}</span>
                {u.username && <span className="text-[#8b8c8e] ml-auto">@{u.username}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const ReplyForm = ({ taskId, parentId, onCommentPosted, currentUser, users }) => {
  const [reply, setReply] = useState("")
  const [mentionedIds, setMentionedIds] = useState([])
  const [isPosting, setIsPosting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!reply.trim()) return
    setIsPosting(true)
    try {
      await postTaskComment(taskId, {
        body: reply.trim(),
        parent_id: parentId,
        mentioned_user_ids: mentionedIds,
      })
      setReply("")
      setMentionedIds([])
      onCommentPosted()
    } finally {
      setIsPosting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-start gap-2 mt-2.5 pl-6">
      <img
        src={currentUser?.profile_photo_url}
        alt=""
        width={24}
        height={24}
        className="h-6 w-6 rounded-full object-cover flex-shrink-0 border border-[#e5e2e1]"
      />
      <div className="flex-1 space-y-1.5">
        <MentionInput
          value={reply}
          onChange={setReply}
          users={users}
          rows={1}
          placeholder="Tulis balasan... ketik @ untuk mention"
          onMentionAdded={(id) => setMentionedIds((prev) => [...new Set([...prev, id])])}
        />
        <button
          type="submit"
          disabled={isPosting || !reply.trim()}
          className="px-3 py-1 bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] rounded-md text-xs font-medium disabled:opacity-40"
        >
          {isPosting ? "Mengirim..." : "Balas"}
        </button>
      </div>
    </form>
  )
}

const CommentItem = ({ comment, taskId, onCommentPosted, currentUser, canComment, users }) => {
  const [showReplyForm, setShowReplyForm] = useState(false)

  return (
    <li className="flex gap-2.5 items-start py-2.5 border-b border-[#f2efee] last:border-b-0">
      <img
        src={comment.user?.profile_photo_url}
        alt=""
        width={28}
        height={28}
        className="h-7 w-7 rounded-full object-cover flex-shrink-0 border border-[#e5e2e1]"
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="font-semibold text-xs text-[#1e1f21] truncate">{comment.user?.name || "Pengguna"}</span>
          <span className="text-[11px] text-[#8b8c8e]">{comment.created_at}</span>
        </div>
        <p className="text-[13px] text-[#1e1f21] whitespace-pre-wrap leading-relaxed break-words">
          {renderCommentText(comment.body)}
        </p>
        {canComment && (
          <button
            type="button"
            onClick={() => setShowReplyForm(!showReplyForm)}
            className="text-[11px] font-medium text-[#6d6e6f] hover:text-[#1e1f21] mt-1"
          >
            {showReplyForm ? "Batal" : "Balas"}
          </button>
        )}
        {showReplyForm && (
          <ReplyForm
            taskId={taskId}
            parentId={comment.id}
            users={users}
            onCommentPosted={() => {
              setShowReplyForm(false)
              onCommentPosted()
            }}
            currentUser={currentUser}
          />
        )}
        {comment.replies?.length > 0 && (
          <ul className="mt-2 pl-4 border-l border-[#e5e2e1]">
            {comment.replies.map((reply) => (
              <CommentItem
                key={reply.id}
                comment={reply}
                taskId={taskId}
                onCommentPosted={onCommentPosted}
                currentUser={currentUser}
                canComment={canComment}
                users={users}
              />
            ))}
          </ul>
        )}
      </div>
    </li>
  )
}

export default function CommentSection({ taskId, currentUser, task, users = [] }) {
  const [comments, setComments] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [newComment, setNewComment] = useState("")
  const [mentionedIds, setMentionedIds] = useState([])
  const [isPosting, setIsPosting] = useState(false)
  const [error, setError] = useState("")

  const fetchComments = async () => {
    if (!taskId) return
    setIsLoading(true)
    try {
      const response = await getTaskComments(taskId)
      setComments(response.data.data || [])
    } catch {
      setError("Tidak dapat memuat komentar.")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchComments()
  }, [taskId])

  const handlePostComment = async (e) => {
    e.preventDefault()
    if (!newComment.trim()) return
    setIsPosting(true)
    setError("")
    try {
      await postTaskComment(taskId, {
        body: newComment.trim(),
        parent_id: null,
        mentioned_user_ids: mentionedIds,
      })
      setNewComment("")
      setMentionedIds([])
      fetchComments()
    } catch {
      setError("Gagal mengirim komentar.")
    } finally {
      setIsPosting(false)
    }
  }

  const canComment =
    currentUser?.role === "admin" ||
    currentUser?.role === "semi_admin" ||
    task?.user?.id === currentUser?.id ||
    task?.assignee_id === currentUser?.id ||
    (task?.collaborators || []).some(
      (c) => c.id === currentUser?.id && (c.permission === "edit" || c.permission === "comment")
    )

  return (
    <div className="space-y-3">
      {isLoading ? (
        <div className="flex items-center justify-center py-4 text-[#6d6e6f] text-xs">
          <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> Memuat komentar...
        </div>
      ) : comments.length > 0 ? (
        <ul>
          {comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              taskId={taskId}
              onCommentPosted={fetchComments}
              currentUser={currentUser}
              canComment={canComment}
              users={users}
            />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[#8b8c8e] py-2">Belum ada komentar.</p>
      )}

      {error && <p className="text-xs text-[#b42318]">{error}</p>}

      {canComment && (
        <form onSubmit={handlePostComment} className="flex items-start gap-2.5 pt-2">
          <img
            src={currentUser?.profile_photo_url}
            alt=""
            width={28}
            height={28}
            className="h-7 w-7 rounded-full object-cover flex-shrink-0 border border-[#e5e2e1]"
          />
          <div className="flex-1 space-y-2">
            <MentionInput
              value={newComment}
              onChange={setNewComment}
              users={users}
              rows={2}
              placeholder="Ajukan pertanyaan atau tulis pembaruan... ketik @ untuk menyebut rekan"
              onMentionAdded={(id) => setMentionedIds((prev) => [...new Set([...prev, id])])}
            />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[#8b8c8e] inline-flex items-center gap-1">
                <AtSign className="w-3 h-3" /> Ketik @ untuk mention
              </span>
              <button
                type="submit"
                disabled={isPosting || !newComment.trim()}
                className="px-3.5 py-1.5 bg-[#1F4D3A] hover:bg-[#173B2C] text-[#F7F5EF] rounded-md text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                {isPosting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3 h-3" />}
                Kirim
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  )
}
