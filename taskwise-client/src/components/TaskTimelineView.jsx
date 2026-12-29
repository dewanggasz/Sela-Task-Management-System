import { useState, useMemo, useEffect, useRef } from "react"
import { ChevronLeft, ChevronRight, CheckCircle2, Diamond, GripVertical } from "lucide-react"

const DAY_WIDTH = 44
const VISIBLE_DAYS = 28

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

const addDays = (date, delta) => {
  const next = new Date(date)
  next.setDate(next.getDate() + delta)
  return next
}

const fmtShort = (d) => d.toLocaleDateString("id-ID", { day: "numeric", month: "short" })

export default function TaskTimelineView({ sections = [], onSelectTask, onRescheduleTask }) {
  const [windowStart, setWindowStart] = useState(() => {
    const today = startOfDay(new Date())
    today.setDate(today.getDate() - 5)
    return today
  })

  // Active drag state: { task, mode: 'move' | 'resize-left' | 'resize-right' | 'milestone', startX, origStart, origEnd, deltaDays }
  const [dragState, setDragState] = useState(null)
  const dragRef = useRef(null)
  const didDragMove = useRef(false)

  useEffect(() => {
    dragRef.current = dragState
  }, [dragState])

  useEffect(() => {
    if (!dragState) return

    const onPointerMove = (e) => {
      const curr = dragRef.current
      if (!curr) return
      const dx = e.clientX - curr.startX
      if (Math.abs(dx) > 4) didDragMove.current = true
      const deltaDays = Math.round(dx / DAY_WIDTH)
      if (deltaDays !== curr.deltaDays) {
        setDragState((prev) => (prev ? { ...prev, deltaDays } : null))
      }
    }

    const onPointerUp = async () => {
      const curr = dragRef.current
      setDragState(null)
      if (!curr || curr.deltaDays === 0 || !onRescheduleTask) return

      let nextStart = curr.origStart
      let nextEnd = curr.origEnd

      if (curr.mode === "move") {
        nextStart = addDays(curr.origStart, curr.deltaDays)
        nextEnd = addDays(curr.origEnd, curr.deltaDays)
      } else if (curr.mode === "milestone") {
        nextEnd = addDays(curr.origEnd, curr.deltaDays)
        nextStart = nextEnd
      } else if (curr.mode === "resize-left") {
        const candidate = addDays(curr.origStart, curr.deltaDays)
        nextStart = candidate <= curr.origEnd ? candidate : curr.origEnd
      } else if (curr.mode === "resize-right") {
        const candidate = addDays(curr.origEnd, curr.deltaDays)
        nextEnd = candidate >= curr.origStart ? candidate : curr.origStart
      }

      const startIso = new Date(nextStart.getFullYear(), nextStart.getMonth(), nextStart.getDate(), 8, 0, 0).toISOString()
      const endIso = new Date(nextEnd.getFullYear(), nextEnd.getMonth(), nextEnd.getDate(), 17, 0, 0).toISOString()

      await onRescheduleTask(curr.task, startIso, endIso)
    }

    window.addEventListener("pointermove", onPointerMove)
    window.addEventListener("pointerup", onPointerUp)
    return () => {
      window.removeEventListener("pointermove", onPointerMove)
      window.removeEventListener("pointerup", onPointerUp)
    }
  }, [dragState !== null, onRescheduleTask])

  const days = useMemo(() => {
    const arr = []
    for (let i = 0; i < VISIBLE_DAYS; i++) {
      arr.push(addDays(windowStart, i))
    }
    return arr
  }, [windowStart])

  const today = startOfDay(new Date())
  const todayOffset = Math.floor((today - windowStart) / 86400000)

  const shiftDays = (delta) => setWindowStart((prev) => addDays(prev, delta))
  const jumpToday = () => setWindowStart(addDays(startOfDay(new Date()), -5))

  const getTaskDates = (task) => {
    const startRaw = task.start_date || task.created_at
    const started = startRaw ? startOfDay(new Date(startRaw)) : today
    const due = task.due_date ? startOfDay(new Date(task.due_date)) : started
    const origStart = started <= due ? started : due
    const origEnd = due >= started ? due : started

    if (dragState && dragState.task.id === task.id && dragState.deltaDays !== 0) {
      if (dragState.mode === "move") {
        return { barStart: addDays(origStart, dragState.deltaDays), barEnd: addDays(origEnd, dragState.deltaDays) }
      }
      if (dragState.mode === "milestone") {
        const shifted = addDays(origEnd, dragState.deltaDays)
        return { barStart: shifted, barEnd: shifted }
      }
      if (dragState.mode === "resize-left") {
        const cand = addDays(origStart, dragState.deltaDays)
        return { barStart: cand <= origEnd ? cand : origEnd, barEnd: origEnd }
      }
      if (dragState.mode === "resize-right") {
        const cand = addDays(origEnd, dragState.deltaDays)
        return { barStart: origStart, barEnd: cand >= origStart ? cand : origStart }
      }
    }
    return { barStart: origStart, barEnd: origEnd }
  }

  const getBarMetrics = (task) => {
    const { barStart, barEnd } = getTaskDates(task)

    if (task.is_milestone) {
      const targetIdx = Math.floor((barEnd - windowStart) / 86400000)
      if (targetIdx < 0 || targetIdx >= VISIBLE_DAYS) return null
      return {
        isMilestone: true,
        left: targetIdx * DAY_WIDTH + DAY_WIDTH / 2,
        barStart: barEnd,
        barEnd,
      }
    }

    const startIdx = Math.floor((barStart - windowStart) / 86400000)
    const endIdx = Math.floor((barEnd - windowStart) / 86400000)

    if (endIdx < 0 || startIdx >= VISIBLE_DAYS) return null

    const clampedStart = Math.max(0, startIdx)
    const clampedEnd = Math.min(VISIBLE_DAYS - 1, endIdx)
    const span = Math.max(1, clampedEnd - clampedStart + 1)

    return {
      isMilestone: false,
      left: clampedStart * DAY_WIDTH + 4,
      width: Math.max(span * DAY_WIDTH - 8, 92),
      barStart,
      barEnd,
    }
  }

  const startDrag = (e, task, mode) => {
    if (!onRescheduleTask || task.can_manage_schedule === false) return
    e.stopPropagation()
    didDragMove.current = false
    const startRaw = task.start_date || task.created_at
    const started = startRaw ? startOfDay(new Date(startRaw)) : today
    const due = task.due_date ? startOfDay(new Date(task.due_date)) : started
    setDragState({
      task,
      mode,
      startX: e.clientX,
      origStart: started <= due ? started : due,
      origEnd: due >= started ? due : started,
      deltaDays: 0,
    })
  }

  const getBarColor = (task) => {
    if (task.status === "completed") return "#1F4D3A"
    if (task.priority === "high") return "#D97A4A"
    if (task.project?.color) return task.project.color
    return "#7DA6F7"
  }

  const totalWidth = VISIBLE_DAYS * DAY_WIDTH

  return (
    <div className="bg-white border border-[#E5E1D6] rounded-xl overflow-hidden flex flex-col h-full select-none">
      {/* Timeline Controls */}
      <div className="px-4 py-2.5 border-b border-[#E5E1D6] bg-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => shiftDays(-7)}
            aria-label="Mundur 1 minggu"
            className="p-1.5 rounded-md border border-[#E5E1D6] hover:bg-[#F7F5EF] text-[#5A6863]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={jumpToday}
            className="px-3 py-1 rounded-md border border-[#E5E1D6] hover:bg-[#F7F5EF] text-xs font-semibold text-[#202B28]"
          >
            Hari Ini
          </button>
          <button
            type="button"
            onClick={() => shiftDays(7)}
            aria-label="Maju 1 minggu"
            className="p-1.5 rounded-md border border-[#E5E1D6] hover:bg-[#F7F5EF] text-[#5A6863]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="ml-2 text-xs font-semibold text-[#202B28]">
            {days[0].toLocaleDateString("id-ID", { day: "2-digit", month: "short" })} -{" "}
            {days[days.length - 1].toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}
          </span>
        </div>
        <span className="text-xs text-[#5A6863] hidden md:inline">
          Geser bar atau tarik sisi kiri/kanan untuk mengubah jadwal · Berlian menandai Milestone
        </span>
      </div>

      {/* Scrollable Gantt Grid */}
      <div className="flex-1 overflow-auto custom-scrollbar">
        <div style={{ minWidth: `${240 + totalWidth}px` }}>
          {/* Sticky Date Header */}
          <div className="flex border-b border-[#E5E1D6] bg-[#FAF9F5] sticky top-0 z-20">
            <div className="w-60 flex-shrink-0 px-4 py-2 text-[11px] font-semibold text-[#5A6863] uppercase border-r border-[#E5E1D6] sticky left-0 bg-[#FAF9F5] z-30">
              Bagian / Tugas
            </div>
            <div className="flex" style={{ width: `${totalWidth}px` }}>
              {days.map((d, idx) => {
                const isToday = d.getTime() === today.getTime()
                const isWeekend = d.getDay() === 0 || d.getDay() === 6
                return (
                  <div
                    key={idx}
                    style={{ width: `${DAY_WIDTH}px` }}
                    className={`flex-shrink-0 py-1.5 text-center border-r border-[#E5E1D6] ${
                      isToday ? "bg-[#F7B896] text-[#202B28]" : isWeekend ? "bg-[#F7F5EF] text-[#7B8984]" : "text-[#5A6863]"
                    }`}
                  >
                    <div className="text-[10px] uppercase">
                      {d.toLocaleDateString("id-ID", { weekday: "short" }).slice(0, 2)}
                    </div>
                    <div className="text-xs font-semibold text-[#202B28]">{d.getDate()}</div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Section Rows */}
          {sections.map((section) => (
            <div key={section.key}>
              <div className="flex border-b border-[#E5E1D6] bg-[#FAF9F5]">
                <div className="w-60 flex-shrink-0 px-4 py-2 text-xs font-bold text-[#202B28] border-r border-[#E5E1D6] sticky left-0 bg-[#FAF9F5] z-10 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: section.color || "#5A6863" }} />
                  <span className="truncate">{section.title}</span>
                  <span className="text-[11px] font-normal text-[#7B8984]">({section.tasks.length})</span>
                </div>
                <div className="relative" style={{ width: `${totalWidth}px` }} />
              </div>

              {section.tasks.length === 0 ? (
                <div className="flex border-b border-[#E5E1D6]">
                  <div className="w-60 flex-shrink-0 px-4 py-2.5 text-xs text-[#7B8984] border-r border-[#E5E1D6] sticky left-0 bg-white">
                    Belum ada tugas
                  </div>
                  <div style={{ width: `${totalWidth}px` }} />
                </div>
              ) : (
                section.tasks.map((task) => {
                  const bar = getBarMetrics(task)
                  const canDrag = Boolean(onRescheduleTask && task.can_manage_schedule !== false)
                  const isBeingDragged = dragState?.task.id === task.id

                  return (
                    <div key={task.id} className="flex border-b border-[#EFECE3] hover:bg-[#FAF9F5] h-11">
                      <button
                        type="button"
                        onClick={() => onSelectTask(task)}
                        className="w-60 flex-shrink-0 px-4 text-left text-[13px] text-[#202B28] hover:text-[#1F4D3A] truncate border-r border-[#E5E1D6] sticky left-0 bg-white z-10 flex items-center gap-2"
                        title={task.title}
                      >
                        {task.is_milestone ? (
                          <Diamond className="w-3.5 h-3.5 text-[#1F4D3A] fill-[#A7C4B2] flex-shrink-0" />
                        ) : (
                          <CheckCircle2
                            className={`w-3.5 h-3.5 flex-shrink-0 ${
                              task.status === "completed" ? "text-[#1F4D3A]" : "text-[#A7C4B2]"
                            }`}
                          />
                        )}
                        <span className={`truncate ${task.status === "completed" ? "line-through text-[#7B8984]" : ""}`}>
                          {task.title}
                        </span>
                      </button>

                      <div className="relative flex-shrink-0 h-full" style={{ width: `${totalWidth}px` }}>
                        {/* Vertical day gridlines */}
                        <div className="absolute inset-0 flex pointer-events-none">
                          {days.map((d, idx) => (
                            <div
                              key={idx}
                              style={{ width: `${DAY_WIDTH}px` }}
                              className={`h-full border-r border-[#EFECE3] ${
                                d.getDay() === 0 || d.getDay() === 6 ? "bg-[#F7F5EF]/70" : ""
                              }`}
                            />
                          ))}
                        </div>

                        {/* Today line */}
                        {todayOffset >= 0 && todayOffset < VISIBLE_DAYS && (
                          <div
                            className="absolute top-0 bottom-0 w-0.5 bg-[#D97A4A] z-10 pointer-events-none"
                            style={{ left: `${todayOffset * DAY_WIDTH + DAY_WIDTH / 2}px` }}
                          />
                        )}

                        {/* Milestone Diamond OR Draggable Gantt Bar */}
                        {bar && bar.isMilestone ? (
                          <div
                            onPointerDown={(e) => startDrag(e, task, "milestone")}
                            onClick={() => {
                              if (!didDragMove.current) onSelectTask(task)
                            }}
                            style={{ left: `${bar.left - 12}px` }}
                            className={`absolute top-2 z-20 flex items-center gap-2 group ${
                              canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                            }`}
                            title={`Milestone: ${task.title} (${fmtShort(bar.barEnd)})`}
                          >
                            <div
                              className={`w-6 h-6 rotate-45 rounded-[4px] border-2 border-white shadow-sm flex items-center justify-center transition-transform ${
                                isBeingDragged ? "scale-110 ring-2 ring-[#1F4D3A]" : "group-hover:scale-105"
                              }`}
                              style={{ backgroundColor: task.status === "completed" ? "#1F4D3A" : "#D97A4A" }}
                            />
                            <span className="px-2 py-0.5 rounded bg-white/95 border border-[#E5E1D6] text-[11px] font-semibold text-[#202B28] shadow-xs whitespace-nowrap">
                              {task.title}
                              {isBeingDragged && ` (${fmtShort(bar.barEnd)})`}
                            </span>
                          </div>
                        ) : bar ? (
                          <div
                            onPointerDown={(e) => startDrag(e, task, "move")}
                            onClick={() => {
                              if (!didDragMove.current) onSelectTask(task)
                            }}
                            style={{
                              left: `${bar.left}px`,
                              width: `${bar.width}px`,
                              backgroundColor: getBarColor(task),
                            }}
                            className={`group absolute top-1.5 h-8 rounded-lg px-2 text-white text-[11px] font-medium flex items-center gap-1.5 z-10 transition-shadow ${
                              canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                            } ${isBeingDragged ? "ring-2 ring-[#202B28] shadow-md z-30" : "hover:brightness-95"}`}
                            title={`${task.title} (${fmtShort(bar.barStart)} - ${fmtShort(bar.barEnd)})`}
                          >
                            {canDrag && (
                              <div
                                onPointerDown={(e) => startDrag(e, task, "resize-left")}
                                title="Tarik untuk ubah tanggal mulai"
                                className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30 rounded-l-lg"
                              />
                            )}
                            {task.assignee?.profile_photo_url && (
                              <img
                                src={task.assignee.profile_photo_url}
                                alt=""
                                width={18}
                                height={18}
                                className="w-4 h-4 rounded-full object-cover flex-shrink-0 border border-white/40 pointer-events-none"
                              />
                            )}
                            <span className="truncate flex-1 pointer-events-none">
                              {task.title}
                              {isBeingDragged && ` · ${fmtShort(bar.barStart)} - ${fmtShort(bar.barEnd)}`}
                            </span>
                            {canDrag && (
                              <GripVertical className="w-3 h-3 opacity-0 group-hover:opacity-80 flex-shrink-0 pointer-events-none" />
                            )}
                            {canDrag && (
                              <div
                                onPointerDown={(e) => startDrag(e, task, "resize-right")}
                                title="Tarik untuk ubah tenggat"
                                className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30 rounded-r-lg"
                              />
                            )}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
