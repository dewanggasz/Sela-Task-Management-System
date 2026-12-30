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
  Wrench,
  SlidersHorizontal,
  MessageSquareWarning,
  DatabaseBackup,
  FolderArchive,
  Vote,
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
        body: "Gunakan tombol '+ Buat Tugas' di sidebar kiri atas untuk membuat tugas dari halaman mana pun. Menu 'Tugas Saya' menampilkan tugas di mana Anda adalah PIC, sedangkan 'Semua Tugas' menampilkan seluruh tugas lintas proyek sesuai hak akses Anda.",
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
        heading: "Papan (Board View) & Cover Gambar Kartu",
        body: "Tampilan kartu Kanban untuk memantau alur kerja secara visual. Lampiran gambar pertama pada tugas otomatis tampil sebagai Card Cover thumbnail di atas kartu beserta jumlah lampirannya. Klik '+ Tambah tugas' di bagian bawah kolom mana pun untuk input cepat.",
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
        heading: "Membuat Tugas Lengkap: Template, Upload Langsung, Subtask Awal, & Rich Text",
        body: "Saat membuka form '+ Buat Tugas', Anda bisa memilih Template Tugas Satuan (seperti Pengajuan SPH Vendor, Permintaan Desain, Onboarding HR, atau Audit Rutin IT/Site) maupun menyimpan isian Anda menjadi template tim baru. Anda juga bisa menulis deskripsi berformat (tebal, daftar poin, bernomor, kutipan), menambahkan daftar Subtask awal & Tugas Prasyarat, memilih PIC dengan pengelompokan otomatis anggota proyek, serta langsung menyeret/mengunggah file PDF, DOCX, atau gambar sebelum menekan 'Buat Tugas'.",
      },
      {
        heading: "Panel Samping Kanan (Slide-Over Drawer) & Kunci Jadwal",
        body: "Klik judul tugas di tampilan mana pun untuk membuka panel detail di sisi kanan. Judul, deskripsi Rich Text, PIC, proyek, prioritas, dan label dapat diubah langsung di tempat. Untuk menjaga keadilan KPI, Tanggal Mulai, Tenggat, Bobot Tugas (Poin), dan aturan Review hanya dapat diubah oleh pembuat tugas, Project Admin, atau Admin.",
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
    summary: "Tetap sinkron dengan penugasan baru, komentar rekan, keluhan, dan mention.",
    steps: [
      {
        heading: "Menyebut Rekan dengan @mention",
        body: "Saat menulis komentar atau balasan di panel tugas, ketik '@' diikuti nama atau username rekan. Pilih nama dari daftar yang muncul agar rekan tersebut langsung menerima notifikasi khusus di Kotak Masuk.",
      },
      {
        heading: "Mengelola Kotak Masuk & Pengingat Otomatis",
        body: "Buka menu 'Kotak Masuk' di sidebar untuk memantau penugasan baru, pengajuan review, permintaan revisi, tanggapan keluhan, mention, serta pengingat otomatis H-1 (24 jam sebelum tenggat) dan notifikasi keterlambatan. Klik notifikasi untuk langsung membuka panel tugas terkait.",
      },
    ],
  },
  {
    id: "tools-mom-suite",
    category: "Tools & MoM",
    title: "Tools Fokus, Whiteboard Pintasan, & MoM Standar A4",
    icon: Wrench,
    summary: "Gunakan Task Timer, Whiteboard kolaboratif, MoM A4 ber-Kop dengan Asisten AI, Acak Giliran, dan Latihan Mengetik.",
    steps: [
      {
        heading: "Task Timer & Matriks Prioritas Eisenhower",
        body: "Gunakan Task Timer (Timebox, Pomodoro, Stopwatch) dengan mode layar penuh dan alarm lembut; durasi fokus yang selesai bisa dicatat langsung ke riwayat aktivitas tugas Sela. Tab Matriks Prioritas mengelompokkan tugas aktif Anda secara otomatis ke 4 kuadran Eisenhower.",
      },
      {
        heading: "Whiteboard Mode Layar Penuh, Pintasan Keyboard, & Auto-Save",
        body: "Gambar diagram alur, garis, panah, teks, dan Sticky Notes bersama tim. Klik tombol 'Layar Penuh' (atau tekan tombol F, lalu Esc untuk keluar) agar kanvas melebar penuh ke seluruh layar saat rapat atau brainstorming. Gunakan pintasan Ctrl+Z (Undo), Ctrl+Y (Redo), Ctrl+S (Simpan), serta tombol cepat alat. Draft papan otomatis tersimpan di browser agar tidak hilang saat ter-refresh, dan hasil akhir dapat diunduh sebagai PNG.",
      },
      {
        heading: "MoM (A4): Kop Perusahaan, 6 Pilihan Font, Tema RGB, & Asisten AI",
        body: "Susun Minutes of Meeting standar A4 (210 x 297 mm) lengkap dengan Kop A4 Full-Page atau Header/Footer terpisah, 6 pilihan jenis huruf (Manrope, Plus Jakarta Sans, Inter, Roboto, Merriweather, Georgia), serta warna tabel preset atau Custom RGB. Tempel catatan kasar ke panel Asisten AI (atau klik Format Otomatis) untuk merapikannya otomatis menjadi tabel topik dan Tindak Lanjut.",
      },
      {
        heading: "Tindak Lanjut (Action Items) -> Tugas Sela & Dokumentasi Evidence",
        body: "Setiap rencana aksi pada bagian 3. Tindak Lanjut bisa dikonversi menjadi Tugas resmi di Sela hanya dalam 1 klik (lengkap dengan PIC dan target tanggal). Pada bagian 4. Evidence, unggah foto/tangkapan layar rapat, atur apakah ingin menampilkan keterangan kecil di bawah tiap gambar, sesuaikan skala gambar di Preview A4 (35% sampai 100%), lalu klik 'Unduh PDF A4' untuk langsung mengunduh file PDF multi-halaman tanpa popup print.",
      },
      {
        heading: "Acak Giliran Rapat & Latihan Mengetik Korporat",
        body: "Gunakan Acak Giliran untuk memilih urutan pembicara standup harian dari anggota tim lengkap dengan timer bicara, serta Latihan Mengetik untuk mengasah kecepatan (WPM) dan akurasi mengetik dalam bahasa Indonesia, Inggris, maupun angka.",
      },
    ],
  },
  {
    id: "documents-archive",
    category: "Kolaborasi",
    title: "Arsip & Modul Dokumen (Folder, Hak Akses, & Notifikasi)",
    icon: FolderArchive,
    summary: "Simpan SOP, modul kerja, dan file tim dalam folder bertingkat dengan kontrol izin per orang.",
    steps: [
      {
        heading: "Membuat Folder Bertingkat & Mengatur Hak Akses",
        body: "Buka menu 'Arsip & Modul' di sidebar lalu klik 'Folder Baru'. Anda dapat memilih akses 'Semua Pengguna' atau 'Pengguna Tertentu' dan menentukan izin masing-masing orang (Lihat saja atau Edit/Unggah). Anggota yang diberi akses langsung menerima notifikasi di Kotak Masuk.",
      },
      {
        heading: "Mengunggah Dokumen, Pratinjau Langsung, & Unduh Aman",
        body: "Klik 'Unggah Dokumen' untuk menambahkan PDF, Word, Excel, PowerPoint, gambar, CSV, TXT, atau ZIP (maksimal 10 MB). Klik judul atau ikon mata untuk membuka pratinjau gambar layar penuh maupun penampil PDF langsung di halaman. Saat dokumen baru diunggah, seluruh pengguna yang memiliki izin akses otomatis mendapat notifikasi.",
      },
    ],
  },
  {
    id: "team-polls",
    category: "Kolaborasi",
    title: "Polling Tim, Polling Media (Preview), & Export PDF",
    icon: Vote,
    summary: "Ambil keputusan tim secara cepat dengan polling teks maupun voting gambar/dokumen lengkap dengan rekap PDF.",
    steps: [
      {
        heading: "Membuat Polling Teks atau Polling Media",
        body: "Buka menu 'Polling Tim' di sidebar lalu klik '+ Buat Polling Baru'. Tulis pertanyaan (misal: 'Tahun 2027 mau outing ke mana?' atau pemilihan desain), atur opsi pilihan tunggal/multi-pilihan, mode anonim, dan batas waktu tutup. Pada setiap opsi jawaban, Anda bisa melampirkan gambar atau dokumen PDF/Office agar peserta bisa meninjaunya terlebih dahulu.",
      },
      {
        heading: "Memilih Peserta, Pratinjau Media, & Memberikan Suara",
        body: "Tentukan apakah polling ditujukan untuk Semua Pengguna atau Peserta Tertentu (tersedia pilih cepat per divisi). Peserta yang diundang menerima notifikasi di Kotak Masuk. Sebelum memilih, peserta bisa mengklik tombol 'Lihat' / 'Pratinjau' pada gambar atau dokumen opsi, lalu menekan 'Kirim Pilihan'.",
      },
      {
        heading: "Menutup Polling & Mengunduh Hasil PDF",
        body: "Pembuat polling atau Admin dapat menekan 'Tutup Polling' kapan saja; sistem langsung mengirim ringkasan pilihan teratas ke Kotak Masuk seluruh peserta. Klik 'Unduh Hasil PDF' pada kartu polling mana pun untuk mengunduh laporan rekap A4 lengkap berisi persentase suara, grafik batang, gambar opsi, dan daftar pemilih (untuk polling non-anonim).",
      },
    ],
  },
  {
    id: "complaints-support",
    category: "Kolaborasi",
    title: "Pengajuan Keluhan & Masukan ke Admin",
    icon: MessageSquareWarning,
    summary: "Laporkan kendala teknis, akses akun, atau saran perbaikan langsung kepada Administrator.",
    steps: [
      {
        heading: "Membuat Tiket Keluhan Baru",
        body: "Buka menu 'Pengajuan Keluhan' di sidebar lalu klik '+ Ajukan Keluhan Baru'. Isi Judul, Kategori, Tingkat Urgensi, Kronologi, dan lampirkan screenshot jika diperlukan. Sistem menerbitkan kode tiket unik (KLH-YYYYMM-XXXX) dan langsung mengirim notifikasi ke Admin.",
      },
      {
        heading: "Melacak Status & Tanggapan Resmi Admin",
        body: "Anda dapat memantau perubahan status tiket (Menunggu, Diproses, Selesai, atau Ditolak) dan membaca tanggapan resmi Admin di halaman yang sama. Saat Admin memberikan tanggapan, notifikasi juga otomatis masuk ke Kotak Masuk Anda.",
      },
    ],
  },
  {
    id: "settings-profile-theme",
    category: "Pengaturan & Admin",
    title: "Pengaturan Ruang Kerja, 6 Tema Warna, & 16 Avatar Lucu",
    icon: SlidersHorizontal,
    summary: "Personalisasi tampilan Sela agar paling nyaman di mata dan pilih karakter avatar profil Anda.",
    steps: [
      {
        heading: "Memilih Tema Tampilan & Preferensi Kerja",
        body: "Buka menu 'Pengaturan' di sidebar atau dropdown akun pojok kanan atas. Pilih salah satu dari 6 tema warna (Sela Forest, Ocean Executive, Slate Charcoal, Terracotta Warm, Plum Studio, atau Teal Calm) dengan pratinjau langsung. Anda juga dapat mengatur halaman awal saat login, kepadatan baris tabel (Nyaman/Ringkas), ukuran teks, suara alarm timer, mode hemat animasi, serta melihat daftar hak akses akun Anda.",
      },
      {
        heading: "Foto Profil & 16 Pilihan Avatar Ilustrasi Lucu",
        body: "Buka 'Profil & Avatar' (klik foto Anda di pojok kiri bawah atau kanan atas). Anda dapat mengunggah foto sendiri atau cukup klik 1 kali salah satu dari 16 karakter ilustrasi lucu Sela (seperti Kucing Teh, Panda Fokus, Rubah Kreatif, Kapibara Tenang, hingga Astronot Sela) yang langsung tampil di seluruh aplikasi.",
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
        heading: "Filter Periode, Grafik Lengkap Semua Anggota, Export Excel (CSV), & Cetak PDF",
        body: "Pengguna yang memiliki izin 'Lihat Analisis KPI Semua User' dapat memantau grafik Skor Efisiensi KPI dan Beban Kerja seluruh anggota tim secara lengkap dalam layout horizontal tanpa terpotong, memfilter berdasarkan 7 Hari, 30 Hari, 90 Hari, Tahun Ini, atau rentang Custom, lalu menekan 'Export Excel (CSV)' atau 'Cetak / PDF' untuk bahan evaluasi rapat.",
      },
    ],
  },
  {
    id: "admin-permissions-logs-backup",
    category: "Pengaturan & Admin",
    title: "Kontrol Admin: Hak Akses 23 Checkbox, Reset Password, Log & Backup",
    icon: DatabaseBackup,
    summary: "Tata kelola pengguna, audit keamanan aktivitas & error server, serta cadangan database oleh Administrator.",
    steps: [
      {
        heading: "Mengatur Hak Akses Granular per Pengguna (23 Checkbox)",
        body: "Di menu 'Tim & Pengguna', Admin dapat menekan tombol 'Hak Akses' pada pengguna mana pun untuk mencentang atau mencabut 23 izin spesifik dalam 6 kategori (termasuk izin analisis KPI semua user, pengumuman, keluhan, Kop A4, Arsip & Modul, Polling Tim, hingga log & backup). Tersedia preset cepat Employee, Semi-Admin, Centang Semua, dan Reset ke Default Role.",
      },
      {
        heading: "Reset / Ganti Password Pengguna Lain",
        body: "Tekan ikon kunci pada baris pengguna di menu 'Tim & Pengguna' untuk mengatur password baru, membuat password acak 1 klik, serta mencentang opsi keluar dari seluruh sesi login aktif pengguna tersebut.",
      },
      {
        heading: "Log Aktivitas Lengkap & Log Error Server",
        body: "Menu 'Log & Backup Sistem' memungkinkan Admin mencari dan memfilter seluruh jejak aktivitas pengguna (login berhasil/gagal, perubahan tugas/proyek/akun, keluhan, penolakan upload berbahaya, hingga error sistem) berdasarkan kata kunci, kategori, level, pengguna, dan periode tanggal. Tab 'Log Error Server' menampilkan catatan error terbaru dari server secara cepat tanpa membebani memori.",
      },
      {
        heading: "Backup Database (.SQL) & Backup Penuh + Media (.ZIP)",
        body: "Pada tab 'Backup & Cadangan Data', Admin dapat membuat salinan database MySQL (.SQL) maupun arsip lengkap database + file unggahan (.ZIP) ke penyimpanan privat server, mengunduhnya kapan saja untuk arsip eksternal, atau menghapus arsip lama.",
      },
    ],
  },
  {
    id: "journal-announcements",
    category: "Lainnya",
    title: "Jurnal Harian & Pengumuman Tim",
    icon: ShieldCheck,
    summary: "Catat refleksi kerja harian dan kelola jadwal pengumuman bersama.",
    steps: [
      {
        heading: "Jurnal Harian & Mood",
        body: "Gunakan menu Jurnal Harian untuk memilih mood kerja harian dan menulis catatan pribadi per tanggal. Rata-rata mood otomatis dirangkum secara agregat pada grafik Pelaporan.",
      },
      {
        heading: "Pengumuman & Jadwal Tim (Semua Pengguna atau Penerima Tertentu)",
        body: "Klik tanggal pada kalender Pengumuman untuk membuat agenda rapat atau pengumuman baru. Pembuat dapat memilih membagikan ke Semua Pengguna maupun ke pengguna tertentu saja, dan penerima otomatis menerima notifikasi di Kotak Masuk.",
      },
    ],
  },
]

const CATEGORIES = ["Semua", "Dasar", "Proyek & Papan", "Kolaborasi", "Tools & MoM", "Organisasi", "Analitik", "Pengaturan & Admin", "Lainnya"]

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
            Pelajari alur kerja proyek, papan Kanban, Tools & MoM A4, pengajuan keluhan, tema tampilan, hak akses, hingga skor KPI.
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
            Buat Proyek di sidebar, tambahkan kolom Kanban, lalu manfaatkan menu Tools (Timer, Whiteboard, MoM A4) untuk eksekusi harian.
          </p>
        </div>
        <div className="bg-white border border-[#E5E1D6] rounded-xl p-4">
          <p className="text-xs font-semibold text-[#202B28] flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-[#D97A4A]" /> Clarity · Tips KPI & Akses
          </p>
          <p className="text-xs text-[#5A6863] mt-1 leading-relaxed">
            Tetapkan 1 PIC utama beserta tenggat & Bobot Poin agar KPI akurat, dan cek menu Pengaturan untuk memilih tema warna ternyaman.
          </p>
        </div>
        <div className="bg-white border border-[#E5E1D6] rounded-xl p-4">
          <p className="text-xs font-semibold text-[#202B28] flex items-center gap-1.5">
            <Inbox className="w-4 h-4 text-[#7DA6F7]" /> Flow · Kolaborasi & Bantuan
          </p>
          <p className="text-xs text-[#5A6863] mt-1 leading-relaxed">
            Gunakan @mention di komentar, pantau Kotak Masuk, dan kirim tiket lewat Pengajuan Keluhan kapan pun butuh bantuan Admin.
          </p>
        </div>
      </div>

      {/* Accordion Guide Cards */}
      <div className="space-y-3">
        {filteredSections.length === 0 ? (
          <div className="bg-white border border-[#e5e2e1] rounded-lg py-12 text-center text-xs text-[#8b8c8e]">
            Topik yang Anda cari tidak ditemukan. Coba kata kunci lain seperti "MoM", "Backup", "Tema", atau "KPI".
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
