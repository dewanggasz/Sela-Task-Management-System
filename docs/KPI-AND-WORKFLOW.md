# Panduan Alur Kerja Enterprise & Formula KPI Korporat Sela

Dokumen ini merangkum aturan bisnis, hak akses peran, formula penilaian KPI, dan daftar endpoint API utama pada **Sela**.

---

## 1. Matriks Hak Akses Peran (*Roles & Permissions*)

| Fitur / Aksi | `admin` (CEO / Manager / IT Admin) | `semi_admin` (SPV / HRD / Admin HR) | `employee` (Staf) |
|---|---|---|---|
| Akses Beranda, Tugas Saya, Kotak Masuk, Jurnal, Pengumuman | Penuh | Penuh | Penuh |
| Melihat & mengelola semua Proyek | Semua proyek | Proyek yang diikuti + tugas tim | Proyek yang diikuti & tugas terkait |
| Manajemen Pengguna | Semua role (termasuk Admin) | Hanya akun `employee` (tidak bisa ubah/hapus Admin) | Profil sendiri |
| Ubah Tenggat, Tanggal Mulai, Bobot (Poin), & Wajib Review | Semua tugas | Tugas sendiri & tugas milik `employee` | Hanya pada tugas yang dibuat sendiri |
| Menyetujui / Meminta Revisi (*Approval*) | Semua tugas | Tugas sendiri, proyek yang dikelola, & tugas `employee` | Tugas yang dibuat sendiri / Project Admin |
| Pelaporan & Export KPI | Seluruh tim & filter per anggota | Seluruh tim & filter per anggota | Data performa sendiri |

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

## 4. Ringkasan Endpoint API Utama (`/api/v1`)

- **Auth:** `POST /api/login` (email atau username), `POST /api/v1/logout`, `GET /api/v1/user`
- **Beranda:** `GET /api/v1/home`
- **Proyek & Template:** `GET/POST/PUT/DELETE /api/v1/projects`, `POST /projects/{id}/favorite`, `POST /projects/{id}/clone`, `POST /projects/{id}/columns/reorder`, `POST/DELETE /projects/{id}/custom-fields`
- **Tugas & Workflow:** `GET /tasks/board`, `GET /tasks/calendar`, `POST /tasks/reorder`, `POST /tasks/bulk`, `POST /tasks/{id}/duplicate`, `POST /tasks/{id}/submit-review`, `POST /tasks/{id}/review`, `POST/DELETE /tasks/{id}/dependencies`, `POST /tasks/{id}/archive`, `GET /tasks/trashed`, `POST /tasks/{id}/restore`
- **Notifikasi:** `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read-all`
- **Pelaporan & Ekspor:** `GET /statistics`, `GET /exports/tasks`, `GET /exports/kpi`
- **Jurnal & Pengumuman:** `/journals/*`, `/announcements/*`
