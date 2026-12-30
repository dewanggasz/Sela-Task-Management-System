# Panduan Alur Kerja Enterprise, Hak Akses Granular & Formula KPI Sela

Dokumen ini merangkum aturan bisnis, matriks hak akses 23 izin granular, keamanan upload & audit log, formula penilaian KPI, serta daftar endpoint API utama pada **Sela**.

---

## 1. Peran & Matriks 23 Hak Akses Granular (*Roles & Permissions*)

Setiap pengguna memiliki peran dasar (`admin`, `semi_admin`, `employee`), namun **Admin utama** dapat menyesuaikan **23 izin checkbox** secara spesifik per pengguna melalui menu **Tim, Pengguna & Hak Akses -> Hak Akses** (`app/Support/Permissions.php`):

| Kategori | Kunci Izin | Default `admin` | Default `semi_admin` | Default `employee` |
|---|---|---|---|---|
| **Tugas & Proyek** | `tasks.view_all` (Lihat semua tugas lintas tim) | Ya | Ya | Tidak |
| | `tasks.create` (Buat tugas baru) | Ya | Ya | Ya |
| | `tasks.edit_all` (Edit tugas pengguna lain) | Ya | Ya | Tidak |
| | `tasks.delete` (Hapus & pulihkan tugas) | Ya | Ya | Tidak |
| | `tasks.approve_review` (Setujui / revisi review) | Ya | Ya | Tidak |
| | `projects.manage` (Kelola proyek, kolom, template) | Ya | Ya | Tidak |
| **Analitik & KPI** | `analytics.view_own` (Lihat KPI pribadi) | Ya | Ya | Ya |
| | `analytics.view_all_users` (Lihat analisis KPI semua user) | Ya | Ya | Tidak |
| | `analytics.export` (Export Excel CSV & PDF) | Ya | Ya | Tidak |
| **Pengumuman & Keluhan** | `announcements.create` (Buat & edit pengumuman) | Ya | Ya | Ya |
| | `announcements.delete` (Hapus pengumuman) | Ya | Ya | Tidak |
| | `complaints.manage` (Kelola & tanggapi keluhan semua user) | Ya | Tidak | Tidak |
| **Tools, Arsip & Polling** | `tools.access` (Akses menu Tools & Utilitas) | Ya | Ya | Ya |
| | `tools.mom_manage` (Buat & kelola MoM A4) | Ya | Ya | Ya |
| | `tools.letterhead_manage` (Kelola Kop Surat A4 perusahaan) | Ya | Ya | Tidak |
| | `tools.ai_assistant` (Gunakan Asisten AI MoM) | Ya | Ya | Ya |
| | `documents.manage` (Buat folder & unggah dokumen di Arsip & Modul) | Ya | Ya | Ya |
| | `polls.create` (Buat & tutup polling tim/media) | Ya | Ya | Ya |
| **Tim & Pengguna** | `users.view` (Akses halaman Tim & Pengguna) | Ya | Ya | Tidak |
| | `users.manage` (Tambah, edit, & hapus pengguna) | Ya | Ya (hanya `employee`) | Tidak |
| | `users.reset_password` (Reset password user lain) | Ya | Ya (hanya `employee`) | Tidak |
| **Keamanan & Sistem** | `system.view_logs` (Lihat Log Aktivitas & Error Server) | Ya | Tidak | Tidak |
| | `system.manage_backups` (Buat, unduh, & hapus Backup) | Ya | Tidak | Tidak |

> **Aturan Perlindungan:** Pengguna non-`admin` tidak pernah dapat mengubah, mereset password, atau menghapus akun dengan peran `admin`. Admin juga dapat mereset izin pengguna mana pun kembali ke standar role-nya dengan 1 klik.

---

## 2. Aturan Alur Eksekusi Tugas

1. **Pembuat vs PIC (*Assignee*) vs Kolaborator:**
   - **Pembuat (*Creator*):** Pemilik tugas dan pemegang kunci tenggat/bobot.
   - **PIC (*Assignee*):** 1 orang penanggung jawab utama yang menjadi dasar perhitungan skor KPI.
   - **Kolaborator:** Dapat diberi izin `edit`, `comment`, atau `view`. Kolaborator `view`/`comment` tidak terkena penalti KPI.
2. **Alur Review & Persetujuan (`requires_approval`):**
   - Jika diaktifkan, PIC tidak dapat langsung menandai tugas selesai (ditolak dengan HTTP `422`), melainkan menekan **Ajukan Review** (`POST /api/v1/tasks/{task}/submit-review`).
   - Approver menerima notifikasi untuk memilih **Setujui & Selesaikan** atau **Minta Revisi** (`POST /api/v1/tasks/{task}/review`).
   - Setiap permintaan revisi menambah `revision_count` dan mengembalikan status tugas ke `in_progress` (`changes_requested`).
3. **Dependensi Tugas (*Blocked By*):**
   - Tugas tidak dapat diselesaikan atau diajukan review selama tugas prasyarat belum selesai (`is_blocked = true`).
   - Sistem menolak dependensi melingkar (`A -> B -> A`) dengan HTTP `422`.
4. **Kunci Jadwal & Bobot (`TaskPolicy::manageSchedule`):**
   - Mencegah PIC menggeser tenggat atau memperbesar bobot poin sendiri pada tugas yang diberikan atasan (HTTP `403`).
5. **Optimistic Locking (`expected_updated_at`):**
   - Jika dua orang mengedit tugas yang sama secara bersamaan, simpanan kedua yang usang akan ditolak dengan HTTP `409 Conflict` beserta tombol **Muat Ulang**.
6. **Tugas Berulang (*Recurring Tasks*):**
   - Mendukung `daily`, `weekly`, dan `monthly` beserta `recurrence_interval` dan `recurrence_end_date`.
   - Begitu tugas selesai, jadwal berikutnya dibuat otomatis secara idempoten (dilindungi `recurrence_spawned_at`).

---

## 3. Formula KPI Korporat yang Adil (0 sampai 100)

Perhitungan KPI berada di `app/Http/Controllers/Api/V1/StatisticsController.php`:

1. **Tugas yang Dihitung:**
   - Hanya *leaf tasks* (tugas tanpa subtask aktif) agar bobot tidak terhitung ganda.
   - Tugas berstatus `cancelled` dikecualikan.
   - **Tugas yang sudah diarsipkan (`archived_at`) tetap dihitung** dalam histori KPI dan Output Bobot Selesai.
2. **Pembagi KPI Adil (*Fair Denominator*):**
   - Tugas aktif yang belum melewati tenggat (**Aktif On-Track**) **tidak memotong skor KPI**.
   - Tugas `pending_review` yang diajukan PIC sebelum tenggat (`submitted_at <= due_date`) juga dihitung **On-Track** (keterlambatan persetujuan atasan tidak merugikan PIC).
   - Hanya tugas yang sudah **Selesai** atau **Terlambat Aktif** yang masuk pembagi `max_possible_score`.
3. **Bobot & Pengali Ketepatan Waktu:**
   - Bobot dasar = `Bobot Tugas (Poin)` (default `1.0` jika kosong).
   - Waktu penyelesaian efektif = `COALESCE(submitted_at, completed_at, updated_at)`.

| Kondisi Tugas | Pengali Bobot |
|---|---|
| Selesai tepat waktu (`revisi < 2x`) | `+100%` (`1.00`) |
| Selesai tepat waktu (`revisi >= 2x`) | `+90%` (`0.90`) |
| Selesai terlambat `<= 3 hari` (72 jam) | `+65%` (`0.65`) |
| Selesai terlambat `> 3 hari` | `+40%` (`0.40`) |
| Aktif terlambat `<= 3 hari` | `-50%` (`-0.50`) |
| Aktif terlambat `> 3 hari` | `-100%` (`-1.00`) |

$$\text{Skor KPI} = \text{clamp}\left(0,\; 100,\; \frac{\sum (\text{Bobot} \times \text{Pengali})}{\sum \text{Bobot Tugas Terevaluasi}} \times 100\right)$$

---

## 4. Keamanan Upload, Audit Log, & Backup

- **Proteksi Upload 6 Lapis (`App\Services\SecureUploadService`):**
  1. Pemeriksaan MIME biner asli (`finfo`) dan batas dimensi gambar (`getimagesize <= 8000 px`).
  2. *Re-encoding* gambar PNG/JPG/WEBP/GIF lewat PHP GD untuk menghapus EXIF, payload polyglot, dan skrip berbahaya.
  3. Penolakan ekstensi ganda (`*.php.jpg`, `*.php.txt`), file `.svg`/`.html`, isi `<?php`/`<script>`, serta tautan non-`http(s)://`.
  4. Penamaan file UUID acak, pembatasan rate upload (`20 req/menit`), dan pemblokiran eksekusi PHP di `storage/app/public/.htaccess`.
- **Audit Log Otomatis (`AuditActivityMiddleware` & `SystemLogService`):**
  - Mencatat autentikasi (login sukses/gagal, logout), mutasi tugas/proyek/pengguna/tools/keluhan/backup, penolakan keamanan upload, serta exception server 5xx secara non-blocking dengan indeks gabungan MySQL.
- **Backup Privat (`DatabaseBackupService`):**
  - Disimpan di `storage/app/private/backups/` (di luar `public/`) dalam format `.SQL` (streaming PDO per 200 baris) atau `.ZIP` (database + media unggahan).

---

## 5. Ringkasan Endpoint API Utama (`/api/v1`)

- **Auth & Profil:** `POST /api/login` (email/username), `POST /v1/logout`, `GET /v1/user`, `PUT /v1/user/profile`, `PUT /v1/user/password`, `POST /v1/user/photo`, `POST /v1/user/avatar`, `PUT /v1/user/preferences`
- **Pengguna & Hak Akses:** `GET /v1/permissions/catalog`, `GET/POST/PUT/DELETE /v1/users`, `PUT /v1/users/{user}/permissions`, `POST /v1/users/{user}/reset-password`
- **Beranda:** `GET /v1/home`
- **Proyek & Template:** `GET/POST/PUT/DELETE /v1/projects`, `POST /projects/{id}/favorite`, `POST /projects/{id}/clone`, `POST /projects/{id}/columns/reorder`, `POST/DELETE /projects/{id}/custom-fields`
- **Tugas & Workflow:** `GET/POST/PUT/DELETE /v1/tasks` (mendukung `initial_subtasks` & `dependency_ids` saat pembuatan + deskripsi Rich Text), `GET /tasks/board` (termasuk `cover_image_url` & `attachment_count`), `GET /tasks/calendar`, `POST /tasks/reorder`, `POST /tasks/bulk`, `POST /tasks/{id}/duplicate`, `POST /tasks/{id}/submit-review`, `POST /tasks/{id}/review`, `POST/DELETE /tasks/{id}/dependencies`, `POST /tasks/{id}/archive`, `GET /tasks/trashed`, `POST /tasks/{id}/restore`
- **Template Tugas Satuan:** `GET/POST /v1/task-templates`, `DELETE /v1/task-templates/{taskTemplate}`
- **Tools & MoM A4:** `/tools/whiteboards/*`, `/tools/letterheads/*`, `/tools/meeting-notes/*`, `POST /tools/meeting-notes/{id}/evidence`, `GET /tools/mom/ai-models`, `POST /tools/mom/generate-ai`
- **Arsip & Modul Dokumen:** `GET /v1/documents`, `POST/PUT/DELETE /v1/document-folders`, `POST/PUT/DELETE /v1/documents`, `GET /v1/documents/{document}/download` (validasi izin folder & dokumen ketat `403`, unggahan aman maks 10 MB via `SecureUploadService`)
- **Polling Tim & Polling Media:** `GET/POST /v1/polls`, `POST /v1/polls/{poll}/vote`, `POST /v1/polls/{poll}/close`, `DELETE /v1/polls/{poll}` (dukungan `option_files[]` per opsi, auto-close saat melewati `closes_at`, serta ekspor PDF A4 di sisi klien)
- **Keluhan Pengguna:** `GET/POST /v1/complaints`, `PUT /v1/complaints/{id}/respond`, `DELETE /v1/complaints/{id}`
- **Kontrol Admin (Log & Backup):** `GET /v1/admin/logs`, `DELETE /v1/admin/logs/prune`, `GET /v1/admin/error-logs`, `GET/POST /v1/admin/backups`, `GET /v1/admin/backups/{filename}/download`, `DELETE /v1/admin/backups/{filename}`
- **Notifikasi Kotak Masuk (*Inbox*) & Pengumuman Fleksibel:**
  - Kotak Masuk menampung 14 jenis notifikasi: penugasan tugas, penambahan proyek, `@mention`, komentar, pengajuan review, permintaan revisi, tugas selesai, pengingat tenggat H-1/terlambat (menghormati preferensi `due_reminders` per pengguna), keluhan baru/tanggapan, pengumuman, berbagi folder/dokumen (`document_shared`, `document_uploaded`), serta undangan & hasil penutupan polling (`poll_invited`, `poll_closed`).
  - Pengumuman mendukung target **Semua Pengguna (`all`)** maupun **Penerima Tertentu (`selected`)** melalui tabel `announcement_user`; pengumuman khusus hanya terlihat oleh pembuat, penerima terpilih, dan Admin, serta otomatis mengirim notifikasi Kotak Masuk secara bulk.
- **Notifikasi, Pelaporan, Jurnal & Pengumuman:** `/notifications/*`, `GET /statistics`, `GET /exports/tasks`, `GET /exports/kpi`, `/journals/*`, `/announcements/*` (`audience_type`: `all` | `selected`, `recipient_ids`, `notify_inbox`)
