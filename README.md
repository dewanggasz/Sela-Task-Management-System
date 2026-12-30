<p align="center">
  <img src="taskwise-client/public/brand/sela-logo-green.svg" width="240" alt="Sela Logo" />
</p>

<p align="center">
  <strong>A calmer way to work. Make room for meaningful work.</strong><br />
  Focus · Clarity · Flow
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Backend-Laravel_12-1F4D3A?style=for-the-badge&logo=laravel&logoColor=white" alt="Laravel 12" />
  <img src="https://img.shields.io/badge/Frontend-React_19_+_Vite_7-202B28?style=for-the-badge&logo=react&logoColor=A7C4B2" alt="React 19" />
  <img src="https://img.shields.io/badge/Styling-Tailwind_CSS_4-5A8F73?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Database-MySQL_8_(InnoDB)-7DA6F7?style=for-the-badge&logo=mysql&logoColor=202B28" alt="MySQL 8" />
</p>

---

# Sela: Workspace Manajemen Tugas, Tools Korporat & KPI Tim

**Sela** adalah platform manajemen proyek, kolaborasi tugas, utilitas kerja korporat, dan analitik KPI berbasis web yang menggabungkan pengalaman kerja ala **Asana & Trello** dengan kontrol hak akses granular, audit keamanan, dan sistem penilaian kinerja yang adil.

Dirancang untuk pemakaian tim lintas divisi (Executive, Management, IT, HR, Accounting, Creative, GA, QA, hingga Operasional) dengan identitas visual tenang (Forest Green, Sage Green, Warm Cream) beserta 6 pilihan tema warna personal.

## Fitur Utama

### 1. Beranda Personal (*Home*) & Ruang Kerja Multi-Proyek
- **Beranda Personal:** Sapaan harian, 4 kartu ringkasan (`Jatuh Tempo 7 Hari`, `Terlambat`, `Menunggu Persetujuan`, `Selesai Minggu Ini`), tab tugas prioritas (`Mendatang`, `Terlambat`, `Selesai`), daftar **Menunggu Persetujuan Saya**, serta pintasan **Proyek Favorit**.
- **Proyek & Kolom Kanban Kustom:** Pisahkan pekerjaan per proyek/divisi dengan kolom tahapan yang bisa diatur sendiri dan digeser urutannya langsung di papan.
- **Template Proyek & Duplikasi:** Simpan proyek sebagai template, duplikat proyek/tugas (beserta subtask-nya), atau gunakan **4 Template Siap Pakai** (Onboarding HR, Pengadaan GA, Produksi Creative, Tutup Buku Accounting).
- **Custom Fields per Proyek & Milestone:** Tambahkan kolom data khusus (Teks, Angka, Pilihan, Tanggal) sesuai kebutuhan divisi, serta penanda **Milestone** (ikon berlian) di Timeline dan kartu.

### 2. Empat Tampilan Kerja, Pembuatan Tugas Lengkap, & Kontrol Eksekusi Enterprise
- **Pembuatan Tugas Setara Asana & Trello:**
  - **Template Tugas Satuan (*Task Templates*):** Tersedia 4 template tugas siap pakai (Pengajuan SPH Vendor, Permintaan Desain Creative, Onboarding HR, Audit IT/Site) untuk mengisi otomatis judul, deskripsi terformat, bobot poin, aturan review, dan checklist subtask dalam 1 klik, serta tombol *Simpan sebagai Template* untuk kebutuhan tim.
  - **Upload Lampiran Langsung Saat Membuat Tugas:** Area *Drag & Drop* multi-file (PDF, DOCX, XLSX, PNG, JPG hingga 5 MB/file) dengan preview thumbnail dan tautan dokumen langsung sebelum klik simpan.
  - **Checklist / Subtask Awal Atomik & Dependensi Langsung:** Tambahkan beberapa subtask awal (plus PIC masing-masing) dan tugas prasyarat (*Blocked By*) langsung saat membuat tugas dalam 1 transaksi database.
  - **Rich Text Editor (TipTap + DOMPurify):** Deskripsi tugas mendukung format tebal, miring, coret, daftar poin, daftar bernomor, dan kutipan yang tersanitasi aman dari XSS.
  - **Smart Filter PIC & Induk Tugas per Proyek:** Dropdown PIC memprioritaskan anggota proyek terpilih di bagian atas (`optgroup`), dan daftar Induk Tugas/Prasyarat tersaring otomatis sesuai proyek.
- **Daftar (*List View*) + Bulk Actions:** Kelompokkan tugas per bagian, tambah tugas cepat secara inline, dan centang beberapa tugas sekaligus untuk mengubah PIC, pindah proyek, prioritas, arsip, atau hapus massal.
- **Papan (*Board View*) + Card Cover:** Drag-and-drop antar kolom maupun reordering urutan kartu yang tersimpan permanen di database, lengkap dengan **Card Cover thumbnail** otomatis dari lampiran gambar pertama dan badge jumlah lampiran ala Trello.
- **Timeline Interaktif (*Gantt*):** Geser badan bar atau tarik tepi kiri/kanan bar untuk menjadwalkan ulang `Tanggal Mulai` dan `Tenggat` langsung di layar.
- **Kalender Tugas:** Pantau seluruh tenggat kerja dalam tampilan kalender bulanan.
- **Panel Detail Samping (*Slide-Over Drawer*):** Edit inline, checklist subtask cepat, lampiran file & tautan, komentar berantai dengan `@mention`, dan riwayat aktivitas.
- **Alur Review & Persetujuan (*Approval Workflow*):** Opsi `Wajib Review` agar PIC mengajukan hasil kerja, lalu pembuat tugas atau atasan memilih **Setujui & Selesaikan** atau **Minta Revisi** (tercatat di penghitung revisi).
- **Kunci Tenggat & Bobot Tugas (Anti-Manipulasi KPI):** Hanya Pembuat Tugas, Project Admin, Semi-Admin, atau Admin yang dapat mengubah tenggat, tanggal mulai, bobot poin, dan aturan review.
- **Dependensi Tugas (*Blocked By*) & Optimistic Locking (`409`):** Cegah penyelesaian tugas selama tugas prasyarat belum selesai (dengan deteksi dependensi melingkar) dan cegah timpaan editan bersamaan antar pengguna.
- **Tugas Berulang (*Recurring Tasks*):** Pengulangan Harian, Mingguan, atau Bulanan yang otomatis membuat jadwal berikutnya saat tugas ditandai selesai.

### 3. Tools, Arsip & Modul Dokumen, serta Polling Tim
- **Arsip & Modul Dokumen:** Repositori dokumen dan modul perusahaan dengan **folder bertingkat**, pengaturan **hak akses per orang** (`Semua Pengguna` atau `Pengguna Tertentu` dengan izin `Lihat` / `Edit`), **pratinjau langsung** (Lightbox gambar & penampil PDF inline), penghitung unduhan, serta **notifikasi otomatis ke Kotak Masuk** bagi pengguna yang memiliki akses saat folder dibagikan atau dokumen baru diunggah.
- **Polling Tim & Polling Media + Export PDF:** Buat polling pertanyaan teks (seperti *"Tahun 2027 mau outing ke mana?"*) maupun **polling media** dengan lampiran gambar/PDF/dokumen per opsi yang dapat dilihat dalam **mode pratinjau** sebelum peserta memilih. Mendukung pilihan tunggal/multi-pilihan, mode anonim, batas waktu tutup otomatis, pemilihan peserta (**Semua Tim** atau **Peserta Tertentu** dengan pilih cepat per divisi), notifikasi Kotak Masuk saat diundang dan saat polling ditutup, serta tombol **Unduh Hasil PDF (A4)**.
- **Task Timer:** Mode Timebox, Pomodoro, & Stopwatch dengan mode layar penuh, alarm lembut, pencatatan durasi langsung ke aktivitas tugas Sela, dan tahan refresh.
- **Whiteboard Tim (Mode Layar Penuh):** Papan sketsa interaktif dengan alat pena, bentuk diagram, teks, Sticky Notes, **mode Layar Penuh** (tombol & pintasan `F` / `Esc`), pintasan keyboard (`Ctrl+Z`, `Ctrl+Y`, `Ctrl+S`, tombol huruf cepat), penyimpanan ke database, auto-save draft, dan ekspor PNG.
- **Matriks Prioritas (Eisenhower):** 4 kuadran prioritas otomatis terhubung langsung ke tugas aktif pengguna.
- **MoM Standar A4 (*Minutes of Meeting*):**
  - Manajemen **Kop Surat / Header / Footer ukuran A4** (Full-Page A4 atau Header & Footer terpisah) dengan pengaturan margin aman.
  - **6 Pilihan Font Korporat** (*Manrope*, *Plus Jakarta Sans*, *Inter*, *Roboto*, *Merriweather*, *Georgia*) dan **Tema Tabel + Custom RGB**.
  - **Asisten AI Penyusun MoM** (mengubah catatan mentah/transkrip menjadi tabel topik & tindak lanjut rapi) + **Format Otomatis** offline.
  - **Konversi Tindak Lanjut (Action Items) -> Tugas Sela** dalam 1 klik.
  - **Dokumentasi Rapat (Evidence)** dengan slider pengatur ukuran (`35%-100%`), tombol ganti gambar, serta centang opsional keterangan kecil di bawah setiap gambar.
  - **Unduh PDF A4 Langsung (Multi-Halaman)** tanpa popup print browser dan bebas halaman akhir kosong, plus auto-save draft anti-hilang saat refresh.
- **Acak Giliran Rapat:** Pengacak urutan standup dari daftar anggota tim disertai timer bicara per peserta.
- **Latihan Mengetik (*Typing Exercise*):** Latihan kecepatan mengetik korporat (Indonesia, Inggris, Angka) dengan skor WPM, akurasi, dan rekor pribadi.

### 4. Pelaporan, KPI Korporat, & Ekspor Data
- **Mesin KPI Korporat & Grafik Lengkap Semua Anggota:** Menilai kinerja berdasarkan **Bobot Tugas (Poin)**, ketepatan waktu bertingkat (`submitted_at` / `completed_at` dalam zona waktu `Asia/Jakarta`), faktor revisi, dan tetap menyimpan histori tugas yang diarsipkan. Grafik *Skor Efisiensi KPI per Anggota* dan *Beban Kerja per Anggota Tim* menggunakan layout horizontal dinamis yang menampilkan **seluruh anggota tim tanpa terpotong**. Tugas aktif yang masih *on-track* tidak memotong skor KPI.
- **Ekspor Laporan:** Unduh **Daftar Tugas** maupun **Rekap KPI Bulanan** dalam format **CSV (siap buka di Microsoft Excel)** serta fitur **Cetak / Simpan PDF** siap rapat.
- **Kotak Masuk (*Inbox*), Pengumuman Fleksibel, & Pengingat Otomatis:** Notifikasi terpusat untuk penugasan, review, revisi, `@mention`, keluhan, berbagi folder/dokumen Arsip & Modul, undangan/penutupan Polling Tim, serta **Pengumuman Tim** yang bisa dikirim ke **Semua Pengguna** atau **Penerima Tertentu** saja (otomatis masuk ke tab Pengumuman di Kotak Masuk penerima), ditambah scheduler pengingat H-1 dan keterlambatan (`php artisan tasks:send-reminders`).

### 5. Tata Kelola Admin, Keamanan, Keluhan, & Personalisasi Pengguna
- **Matriks Hak Akses Granular (23 Checkbox Permission):** Admin dapat mengatur izin per pengguna secara mendetail dalam 6 kategori (Tugas & Proyek, Analitik KPI, Pengumuman & Keluhan, Tools, Arsip & Polling, Manajemen Pengguna, serta Log & Backup) lengkap dengan preset role.
- **Reset Password Pengguna oleh Admin:** Admin dapat mereset atau mengganti password akun lain, membuat password acak 1 klik, serta mencabut seluruh sesi login aktif pengguna tersebut.
- **Log Aktivitas Lengkap & Error Log Server (Khusus Admin):** Mencatat seluruh aktivitas mutasi data, autentikasi (login berhasil/gagal, logout), penolakan keamanan upload, dan exception server, dilengkapi pencarian cepat, filter kategori/level/pengguna/tanggal, pembaca `laravel.log` hemat RAM, dan pembersih log lama (`> 30 hari`).
- **Backup Database & Media (Khusus Admin):** Pembuatan cadangan `.SQL` (streaming PDO per chunk) maupun `.ZIP` penuh (Database + Media) ke direktori privat server dengan tombol unduh & hapus aman.
- **Pengajuan Keluhan Pengguna -> Admin:** Sistem tiket keluhan (`KLH-YYYYMM-XXXX`) lengkap dengan kategori, tingkat urgensi, lampiran screenshot, notifikasi otomatis ke Admin, serta tanggapan resmi & pelacakan status.
- **Keamanan Upload 6 Lapis (`SecureUploadService`):** Validasi MIME asli (`finfo`), batas dimensi (`getimagesize`), re-encoding gambar via PHP GD (menghapus EXIF/polyglot/PHP shell), pemblokiran ekstensi ganda & skrip, proteksi `.htaccess` storage publik, dan rate-limiting (`throttle:uploads`).
- **Pengaturan Ruang Kerja & 6 Tema Warna:** Setiap pengguna dapat memilih tema tampilan (*Sela Forest*, *Ocean Executive*, *Slate Charcoal*, *Terracotta Warm*, *Plum Studio*, *Teal Calm*), halaman awal, kepadatan baris, ukuran teks, mode hemat animasi, suara timer, serta melihat hak akses akun secara transparan.
- **16 Pilihan Avatar Ilustrasi Lucu:** Pengguna dapat memasang salah satu dari 16 karakter ilustrasi bawaan Sela di halaman Profil (100% lokal/offline) atau mengunggah foto sendiri.

## Optimasi Performa & Integritas Data
- **Code Splitting (`React.lazy` + Vite `manualChunks`):** Seluruh halaman dan pustaka berat (`Three.js`, `Recharts`, `TipTap`, `@dnd-kit`, `jsPDF` + `html-to-image`) dimuat secara *lazy* hanya saat dibutuhkan.
- **Zero N+1, Composite Indexes, & Schema Hygiene:** Cache peran proyek per request di `TaskPolicy`, composite index pada `tasks`, `task_activities`, `task_comments`, `announcements`, `task_templates`, `app_notifications`, `system_logs`, dan `complaints`, kolom `task_activities.description` bertipe `TEXT`, serta penyeragaman kolom waktu KPI `DATETIME` (WIB `Asia/Jakarta`).
- **Transaksi Atomik & Anti-Refetch SPA:** Pembuatan/edit tugas + subtask awal + kolaborator dan auto-spawn tugas berulang dibungkus `DB::transaction()` (dengan kunci atomik & notifikasi `DB::afterCommit`), sementara sidebar SPA tidak lagi melakukan refetch metadata berulang saat berpindah tab.
- **Silent Background Sync & Debounced Search:** Polling ringan (`/v1/notifications/unread-count`), pencarian debounced `350ms`, dropdown induk tugas ultra-ringan, dan tail log server hemat memori (`96 KB`).

## Dokumentasi Lengkap

| Dokumen | Isi Panduan |
|---|---|
| [Panduan Instalasi Lokal](docs/INSTALL-LOCAL.md) | Cara install dan menjalankan Sela di laptop (Windows WAMP/XAMPP/Laragon, macOS, Linux) termasuk ekstensi GD/Zip dan konfigurasi opsional Asisten AI |
| [Panduan Deploy ke Server](docs/DEPLOY-SERVER.md) | Cara publish ke server produksi (Nginx/Apache, `.env` produksi, keamanan storage, build React, cron scheduler, backup, & update) |
| [Panduan Alur Kerja, Hak Akses & Formula KPI](docs/KPI-AND-WORKFLOW.md) | Penjelasan 23 hak akses granular, rumus KPI Korporat, alur review, Arsip & Modul, Polling Tim, keamanan upload, dan daftar endpoint API lengkap |

## Ringkasan Quick Start (Lokal)

```bash
# 1. Clone repository
git clone https://github.com/dewanggasz/Sela-Task-Management-System.git
cd Sela-Task-Management-System

# 2. Setup Backend (Laravel)
composer install
cp .env.example .env
php artisan key:generate
# Sesuaikan DB_DATABASE, DB_USERNAME, DB_PASSWORD di file .env
php artisan migrate
php artisan db:seed --class=DemoDataSeeder
php artisan storage:link

# 3. Setup Frontend (React + Vite)
cd taskwise-client
npm install
cp .env.example .env
cd ..

# 4. Jalankan kedua server (di 2 terminal terpisah)
php artisan serve --host=127.0.0.1 --port=8000
# Terminal 2:
cd taskwise-client && npm run dev
```

Buka `http://localhost:5173` di browser dan login menggunakan akun dari seeder (misalnya `rizal` / `rizal@2026`). Detail lengkap konfigurasi ada di [docs/INSTALL-LOCAL.md](docs/INSTALL-LOCAL.md).

## Struktur Direktori Utama

```text
Sela-Task-Management-System/
├── app/
│   ├── Console/Commands/        # Scheduler pengingat tenggat otomatis
│   ├── Http/
│   │   ├── Controllers/Api/V1/  # REST API (Home, Tasks, Projects, Documents, Polls, KPI, Tools, Complaints, AdminSystem, dll.)
│   │   └── Middleware/          # AuditActivityMiddleware (pencatatan log aktivitas otomatis)
│   ├── Models/                  # User, Task, Project, DocumentFolder, Document, Poll, MeetingNote, SystemLog, Complaint, dll.
│   ├── Observers/               # Audit trail tugas & auto-update progress
│   ├── Policies/                # Otorisasi granular & kunci jadwal/bobot
│   ├── Services/                # TaskProgressService, SecureUploadService, SystemLogService, DatabaseBackupService
│   └── Support/                 # Permissions (katalog 23 hak akses & preferensi default)
├── database/
│   ├── migrations/              # Skema lengkap + composite indexes
│   └── seeders/                 # DemoDataSeeder (17 akun tim + 6 label bersih)
├── docs/                        # Panduan Lokal, Server, dan KPI/Workflow
├── routes/                      # api.php & console.php (hourly reminders)
├── storage/app/
│   ├── private/backups/         # Penyimpanan privat arsip Backup (.SQL / .ZIP)
│   └── public/.htaccess         # Proteksi anti-eksekusi PHP pada folder media unggahan
└── taskwise-client/             # Frontend SPA React 19 + Vite 7 + Tailwind 4
    ├── public/
    │   ├── avatars/             # 16 aset SVG avatar ilustrasi lucu Sela
    │   └── brand/               # Aset resmi logo Sela (SVG)
    └── src/
        ├── components/          # Layout, TaskDrawer, TaskForm, Timeline, ProjectModal, tools/*
        ├── pages/               # Home, Tasks, Inbox, Tools, Documents, Polls, Statistics, Complaints, AdminControl, Settings, Profile, Guide
        ├── services/api.js      # Axios client + resolveMediaUrl + 401 interceptor
        └── utils/               # exportMomPdf.js, exportPollPdf.js & userPreferences.js
```

## Tech Stack

- **Backend:** PHP 8.2+ (`gd`, `fileinfo`, `zip`, `pdo_mysql`), Laravel 12, Laravel Sanctum (Bearer Token Auth), MySQL 8 (InnoDB)
- **Frontend:** React 19, Vite 7, Tailwind CSS 4, Lucide Icons, `@dnd-kit`, Recharts, TipTap, GSAP, Three.js (lazy), `jsPDF` + `html-to-image` (lazy)
