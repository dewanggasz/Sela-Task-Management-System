import { Laugh, Zap, Heart, Meh, Frown, Angry } from "lucide-react"

const moods = [
  { name: "joyful", displayName: "Sangat Senang", icon: Laugh, color: "#17724a", bg: "#e7f7ef" },
  { name: "excited", displayName: "Bersemangat", icon: Zap, color: "#92400e", bg: "#fef3c7" },
  { name: "happy", displayName: "Senang", icon: Heart, color: "#9d174d", bg: "#fce7f3" },
  { name: "neutral", displayName: "Stabil", icon: Meh, color: "#4b5563", bg: "#f3f4f6" },
  { name: "sad", displayName: "Sedih", icon: Frown, color: "#3730a3", bg: "#eef2ff" },
  { name: "angry", displayName: "Tertekan", icon: Angry, color: "#b42318", bg: "#fdecec" },
]

export default function MoodPicker({ selectedMood, onSelectMood }) {
  return (
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
      {moods.map(({ name, displayName, icon: Icon, color, bg }) => {
        const active = selectedMood === name
        return (
          <button
            key={name}
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onSelectMood(name)
            }}
            style={active ? { backgroundColor: bg, borderColor: color } : undefined}
            className={`flex flex-col items-center gap-1 py-2 px-1.5 rounded-lg border text-[11px] font-medium transition-colors ${
              active ? "text-[#1e1f21]" : "bg-white border-[#edeae9] text-[#6d6e6f] hover:bg-[#f9f8f8]"
            }`}
            title={displayName}
          >
            <Icon className="w-4 h-4" style={{ color }} />
            <span className="truncate max-w-full">{displayName.split(" ")[0]}</span>
          </button>
        )
      })}
    </div>
  )
}
