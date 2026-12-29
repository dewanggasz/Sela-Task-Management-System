import { useState, useEffect } from "react"
import TaskTimerTool from "../components/tools/TaskTimerTool"
import WhiteboardTool from "../components/tools/WhiteboardTool"
import EisenhowerTool from "../components/tools/EisenhowerTool"
import MomTool from "../components/tools/MomTool"
import TeamStandupPickerTool from "../components/tools/TeamStandupPickerTool"
import TypingExerciseTool from "../components/tools/TypingExerciseTool"
import { Wrench, Timer, PenTool, LayoutGrid, FileText, Shuffle, Keyboard } from "lucide-react"

const ACTIVE_TOOL_KEY = "sela_active_tool_tab_v1"

const TOOLS_TABS = [
  {
    id: "timer",
    label: "Task Timer",
    desc: "Timebox, Pomodoro, Stopwatch & Mode Layar Penuh terhubung ke tugas Sela",
    icon: Timer,
  },
  {
    id: "whiteboard",
    label: "Whiteboard",
    desc: "Papan sketsa interaktif, bentuk diagram, sticky note, simpan tim & export PNG",
    icon: PenTool,
  },
  {
    id: "eisenhower",
    label: "Matriks Prioritas",
    desc: "4 kuadran Eisenhower otomatis dari tugas aktif Anda",
    icon: LayoutGrid,
  },
  {
    id: "meeting",
    label: "MoM (A4)",
    desc: "Minutes of Meeting (MoM) standar A4 dengan kop perusahaan, tabel modern, dokumentasi rapat, dan Asisten AI",
    icon: FileText,
  },
  {
    id: "picker",
    label: "Acak Giliran",
    desc: "Pengacak urutan standup, piket, & timer bicara per peserta",
    icon: Shuffle,
  },
  {
    id: "typing",
    label: "Latihan Mengetik",
    desc: "Tes kecepatan (WPM), akurasi, dan latihan mengetik korporat Indonesia & Inggris",
    icon: Keyboard,
  },
]

const getInitialTool = () => {
  const saved = localStorage.getItem(ACTIVE_TOOL_KEY)
  return TOOLS_TABS.some((t) => t.id === saved) ? saved : "timer"
}

export default function ToolsPage({ currentUser, users = [], projects = [], onRefreshProjects }) {
  const [activeTool, setActiveTool] = useState(getInitialTool)
  const currentMeta = TOOLS_TABS.find((t) => t.id === activeTool) || TOOLS_TABS[0]

  useEffect(() => {
    localStorage.setItem(ACTIVE_TOOL_KEY, activeTool)
  }, [activeTool])

  return (
    <div className="h-full flex flex-col bg-[#F7F5EF] print:block print:h-auto print:overflow-visible print:bg-white">
      {/* Flat White Sela Header + Tool Switcher Underline Tabs */}
      <div className="bg-white border-b border-[#E5E1D6] px-5 sm:px-6 pt-5 flex-shrink-0 print:hidden">
        <div className="flex items-center gap-2.5 mb-1">
          <Wrench className="w-5 h-5 text-[#1F4D3A]" aria-hidden="true" />
          <h1 className="text-xl font-semibold text-[#202B28] tracking-tight">Tools & Utilitas Fokus</h1>
        </div>
        <p className="text-xs text-[#5A6863] mb-4">{currentMeta.desc}</p>

        <div className="flex items-center gap-5 overflow-x-auto" role="tablist">
          {TOOLS_TABS.map((t) => {
            const Icon = t.icon
            const active = activeTool === t.id
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTool(t.id)}
                className={`inline-flex items-center gap-1.5 pb-2.5 text-[13px] font-semibold border-b-2 whitespace-nowrap transition-colors ${
                  active
                    ? "border-[#1F4D3A] text-[#1F4D3A]"
                    : "border-transparent text-[#5A6863] hover:text-[#202B28]"
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                {t.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Tool Workspace Body */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-5 sm:p-6 print:p-0 print:overflow-visible">
        <div className="max-w-7xl mx-auto print:max-w-none">
          {activeTool === "timer" && <TaskTimerTool />}
          {activeTool === "whiteboard" && <WhiteboardTool currentUser={currentUser} />}
          {activeTool === "eisenhower" && (
            <EisenhowerTool
              currentUser={currentUser}
              users={users}
              projects={projects}
              onRefreshProjects={onRefreshProjects}
            />
          )}
          {activeTool === "meeting" && (
            <MomTool
              users={users}
              projects={projects}
              currentUser={currentUser}
              onTaskCreated={onRefreshProjects}
            />
          )}
          {activeTool === "picker" && <TeamStandupPickerTool users={users} />}
          {activeTool === "typing" && <TypingExerciseTool />}
        </div>
      </div>
    </div>
  )
}
