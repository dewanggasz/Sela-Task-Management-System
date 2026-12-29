export const PREFS_STORAGE_KEY = "sela_user_prefs_v1"

export const SELA_THEMES = [
  {
    id: "forest",
    name: "Sela Forest",
    subtitle: "Khas Sela (Default)",
    primary: "#1F4D3A",
    accent: "#A7C4B2",
    bg: "#F7F5EF",
    warm: "#F7B896",
  },
  {
    id: "ocean",
    name: "Ocean Executive",
    subtitle: "Biru Korporat",
    primary: "#1D3557",
    accent: "#A8C5E8",
    bg: "#F4F7FB",
    warm: "#F4B98A",
  },
  {
    id: "slate",
    name: "Slate Charcoal",
    subtitle: "Minimalis Tenang",
    primary: "#27313A",
    accent: "#B5C2CC",
    bg: "#F5F6F8",
    warm: "#E8B79B",
  },
  {
    id: "terracotta",
    name: "Terracotta Warm",
    subtitle: "Hangat & Kreatif",
    primary: "#7C3A27",
    accent: "#E8C2B0",
    bg: "#FAF5F0",
    warm: "#D99B66",
  },
  {
    id: "plum",
    name: "Plum Studio",
    subtitle: "Modern Elegan",
    primary: "#4A2B5B",
    accent: "#C9B6DA",
    bg: "#F8F5FA",
    warm: "#F2B694",
  },
  {
    id: "teal",
    name: "Teal Calm",
    subtitle: "Segar & Fokus",
    primary: "#144D53",
    accent: "#9FD0CE",
    bg: "#F3F9F8",
    warm: "#F5BC97",
  },
]

export const DEFAULT_USER_PREFERENCES = {
  theme: "forest",
  start_page: "home",
  default_task_view: "list",
  density: "comfortable",
  font_size: "normal",
  reduce_motion: false,
  timer_sound: true,
  due_reminders: true,
  time_format: "24h",
}

export function loadCachedPreferences() {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_USER_PREFERENCES }
    return { ...DEFAULT_USER_PREFERENCES, ...JSON.parse(raw) }
  } catch {
    return { ...DEFAULT_USER_PREFERENCES }
  }
}

export function applyUserPreferences(prefs = {}) {
  const merged = { ...DEFAULT_USER_PREFERENCES, ...prefs }
  if (typeof document !== "undefined") {
    const root = document.documentElement
    root.dataset.theme = merged.theme || "forest"
    root.dataset.density = merged.density || "comfortable"
    root.dataset.fontSize = merged.font_size || "normal"
    root.dataset.reduceMotion = merged.reduce_motion ? "true" : "false"
  }
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(merged))
  } catch {
    // ignore storage quota errors
  }
  return merged
}

export function hasPermission(user, permKey) {
  if (!user) return false
  if (user.role === "admin") return true
  if (user.permissions && typeof user.permissions === "object" && permKey in user.permissions) {
    return Boolean(user.permissions[permKey])
  }
  return false
}
