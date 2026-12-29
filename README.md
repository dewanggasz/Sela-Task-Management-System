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

# Sela: Workspace Manajemen Tugas & KPI Tim

**Sela** adalah aplikasi manajemen proyek, kolaborasi tugas, dan analitik KPI korporat berbasis web yang menggabungkan pengalaman kerja ala **Asana & Trello** dengan sistem penilaian kinerja yang adil dan transparan.

Dirancang untuk pemakaian tim lintas divisi (Executive, Management, IT, HR, Accounting, Creative, GA, QA, hingga Operasional) dengan identitas visual yang tenang (Forest Green, Sage Green, Warm Cream) agar nyaman dibuka sepanjang hari kerja.

## Fitur Utama

### 1. Beranda Personal (*Home*) & Ruang Kerja Multi-Proyek
- **Beranda Personal:** Sapaan harian, 4 kartu ringkasan (`Jatuh Tempo 7 Hari`, `Terlambat`, `Menunggu Persetujuan`, `Selesai Minggu Ini`), tab tugas prioritas (`Mendatang`, `Terlambat`, `Selesai`), daftar **Menunggu Persetujuan Saya**, serta pintasan **Proyek Favorit**.
- **Proyek & Kolom Kanban Kustom:** Pisahkan pekerjaan per proyek/divisi dengan kolom tahapan yang bisa diatur sendiri dan digeser urutannya langsung di papan.
- **Template Proyek & Duplikasi:** Simpan proyek sebagai template, duplikat proyek/tugas (beserta subtask-nya), atau gunakan **4 Template Siap Pakai** (Onboarding HR, Pengadaan GA, Produksi Creative, Tutup Buku Accounting).
- **Custom Fields per Proyek & Milestone:** Tambahkan kolom data khusus (Teks, Angka, Dropdown, Tanggal) sesuai kebutuhan divisi, serta penanda **Milestone** (ikon berlian) di Timeline dan kartu.

### 2. Empat Tampilan Kerja & Kontrol Eksekusi Enterprise
- **Daftar (*List View*) + Bulk Actions:** Kelompokkan tugas per bagian, tambah tugas cepat secara inline, dan centang beberapa tugas sekaligus untuk mengubah PIC, pindah proyek, prioritas, arsip, atau hapus massal.
- **Papan (*Board View*):** Drag-and-drop antar kolom maupun reordering urutan kartu yang tersimpan permanen di database.
- **Timeline Interaktif (*Gantt*):** Geser badan bar atau tarik tepi kiri/kanan bar untuk menjadwalkan ulang `Tanggal Mulai` dan `Tenggat` langsung di layar.
- **Kalender Tugas:** Pantau seluruh tenggat kerja dalam tampilan kalender bulanan.
- **Panel Detail Samping (*Slide-Over Drawer*):** Edit inline, checklist subtask cepat, lampiran file & tautan, komentar berantai dengan `@mention`, dan riwayat aktivitas.
- **Alur Review & Persetujuan (*Approval Workflow*):** Opsi `Wajib Review` agar PIC mengajukan hasil kerja, lalu pembuat tugas atau atasan memilih **Setujui & Selesaikan** atau **Minta Revisi** (tercatat di penghitung revisi).
- **Kunci Tenggat & Bobot Tugas (Anti-Manipulasi KPI):** Hanya Pembuat Tugas, Project Admin, Semi-Admin, atau Admin yang dapat mengubah tenggat, tanggal mulai, bobot poin, dan aturan review.
- **Dependensi Tugas (*Blocked By*) & Optimistic Locking (`409`):** Cegah penyelesaian tugas selama tugas prasyarat belum selesai (dengan deteksi dependensi melingkar) dan cegah timpaan editan bersamaan antar pengguna.
- **Tugas Berulang (*Recurring Tasks*):** Pengulangan Harian, Mingguan, atau Bulanan yang otomatis membuat jadwal berikutnya saat tugas ditandai selesai.

### 3. Pelaporan, KPI Korporat yang Adil, & Ekspor Data
- **Mesin KPI Korporat:** Menilai kinerja berdasarkan **Bobot Tugas (Poin)**, ketepatan waktu bertingkat (`submitted_at` / `completed_at`), faktor revisi, dan tetap menyimpan histori tugas yang diarsipkan. Tugas aktif yang masih *on-track* tidak memotong skor KPI.
- **Ekspor Laporan:** Unduh **Daftar Tugas** maupun **Rekap KPI Bulanan** dalam format **CSV (siap buka di Microsoft Excel)** serta fitur **Cetak / Simpan PDF** siap rapat.
- **Kotak Masuk (*Inbox*) & Pengingat Otomatis:** Notifikasi real-time untuk penugasan, review, revisi, `@mention`, serta scheduler otomatis pengingat H-1 dan keterlambatan (`php artisan tasks:send-reminders`).
- **Fitur Pendukung Tim:** Login dengan **username atau email**, **Jurnal Harian & Mood Tracker**, **Pengumuman & Kalender Tim**, **Arsip & Sampah (Soft Delete / Restore)**, serta halaman **Panduan Penggunaan** bawaan aplikasi.

## Optimasi Performa
- **Code Splitting (`React.lazy` + Vite `manualChunks`):** Bundle awal halaman Beranda hanya sekitar `~95 KB` gzip (turun ~78% dari bundle tunggal). Library berat (`Three.js`, `Recharts`, `TipTap`, `@dnd-kit`) hanya dimuat saat halamannya dibuka.
- **Zero N+1 Policy Queries:** Cache peran proyek per request di `TaskPolicy` agar papan dengan ratusan kartu tidak memicu query berulang.
- **MySQL Composite Indexes:** Index gabungan pada tabel `tasks` dan `app_notifications`.
- **Silent Background Sync:** Polling notifikasi ringan (`/v1/notifications/unread-count`) dan sinkronisasi latar belakang papan tanpa flicker loading.

## Dokumentasi Lengkap

| Dokumen | Isi Panduan |
|---|---|
| [Panduan Instalasi Lokal](docs/INSTALL-LOCAL.md) | Cara install dan menjalankan Sela di laptop (Windows WAMP/XAMPP/Laragon, macOS, Linux) |
| [Panduan Deploy ke Server](docs/DEPLOY-SERVER.md) | Cara publish ke server produksi (Nginx/Apache, `.env` produksi, build React, cron scheduler, & update) |
| [Panduan Alur Kerja & Formula KPI](docs/KPI-AND-WORKFLOW.md) | Penjelasan rumus KPI Korporat, matriks hak akses peran, alur review, dan daftar endpoint API utama |

## Ringkasan Quick Start (Lokal)

```bash
# 1. Clone repository
git clone https://github.com/dewanggasz/Gotugas-Management.git
cd Gotugas-Management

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
Gotugas-Management/
├── app/
│   ├── Console/Commands/        # Scheduler pengingat tenggat otomatis
│   ├── Http/Controllers/Api/V1/ # REST API (Home, Tasks, Projects, KPI, Export, dll.)
│   ├── Models/                  # Eloquent Models & relasi
│   ├── Observers/               # Audit trail & auto-update progress
│   ├── Policies/                # Otorisasi peran & kunci jadwal/bobot
│   └── Services/                # TaskProgressService
├── database/
│   ├── migrations/              # Skema lengkap + composite indexes
│   └── seeders/                 # DemoDataSeeder (17 akun tim + 6 label bersih)
├── docs/                        # Panduan Lokal, Server, dan KPI/Workflow
├── routes/                      # api.php & console.php (hourly reminders)
└── taskwise-client/             # Frontend SPA React 19 + Vite 7 + Tailwind 4
    ├── public/brand/            # Aset resmi logo Sela (SVG)
    └── src/
        ├── components/          # Layout, TaskDrawer, TaskForm, Timeline, ProjectModal, dll.
        ├── pages/               # Home, Tasks, Inbox, Statistics, Journal, Guide, dll.
        └── services/api.js      # Axios client + 401 interceptor
```

## Tech Stack

- **Backend:** PHP 8.2+, Laravel 12, Laravel Sanctum (Bearer Token Auth), MySQL 8 (InnoDB)
- **Frontend:** React 19, Vite 7, Tailwind CSS 4, Lucide Icons, `@dnd-kit`, Recharts, TipTap, GSAP, Three.js (lazy-loaded pada hero Login)
