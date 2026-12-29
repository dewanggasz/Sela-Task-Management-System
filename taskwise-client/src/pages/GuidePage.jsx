import { useState, useMemo } from "react"
import {
  HelpCircle,
  Search,
  FolderKanban,
  LayoutGrid,
  UserCheck,
  Inbox,
  CheckCircle2,
  BarChart3,
  BookOpen,
  ShieldCheck,
  Archive,
  ChevronDown,
  ChevronRight,
} from "lucide-react"

const GUIDE_SECTIONS = [
  {
    id: "getting-started",
    category: "Dasar",
    title: "Memulai & Navigasi Ruang Kerja",
    icon: HelpCircle,
    summary: "Cara masuk menggunakan username atau email, serta mengenal struktur sidebar kiri dan pencarian global.",
    steps: [
      {
        heading: "Login dengan Username atau Email",
        body: "Anda dapat masuk ke Sela memakai username (contoh: rizal, laudi, cadipa, arga) maupun alamat email kantor. Setelah masuk, Anda langsung disambut halaman Beranda Personal yang menampilkan tugas mendekati tenggat, daftar Menunggu Persetujuan Saya, serta pintasan Proyek Favorit.",
      },
      {
        heading: "Navigasi Sidebar Kiri",
        body: "Gunakan tombol '+ Buat Tugas' di sidebar Forest Green kiri atas untuk membuat tugas dari halaman mana pun. Menu 'Tugas Saya' menampilkan tugas di mana Anda adalah PIC, sedangkan 'Semua Tugas' menampilkan seluruh tugas lintas proyek sesuai hak akses Anda.",
      },
      {
        heading: "Pencarian Global di Topbar",
        body: "Kolom pencarian di bagian tengah atas langsung menyaring judul maupun deskripsi tugas secara otomatis.",
      },
    ],
  },
  {
    id: "projects-columns",
    category: "Proyek & Papan",
    title: "Membuat Proyek & Kolom Kanban Kustom",
    icon: FolderKanban,
    summary: "Pisahkan pekerjaan per proyek/divisi dan atur tahapan kolom Kanban sesuai alur kerja tim.",
    steps: [
      {
        heading: "Membuat Proyek, Template Proyek, & Kolom Data Khusus",
        body: "Klik ikon '+' di sebelah tulisan PROYEK pada sidebar kiri. Anda bisa memulai dari proyek kosong, memakai Template Siap Pakai (Onboarding HR, Pengadaan GA, Produksi Creative, Tutup Buku Accounting), atau menyimpannya sebagai Template Proyek perusahaan. Tambahkan juga Kolom Data Khusus (Custom Fields) seperti Nomor Invoice atau Nama Vendor.",
      },
      {
        heading: "Geser Urutan Kolom Langsung di Papan",
        body: "Di tampilan Papan pada sebuah proyek, seret ikon pegangan di samping nama kolom untuk menukar urutan kolom secara langsung tanpa membuka modal pengaturan. Anda juga bisa menandai proyek sebagai Favorit lewat ikon bintang.",
      },
      {
        heading: "Drag-and-Drop Urutan Tersimpan",
        body: "Di tampilan Papan, seret kartu tugas ke kolom lain atau geser naik/turun di dalam kolom yang sama. Posisi dan kolom kartu otomatis tersimpan ke database.",
      },
    ],
  },
  {
    id: "views",
    category: "Proyek & Papan",
    title: "4 Tampilan Kerja: Daftar, Papan, Timeline, & Kalender",
    icon: LayoutGrid,
    summary: "Beralih antar tampilan tanpa kehilangan konteks proyek maupun filter aktif.",
    steps: [
      {
        heading: "Daftar (List View) & Aksi Massal (Bulk Actions)",
        body: "Menampilkan tugas terkelompok per bagian/kolom layaknya spreadsheet. Centang beberapa tugas sekaligus untuk mengubah PIC, memindahkan proyek, mengganti prioritas, mengarsipkan, atau menghapus secara massal lewat bar bawah. Tersedia pula tombol Export CSV untuk membuka daftar tugas di Excel.",
      },
      {
        heading: "Papan (Board View)",
        body: "Tampilan kartu Kanban untuk memantau alur kerja secara visual. Klik '+ Tambah tugas' di bagian bawah kolom mana pun untuk input cepat.",
      },
      {
        heading: "Timeline Interaktif (Gantt) & Milestone",
        body: "Menampilkan rentang waktu tugas dari Tanggal Mulai hingga Tenggat. Seret badan bar untuk menggeser jadwal atau tarik sisi kiri/kanan bar untuk mengubah tanggal langsung. Tugas yang ditandai Milestone tampil sebagai ikon berlian target utama.",
      },
      {
        heading: "Kalender",
        body: "Menampilkan seluruh tugas yang memiliki tenggat pada kalender bulanan. Klik item tugas di tanggal mana pun untuk membuka panel detail.",
      },
    ],
  },
  {
    id: "task-drawer-subtasks",
    category: "Kolaborasi",
    title: "Panel Detail Tugas, PIC vs Kolaborator, & Subtask",
    icon: UserCheck,
    summary: "Mengedit tugas langsung di panel samping kanan tanpa membuka popup berulang.",
    steps: [
      {
        heading: "Panel Samping Kanan (Slide-Over Drawer) & Kunci Jadwal",
        body: "Klik judul tugas di tampilan mana pun untuk membuka panel detail di sisi kanan. Judul, deskripsi, PIC, proyek, prioritas, dan label dapat diubah langsung di tempat. Untuk menjaga keadilan KPI, Tanggal Mulai, Tenggat, Bobot Tugas (Poin), dan aturan Review hanya dapat diubah oleh pembuat tugas, Project Admin, atau Admin.",
      },
      {
        heading: "Alur Review & Persetujuan Hasil Kerja",
        body: "Jika tugas diaktifkan dengan opsi 'Wajib Review & Persetujuan', PIC tidak langsung menandai selesai melainkan menekan 'Ajukan Review' disertai catatan pengumpulan. Pembuat tugas atau Admin akan menerima notifikasi untuk memilih 'Setujui & Selesaikan' atau 'Minta Revisi'. Ketepatan waktu KPI dihitung berdasarkan waktu pengajuan review.",
      },
      {
        heading: "Dependensi Tugas (Menunggu Tugas Lain)",
        body: "Pada panel detail, Anda dapat menambahkan tugas pendahulu di bagian Dependensi. Selama tugas pendahulu belum selesai, tugas ini akan berstatus 'Terhalang' dan tidak dapat ditandai selesai agar urutan eksekusi tim tetap terjaga.",
      },
      {
        heading: "Perbedaan Pembuat, PIC, & Kolaborator",
        body: "Pembuat adalah orang yang membuat tugas. Penanggung Jawab (PIC) adalah 1 orang utama yang bertanggung jawab menyelesaikan tugas dan menjadi dasar penilaian KPI. Kolaborator dapat diberi izin Lihat, Komentar, atau Edit untuk membantu berdiskusi dan memantau.",
      },
      {
        heading: "Tugas Berulang (Recurring) & Duplikat Tugas",
        body: "Atur pengulangan Harian, Mingguan, atau Bulanan pada pekerjaan rutin (misalnya tutup buku, backup IT, atau rekap absensi). Saat tugas ditandai selesai, Sela otomatis membuat jadwal tugas periode berikutnya beserta subtask-nya. Gunakan ikon Duplikat di panel detail untuk menyalin tugas kapan saja.",
      },
      {
        heading: "Checklist Subtask Inline",
        body: "Di bagian Subtasks pada panel detail, ketik judul subtask baru lalu tekan Enter untuk menambahkan cepat. Centang lingkaran di sebelah subtask untuk menandainya selesai. Tugas induk tidak dapat ditandai selesai sebelum seluruh subtask aktif diselesaikan.",
      },
    ],
  },
  {
    id: "inbox-mentions",
    category: "Kolaborasi",
    title: "Kotak Masuk (Inbox) & Mention (@) di Komentar",
    icon: Inbox,
    summary: "Tetap sinkron dengan penugasan baru, komentar rekan, dan mention.",
    steps: [
      {
        heading: "Menyebut Rekan dengan @mention",
        body: "Saat menulis komentar atau balasan di panel tugas, ketik '@' diikuti nama atau username rekan. Pilih nama dari daftar yang muncul agar rekan tersebut langsung menerima notifikasi khusus di Kotak Masuk.",
      },
      {
        heading: "Mengelola Kotak Masuk & Pengingat Otomatis",
        body: "Buka menu 'Kotak Masuk' di sidebar untuk memantau penugasan baru, pengajuan review, permintaan revisi, mention, serta pengingat otomatis H-1 (24 jam sebelum tenggat) dan notifikasi keterlambatan. Klik notifikasi untuk langsung membuka panel tugas terkait.",
      },
    ],
  },
  {
    id: "archive-filters",
    category: "Organisasi",
    title: "Filter Lanjutan, Arsip, & Sampah (Pulihkan)",
    icon: Archive,
    summary: "Menjaga papan tetap bersih saat jumlah tugas semakin banyak.",
    steps: [
      {
        heading: "Filter Prioritas, Divisi, Label, & Terlambat",
        body: "Gunakan toolbar filter di atas papan/daftar untuk menyaring tugas berdasarkan PIC, Prioritas, Divisi karyawan, Label warna, atau tombol 'Terlambat' untuk fokus pada tugas yang melewati tenggat.",
      },
      {
        heading: "Mengarsipkan Tugas Selesai",
        body: "Buka panel detail tugas atau arahkan kursor ke baris tugas lalu klik ikon Arsip agar kolom Selesai tidak penuh. Klik tombol 'Arsip' di toolbar kapan saja untuk melihat kembali atau mengeluarkan tugas dari arsip.",
      },
      {
        heading: "Sampah & Pulihkan (Soft Delete)",
        body: "Tugas yang dihapus tidak langsung hilang permanen, melainkan masuk ke menu 'Sampah'. Anda bisa memulihkannya kembali (Pulihkan) atau menghapusnya secara permanen.",
      },
    ],
  },
  {
    id: "kpi-reporting",
    category: "Analitik",
    title: "Cara Kerja Pelaporan & Skor KPI Korporat",
    icon: BarChart3,
    summary: "Memahami perhitungan Output Bobot Tugas (Poin), ketepatan waktu, faktor revisi, dan keadilan skor KPI.",
    steps: [
      {
        heading: "Rumus Skor Efisiensi KPI yang Adil (0 sampai 100)",
        body: "Setiap tugas leaf (tanpa subtask) memiliki Bobot Tugas dalam satuan Poin (default 1 Poin jika tidak diisi). Hanya tugas yang sudah selesai atau sudah melewati tenggat yang masuk dalam pembagi KPI, sehingga tugas aktif yang masih on-track tidak memotong skor karyawan. Tugas yang sudah diarsipkan juga tetap dihitung dalam histori KPI dan Output Bobot Selesai.",
      },
      {
        heading: "Ketepatan Waktu Bertingkat & Faktor Kualitas Revisi",
        body: "Selesai tepat waktu (berdasarkan waktu pengajuan review atau waktu selesai <= tenggat) bernilai 100% bobot (90% bila mengalami 2x atau lebih revisi berulang). Selesai terlambat hingga 3 hari bernilai 65%, terlambat di atas 3 hari bernilai 40%. Tugas aktif terlambat hingga 3 hari terkena penalti -50%, dan di atas 3 hari -100%. Jika PIC mengajukan review sebelum tenggat, keterlambatan persetujuan atasan tidak memotong skor PIC.",
      },
      {
        heading: "Objektif Berdasarkan PIC & Editor",
        body: "Skor KPI dan Distribusi Beban Kerja hanya dihitung untuk PIC yang ditunjuk (atau kolaborator dengan izin Edit jika PIC belum diisi). Kolaborator dengan izin Lihat atau Komentar tidak terkena dampak penalti KPI.",
      },
      {
        heading: "Filter Periode, Export Excel (CSV), & Cetak PDF",
        body: "Admin dan Semi-Admin dapat memfilter laporan berdasarkan 7 Hari, 30 Hari, 90 Hari, Tahun Ini, rentang Custom, memilih anggota tim tertentu, lalu menekan tombol 'Export Excel (CSV)' atau 'Cetak / PDF' untuk laporan evaluasi bulanan.",
      },
    ],
  },
  {
    id: "journal-announcements-roles",
    category: "Lainnya",
    title: "Jurnal Harian, Pengumuman Tim, & Hak Akses Peran",
    icon: ShieldCheck,
    summary: "Fitur pendukung harian tim dan pembagian kewenangan antar peran.",
    steps: [
      {
        heading: "Menu Tools (Task Timer, Whiteboard, Matriks Prioritas, MoM A4, Acak Giliran, & Latihan Mengetik)",
        body: "Buka menu Tools di sidebar untuk menggunakan Task Timer (Timebox, Pomodoro, Stopwatch, layar penuh, dan catat durasi ke aktivitas tugas), Whiteboard tim dengan sticky note, pintasan Ctrl+Z/Ctrl+Y/Ctrl+S & export PNG, Matriks Prioritas Eisenhower otomatis, MoM standar A4 dengan Kop Perusahaan, tema tabel RGB kustom, Asisten AI penyusun notulen, dan konversi Tindak Lanjut menjadi Tugas Sela, pengacak giliran rapat, serta Latihan Mengetik korporat.",
      },
      {
        heading: "Jurnal Harian & Mood",
        body: "Gunakan menu Jurnal Harian untuk memilih mood kerja harian dan menulis catatan pribadi per tanggal. Rata-rata mood otomatis dirangkum secara agregat pada grafik Pelaporan.",
      },
      {
        heading: "Pengumuman & Jadwal Tim",
        body: "Klik tanggal pada kalender Pengumuman untuk membuat agenda rapat, deadline rilis, atau pengumuman bersama yang dapat dilihat seluruh tim.",
      },
      {
        heading: "Pembagian Peran (Admin, Semi-Admin, Employee)",
        body: "Admin memiliki akses penuh ke seluruh proyek, laporan, dan manajemen semua pengguna. Semi-Admin dapat memantau tim dan mengelola akun Employee (tidak dapat mengubah atau menghapus akun Admin). Employee fokus mengerjakan tugas yang ditugaskan serta proyek yang diikuti.",
      },
    ],
  },
]

const CATEGORIES = ["Semua", "Dasar", "Proyek & Papan", "Kolaborasi", "Organisasi", "Analitik", "Lainnya"]

export default function GuidePage() {
  const [query, setQuery] = useState("")
  const [activeCategory, setActiveCategory] = useState("Semua")
  const [openIds, setOpenIds] = useState(() =>
    GUIDE_SECTIONS.reduce((acc, s, idx) => ({ ...acc, [s.id]: idx < 2 }), {})
  )

  const toggleSection = (id) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase()
    return GUIDE_SECTIONS.filter((sec) => {
      if (activeCategory !== "Semua" && sec.category !== activeCategory) return false
      if (!q) return true
      return (
        sec.title.toLowerCase().includes(q) ||
        sec.summary.toLowerCase().includes(q) ||
        sec.steps.some(
          (st) => st.heading.toLowerCase().includes(q) || st.body.toLowerCase().includes(q)
        )
      )
    })
  }, [query, activeCategory])

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-[#edeae9] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#1F4D3A] mb-1">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Pusat Bantuan Sela · A calmer way to work.</span>
          </div>
          <h1 className="text-xl font-semibold text-[#1e1f21] tracking-tight">
            Panduan Penggunaan Aplikasi
          </h1>
          <p className="text-xs text-[#6d6e6f] mt-1">
            Pelajari alur kerja proyek, papan Kanban, subtask, @mention, arsip, hingga cara membaca skor KPI.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-[#8b8c8e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari topik panduan..."
            aria-label="Cari topik panduan"
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#cfcbca] bg-white text-xs text-[#1e1f21] placeholder:text-[#8b8c8e] focus:outline-none focus:border-[#1e1f21]"
          />
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        {CATEGORIES.map((cat) => {
          const active = activeCategory === cat
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                active
                  ? "bg-[#1F4D3A] text-[#F7F5EF] border-[#1F4D3A]"
                  : "bg-white text-[#5A6863] border-[#E5E1D6] hover:bg-[#EFECE3] hover:text-[#202B28]"
              }`}
            >
              {cat}
            </button>
          )
        })}
      </div>

      {/* Quick Shortcut Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#E5E1D6] rounded-xl p-4">
          <p className="text-xs font-semibold text-[#202B28] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#1F4D3A]" /> Focus · Alur Kerja Cepat
          </p>
          <p className="text-xs text-[#5A6863] mt-1 leading-relaxed">
            Buat Proyek di sidebar, tambahkan kolom Kanban, lalu ketik tugas baru langsung di bawah kolom atau daftar.
          </p>
        </div>
        <div className="bg-white border border-[#E5E1D6] rounded-xl p-4">
          <p className="text-xs font-semibold text-[#202B28] flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-[#D97A4A]" /> Clarity · Tips KPI Akurat
          </p>
          <p className="text-xs text-[#5A6863] mt-1 leading-relaxed">
            Selalu tetapkan 1 PIC utama, isi tenggat dan Bobot Tugas (Poin) agar metrik efisiensi tim terukur objektif.
          </p>
        </div>
        <div className="bg-white border border-[#E5E1D6] rounded-xl p-4">
          <p className="text-xs font-semibold text-[#202B28] flex items-center gap-1.5">
            <Inbox className="w-4 h-4 text-[#7DA6F7]" /> Flow · Kolaborasi Tim
          </p>
          <p className="text-xs text-[#5A6863] mt-1 leading-relaxed">
            Gunakan @mention di komentar tugas dan pantau semua pembaruan tim secara terpusat di Kotak Masuk.
          </p>
        </div>
      </div>

      {/* Accordion Guide Cards */}
      <div className="space-y-3">
        {filteredSections.length === 0 ? (
          <div className="bg-white border border-[#e5e2e1] rounded-lg py-12 text-center text-xs text-[#8b8c8e]">
            Topik yang Anda cari tidak ditemukan. Coba kata kunci lain seperti "KPI", "Kanban", atau "mention".
          </div>
        ) : (
          filteredSections.map((sec) => {
            const Icon = sec.icon
            const isOpen = query.trim().length > 0 || !!openIds[sec.id]
            return (
              <article key={sec.id} className="bg-white border border-[#e5e2e1] rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection(sec.id)}
                  aria-expanded={isOpen}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#faf9f8] transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#f5f3f3] flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Icon className="w-4 h-4 text-[#1e1f21]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-[14px] font-semibold text-[#1e1f21]">{sec.title}</h2>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#f5f3f3] text-[#6d6e6f]">
                          {sec.category}
                        </span>
                      </div>
                      <p className="text-xs text-[#6d6e6f] mt-0.5">{sec.summary}</p>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-[#6d6e6f] flex-shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#6d6e6f] flex-shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 pt-1 border-t border-[#edeae9] bg-[#fcfbfb] space-y-3">
                    {sec.steps.map((step, idx) => (
                      <div key={idx} className="pl-11">
                        <h3 className="text-[13px] font-semibold text-[#1e1f21]">{step.heading}</h3>
                        <p className="text-xs text-[#6d6e6f] mt-1 leading-relaxed">{step.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            )
          })
        )}
      </div>
    </div>
  )
}
