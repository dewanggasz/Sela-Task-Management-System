import React, { useState, useEffect, useRef, useMemo } from "react"
import gsap from "gsap"
import SelaLoader from "../components/SelaLoader"
import { getStatistics, getUsers, exportKpiCsv } from "../services/api"
import { hasPermission } from "../utils/userPreferences"
import { CheckCircle2, PlayCircle, PlusCircle, AlertTriangle, Users, Smile, Award, Download, Printer } from "lucide-react"
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
} from "recharts"

const getMoodDisplay = (score) => {
  if (score === null || score === undefined) return "Belum ada data"
  if (score >= 4.2) return "Sangat baik"
  if (score >= 3.3) return "Positif"
  if (score >= 2.3) return "Stabil"
  return "Perlu perhatian"
}

const getKpiColor = (score) => {
  if (score === null || score === undefined) return "#A7C4B2"
  if (score >= 80) return "#1F4D3A"
  if (score >= 60) return "#7DA6F7"
  if (score >= 40) return "#F7B896"
  return "#C86446"
}

const getKpiBadge = (score) => {
  if (score === null || score === undefined) {
    return { text: "Belum Terevaluasi", cls: "bg-[#F7F5EF] text-[#5A6863] border border-[#E5E1D6]" }
  }
  if (score >= 80) return { text: "Sangat Baik", cls: "bg-[#A7C4B2] text-[#202B28]" }
  if (score >= 60) return { text: "Baik", cls: "bg-[#EEF4FE] text-[#1F468E]" }
  if (score >= 40) return { text: "Cukup", cls: "bg-[#FDF0E8] text-[#6E2E14]" }
  return { text: "Perlu Perbaikan", cls: "bg-[#F7B896] text-[#202B28]" }
}

const AsanaTooltip = ({ active, payload, label, suffix = "" }) => {
  if (!active || !payload || !payload.length) return null
  return (
    <div className="bg-[#202B28] text-[#F7F5EF] px-3 py-2 rounded-lg shadow-md text-xs space-y-1">
      {label && <p className="font-semibold text-[#F7F5EF] pb-1 border-b border-[#34443F]">{label}</p>}
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-[#A7C4B2]">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color || entry.fill || "#7DA6F7" }} />
            {entry.name}
          </span>
          <span className="font-semibold text-[#F7F5EF]">
            {entry.value}
            {suffix}
          </span>
        </div>
      ))}
    </div>
  )
}

const StatCard = ({ label, value, sub, icon: Icon, iconColor }) => (
  <div className="gsap-report-card bg-white border border-[#e5e2e1] rounded-lg p-4 flex flex-col justify-between">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-[#6d6e6f]">{label}</span>
      <Icon className="w-4 h-4" style={{ color: iconColor }} aria-hidden="true" />
    </div>
    <p className="text-3xl font-semibold text-[#1e1f21] mt-2 tracking-tight">{value}</p>
    {sub && <p className="text-[11px] text-[#8b8c8e] mt-1">{sub}</p>}
  </div>
)

const truncateAxisName = (name, maxLen = 22) => {
  if (!name) return ""
  return name.length > maxLen ? `${name.slice(0, maxLen - 1)}…` : name
}

const ReportPanel = ({ title, subtitle, children, isLoading, height = 280, maxScrollHeight = null, className = "" }) => (
  <section className={`gsap-report-card bg-white border border-[#e5e2e1] rounded-lg p-5 ${className}`}>
    <div className="mb-4">
      <h3 className="text-[15px] font-semibold text-[#1e1f21]">{title}</h3>
      {subtitle && <p className="text-xs text-[#6d6e6f] mt-0.5">{subtitle}</p>}
    </div>
    {isLoading ? (
      <div className="flex items-center justify-center" style={{ height: Math.min(height, maxScrollHeight || height) }}>
        <SelaLoader size={56} variant="light" mode="loader" />
      </div>
    ) : (
      <div
        className={maxScrollHeight && height > maxScrollHeight ? "overflow-y-auto pr-1 custom-scrollbar" : ""}
        style={maxScrollHeight && height > maxScrollHeight ? { maxHeight: maxScrollHeight } : undefined}
      >
        <div style={{ width: "100%", height }}>
          <ResponsiveContainer width="100%" height="100%">
            {children}
          </ResponsiveContainer>
        </div>
      </div>
    )}
  </section>
)

export default function StatisticsPage({ currentUser }) {
  const [dashboardData, setDashboardData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState("")
  const [period, setPeriod] = useState("30d")
  const [users, setUsers] = useState([])
  const [selectedUserId, setSelectedUserId] = useState("")
  const [exportingCsv, setExportingCsv] = useState(false)
  const [customRange, setCustomRange] = useState({
    start_date: new Date(Date.now() - 29 * 86400000).toISOString().split("T")[0],
    end_date: new Date().toISOString().split("T")[0],
  })

  const pageRef = useRef(null)
  const canViewAllUsers = hasPermission(currentUser, "analytics.view_all_users")

  useEffect(() => {
    if (canViewAllUsers) {
      getUsers({ for_stats: 1 })
        .then((res) => setUsers(res.data.data || []))
        .catch(console.error)
    }
  }, [canViewAllUsers])

  useEffect(() => {
    let active = true
    const fetchAll = async () => {
      setIsLoading(true)
      setError("")
      try {
        const params = { period }
        if (period === "custom") {
          params.start_date = customRange.start_date
          params.end_date = customRange.end_date
        }
        if (canViewAllUsers && selectedUserId) {
          params.user_id = selectedUserId
        }
        const res = await getStatistics(params)
        if (active) setDashboardData(res.data)
      } catch {
        if (active) setError("Gagal memuat data pelaporan. Pastikan rentang tanggal valid.")
      } finally {
        if (active) setIsLoading(false)
      }
    }
    fetchAll()
    return () => {
      active = false
    }
  }, [period, customRange, selectedUserId, currentUser])

  useEffect(() => {
    if (isLoading || !pageRef.current) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const ctx = gsap.context(() => {
      gsap.from(pageRef.current.querySelectorAll(".gsap-report-card"), {
        y: 8,
        opacity: 0,
        duration: 0.3,
        stagger: 0.035,
        ease: "power2.out",
        clearProps: "transform,opacity",
      })
    }, pageRef)
    return () => ctx.revert()
  }, [isLoading, period, selectedUserId])

  const summary = dashboardData?.summary
  const trendData = dashboardData?.trend || []
  const velocityTrendData = dashboardData?.velocity_trend || []
  const rawStatus = dashboardData?.status_composition || []
  const statusData = useMemo(() => rawStatus.filter((i) => i.value > 0), [rawStatus])
  const totalStatusTasks = useMemo(() => statusData.reduce((acc, s) => acc + s.value, 0), [statusData])
  const performanceData = dashboardData?.performance || []
  const moodTrendData = dashboardData?.mood_trend || []
  const activeMood =
    selectedUserId && dashboardData?.individual_mood
      ? dashboardData.individual_mood
      : dashboardData?.overall_mood
  const kpiData = useMemo(() => dashboardData?.kpi_data || [], [dashboardData?.kpi_data])
  const evaluatedKpiData = useMemo(
    () => kpiData.filter((u) => u.efficiency_score !== null && u.efficiency_score !== undefined),
    [kpiData]
  )

  const periods = [
    { id: "7d", label: "7 Hari" },
    { id: "30d", label: "30 Hari" },
    { id: "90d", label: "90 Hari" },
    { id: "this_year", label: "Tahun Ini" },
    { id: "custom", label: "Custom" },
  ]

  const handleExportKpiCsv = async () => {
    setExportingCsv(true)
    try {
      const params = { period }
      if (period === "custom") {
        params.start_date = customRange.start_date
        params.end_date = customRange.end_date
      }
      if ((currentUser?.role === "admin" || currentUser?.role === "semi_admin") && selectedUserId) {
        params.user_id = selectedUserId
      }
      const res = await exportKpiCsv(params)
      const blob = new Blob([res.data], { type: "text/csv;charset=utf-8;" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `sela-laporan-kpi-${period}-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch {
      setError("Gagal mengunduh file laporan KPI.")
    } finally {
      setExportingCsv(false)
    }
  }

  return (
    <div ref={pageRef} className="space-y-5">
      {/* Asana Flat Reporting Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[#edeae9]">
        <div>
          <h1 className="text-xl font-semibold text-[#1e1f21] tracking-tight">Pelaporan & Analitik KPI</h1>
          <p className="text-xs text-[#6d6e6f] mt-0.5">
            Ringkasan penyelesaian tugas, output bobot kerja, ketepatan waktu, dan skor KPI tim.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canViewAllUsers && (
            <div className="relative flex items-center">
              <Users className="w-3.5 h-3.5 text-[#6d6e6f] absolute left-2.5 pointer-events-none" />
              <select
                aria-label="Filter anggota tim"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-md border border-[#e5e2e1] bg-white text-xs font-medium text-[#1e1f21]"
              >
                <option value="">Seluruh Tim</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="inline-flex bg-white border border-[#e5e2e1] rounded-md p-0.5 print:hidden">
            {periods.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                  period === p.id ? "bg-[#1F4D3A] text-[#F7F5EF]" : "text-[#5A6863] hover:text-[#202B28]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportKpiCsv}
            disabled={exportingCsv || isLoading}
            className="print:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#CFC9BA] bg-white hover:bg-[#EFECE3] text-xs font-semibold text-[#202B28] disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-[#1F4D3A]" />
            {exportingCsv ? "Mengunduh..." : "Export Excel (CSV)"}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={isLoading}
            className="print:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1F4D3A] hover:bg-[#173B2C] text-xs font-semibold text-[#F7F5EF] disabled:opacity-40"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak / PDF
          </button>
        </div>
      </div>

      {period === "custom" && (
        <div className="bg-white border border-[#e5e2e1] rounded-lg p-3.5 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="r-start" className="block text-[11px] font-medium text-[#6d6e6f] mb-1">
              Mulai
            </label>
            <input
              id="r-start"
              type="date"
              value={customRange.start_date}
              onChange={(e) => setCustomRange((prev) => ({ ...prev, start_date: e.target.value }))}
              className="px-2.5 py-1.5 border border-[#e5e2e1] rounded-md text-xs"
            />
          </div>
          <div>
            <label htmlFor="r-end" className="block text-[11px] font-medium text-[#6d6e6f] mb-1">
              Selesai
            </label>
            <input
              id="r-end"
              type="date"
              value={customRange.end_date}
              onChange={(e) => setCustomRange((prev) => ({ ...prev, end_date: e.target.value }))}
              className="px-2.5 py-1.5 border border-[#e5e2e1] rounded-md text-xs"
            />
          </div>
        </div>
      )}

      {error && <div className="p-3.5 rounded-lg bg-[#fdecec] text-xs text-[#b42318]">{error}</div>}

      {/* Top Number Strip (Asana Dashboard KPI Numbers) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <StatCard
          label="Tugas Dibuat"
          value={isLoading ? "-" : summary?.created_in_period ?? 0}
          sub="Periode aktif"
          icon={PlusCircle}
          iconColor="#7DA6F7"
        />
        <StatCard
          label="Tugas Selesai"
          value={isLoading ? "-" : summary?.completed_in_period ?? 0}
          sub="Tercatat tuntas"
          icon={CheckCircle2}
          iconColor="#1F4D3A"
        />
        <StatCard
          label="Sedang Dikerjakan"
          value={isLoading ? "-" : summary?.in_progress_in_period ?? 0}
          sub="Berjalan"
          icon={PlayCircle}
          iconColor="#5A6863"
        />
        <StatCard
          label="Terlambat"
          value={isLoading ? "-" : summary?.overdue ?? 0}
          sub="Melewati tenggat"
          icon={AlertTriangle}
          iconColor="#D97A4A"
        />
        <StatCard
          label={selectedUserId ? "Mood Personal" : "Mood Tim"}
          value={isLoading ? "-" : activeMood?.average_score ? `${activeMood.average_score.toFixed(1)}/5` : "-"}
          sub={getMoodDisplay(activeMood?.average_score)}
          icon={Smile}
          iconColor="#1F4D3A"
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ReportPanel title="Tugas Masuk per Waktu" subtitle="Tren pembuatan tugas baru" isLoading={isLoading}>
          <AreaChart data={trendData} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="asanaAreaBlue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#7DA6F7" stopOpacity={0.32} />
                <stop offset="95%" stopColor="#7DA6F7" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E1D6" />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#5A6863" }} tickLine={false} axisLine={false} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#5A6863" }} tickLine={false} axisLine={false} />
            <Tooltip content={<AsanaTooltip suffix=" tugas" />} />
            <Area type="monotone" dataKey="Tugas Dibuat" stroke="#7DA6F7" strokeWidth={2.2} fill="url(#asanaAreaBlue)" />
          </AreaChart>
        </ReportPanel>

        <ReportPanel
          title="Output Bobot Tugas Selesai (Poin)"
          subtitle="Total bobot tugas tuntas berdasarkan waktu pengajuan atau penyelesaian (termasuk arsip)"
          isLoading={isLoading}
        >
          <AreaChart data={velocityTrendData} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="asanaAreaGreen" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#1F4D3A" stopOpacity={0.26} />
                <stop offset="95%" stopColor="#A7C4B2" stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E1D6" />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#5A6863" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 11, fill: "#5A6863" }} tickLine={false} axisLine={false} />
            <Tooltip content={<AsanaTooltip suffix=" Poin" />} />
            <Area type="monotone" dataKey="Bobot Selesai" stroke="#1F4D3A" strokeWidth={2.2} fill="url(#asanaAreaGreen)" />
          </AreaChart>
        </ReportPanel>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <ReportPanel
          title="Tugas Berdasarkan Status"
          subtitle={`Total ${totalStatusTasks} tugas`}
          isLoading={isLoading}
          height={300}
          className="lg:col-span-5"
        >
          {statusData.length > 0 ? (
            <PieChart>
              <Pie
                data={statusData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="45%"
                innerRadius={58}
                outerRadius={92}
                paddingAngle={2}
                strokeWidth={0}
              >
                {statusData.map((entry, idx) => (
                  <Cell key={entry.key || idx} fill={entry.fill || "#8b8c8e"} />
                ))}
              </Pie>
              <Tooltip content={<AsanaTooltip suffix=" tugas" />} />
              <Legend verticalAlign="bottom" iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
            </PieChart>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-[#8b8c8e]">Belum ada data.</div>
          )}
        </ReportPanel>

        <ReportPanel
          title={`Skor Efisiensi KPI per Anggota (${evaluatedKpiData.length} Anggota)`}
          subtitle="Menampilkan seluruh anggota terevaluasi (tugas aktif on-track tidak memotong skor)"
          isLoading={isLoading}
          height={Math.max(300, evaluatedKpiData.length * 36 + 36)}
          maxScrollHeight={460}
          className="lg:col-span-7"
        >
          {evaluatedKpiData.length > 0 ? (
            <BarChart data={evaluatedKpiData} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#edeae9" />
              <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: "#6d6e6f" }} tickLine={false} axisLine={false} />
              <YAxis
                type="category"
                dataKey="name"
                width={155}
                interval={0}
                tickFormatter={(v) => truncateAxisName(v, 22)}
                tick={{ fontSize: 11, fill: "#1e1f21" }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<AsanaTooltip suffix=" / 100" />} />
              <Bar dataKey="efficiency_score" name="Skor KPI" radius={[0, 4, 4, 0]} barSize={18}>
                {evaluatedKpiData.map((entry) => (
                  <Cell key={entry.id} fill={getKpiColor(entry.efficiency_score)} />
                ))}
              </Bar>
            </BarChart>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-[#8b8c8e]">
              Belum ada tugas terevaluasi pada periode ini.
            </div>
          )}
        </ReportPanel>
      </div>

      {/* Team Workload Distribution */}
      {canViewAllUsers && performanceData.length > 0 && (
        <ReportPanel
          title={`Beban Kerja per Anggota Tim (${performanceData.length} Anggota)`}
          subtitle="Distribusi seluruh tugas yang menjadi tanggung jawab tiap anggota tim"
          isLoading={isLoading}
          height={Math.max(300, performanceData.length * 36 + 52)}
          maxScrollHeight={540}
        >
          <BarChart data={performanceData} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#edeae9" />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#6d6e6f" }} tickLine={false} axisLine={false} />
            <YAxis
              type="category"
              dataKey="name"
              width={165}
              interval={0}
              tickFormatter={(v) => truncateAxisName(v, 24)}
              tick={{ fontSize: 11, fill: "#1e1f21" }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip content={<AsanaTooltip suffix=" tugas" />} />
            <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: "12px", paddingBottom: "8px" }} />
            <Bar dataKey="Selesai" stackId="a" fill="#1F4D3A" barSize={18} />
            <Bar dataKey="Dikerjakan" stackId="a" fill="#7DA6F7" barSize={18} />
            <Bar dataKey="Belum Dimulai" stackId="a" fill="#A7C4B2" barSize={18} />
            <Bar dataKey="Terlambat" stackId="a" fill="#F7B896" barSize={18} radius={[0, 4, 4, 0]} />
            <Bar dataKey="Dibatalkan" stackId="a" fill="#C86446" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ReportPanel>
      )}

      {/* Mood Trend */}
      <ReportPanel title="Tren Mood Jurnal Harian" subtitle="Rata-rata skala 1 hingga 5" isLoading={isLoading} height={220}>
        <LineChart data={moodTrendData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edeae9" />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#6d6e6f" }} tickLine={false} axisLine={false} />
          <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fontSize: 11, fill: "#6d6e6f" }} tickLine={false} axisLine={false} />
          <Tooltip content={<AsanaTooltip suffix=" / 5" />} />
          <Line type="monotone" dataKey="score" name="Skor Mood" stroke="#1F4D3A" strokeWidth={2.2} connectNulls dot={{ r: 3.5, fill: "#1F4D3A" }} />
        </LineChart>
      </ReportPanel>

      {/* Corporate KPI Breakdown Table */}
      {kpiData.length > 0 && (
        <section className="gsap-report-card bg-white border border-[#E5E1D6] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E1D6] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#1F4D3A]" />
              <h2 className="text-[15px] font-semibold text-[#202B28]">Ringkasan Kinerja & KPI Anggota</h2>
            </div>
            <span className="text-[11px] text-[#5A6863]">
              Mencakup tugas selesai (termasuk arsip) dan tugas aktif yang terlambat
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#E5E1D6] text-[13px]">
              <thead className="bg-[#FAF9F5]">
                <tr>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#5A6863]">Anggota</th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-[#5A6863]">Jabatan / Divisi</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-[#5A6863]">Output Selesai</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-[#5A6863]">Ketepatan Waktu</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-[#5A6863]">Aktif On-Track</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-[#5A6863]">Terlambat</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-[#5A6863]">Revisi</th>
                  <th className="px-5 py-2.5 text-right text-xs font-semibold text-[#5A6863]">Skor KPI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E1D6]">
                {kpiData.map((u) => {
                  const badge = getKpiBadge(u.efficiency_score)
                  const st = u.stats || {}
                  return (
                    <tr key={u.id} className="hover:bg-[#FAF9F5]">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <img src={u.profile_photo_url} alt="" width={28} height={28} className="w-7 h-7 rounded-full object-cover border border-[#E5E1D6]" />
                          <span className="font-semibold text-[#202B28]">{u.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#5A6863]">
                        <div>{u.jabatan || "-"}</div>
                        {u.division && <div className="text-[11px] text-[#7B8984]">{u.division}</div>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-semibold text-[#202B28]">{st.completed_weight ?? 0} Poin</div>
                        <div className="text-[11px] text-[#7B8984]">{st.completed_tasks ?? 0} tugas</div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-semibold text-[#202B28]">
                          {u.on_time_rate !== null && u.on_time_rate !== undefined ? `${u.on_time_rate}%` : "-"}
                        </div>
                        <div className="text-[11px] text-[#7B8984]">
                          {st.on_time_tasks ?? 0} tepat, {st.late_tasks ?? 0} telat
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right text-[#202B28]">
                        <span>{st.active_on_track ?? 0}</span>
                        {(st.pending_review ?? 0) > 0 && (
                          <div className="text-[11px] text-[#1F468E]">{st.pending_review} review</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className={st.overdue_active > 0 ? "font-semibold text-[#9A3412]" : "text-[#7B8984]"}>
                          {st.overdue_active ?? 0}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-[#5A6863]">{st.revision_count ?? 0}x</td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <span className="font-semibold text-[#202B28] mr-2">
                          {u.efficiency_score !== null && u.efficiency_score !== undefined ? u.efficiency_score : "-"}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${badge.cls}`}>{badge.text}</span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-2.5 bg-[#FAF9F5] border-t border-[#E5E1D6] text-[11px] text-[#5A6863]">
            Ketentuan penilaian: Tepat waktu = 100% bobot (90% jika revisi berulang), telat hingga 3 hari = 65%, telat di atas 3 hari = 40%, terlambat aktif hingga 3 hari = penalti 50%, di atas 3 hari = penalti 100%. Pengajuan review sebelum tenggat dihitung tepat waktu.
          </div>
        </section>
      )}
    </div>
  )
}
