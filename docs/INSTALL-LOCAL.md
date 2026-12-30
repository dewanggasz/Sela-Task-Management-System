# Panduan Instalasi Lokal (Development)

Panduan ini menjelaskan cara menyiapkan dan menjalankan **Sela** di laptop/komputer lokal (Windows dengan WAMP/XAMPP/Laragon, macOS, maupun Linux).

## 1. Prasyarat Sistem

Pastikan perangkat Anda sudah terpasang:
- **PHP >= 8.2** dengan ekstensi:
  - Wajib: `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `gd`, `tokenizer`, `xml`, `ctype`, `json`
  - Direkomendasikan: `zip` (untuk fitur Backup Penuh `.ZIP` beserta media unggahan oleh Admin)
  > **Catatan Keamanan Upload:** Ekstensi `gd` dan `fileinfo` digunakan oleh `SecureUploadService` untuk memvalidasi MIME asli serta melakukan *re-encoding* gambar agar bebas dari skrip berbahaya/EXIF/polyglot.
- **Composer >= 2.x**
- **Node.js >= 20.x** dan **NPM >= 10.x**
- **MySQL 8.0+** (misalnya via WAMP, XAMPP, Laragon, atau MariaDB 10.6+)
- **Git**

## 2. Clone Repository & Install Dependensi

```bash
git clone https://github.com/dewanggasz/Sela-Task-Management-System.git
cd Sela-Task-Management-System
```

### Install Backend (Laravel)
```bash
composer install
```

### Install Frontend (React + Vite)
```bash
cd taskwise-client
npm install
cd ..
```

## 3. Siapkan Database MySQL

1. Jalankan service **MySQL** (dari WAMP / XAMPP / Laragon).
2. Buat database baru bernama `taskwise_api` dengan collation `utf8mb4_unicode_ci`:
   ```sql
   CREATE DATABASE taskwise_api CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
   > **Catatan WAMP MySQL:** Sela sudah menyetel `'engine' => env('DB_ENGINE', 'InnoDB')` di `config/database.php` untuk menghindari error `1071 Specified key was too long` pada instalasi MySQL yang default-nya MyISAM.

## 4. Konfigurasi File Environment (`.env`)

### A. Backend (`/.env`)
Salin `.env.example` menjadi `.env`:
```bash
cp .env.example .env
```
Sesuaikan pengaturan database, URL, dan (opsional) gateway Asisten AI MoM di `.env`:
```env
APP_NAME=Sela
APP_ENV=local
APP_DEBUG=true
APP_URL=http://127.0.0.1:8000
FRONTEND_URL=http://localhost:5173
APP_LOCALE=id
APP_TIMEZONE=Asia/Jakarta

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=taskwise_api
DB_USERNAME=root
DB_PASSWORD=
DB_ENGINE=InnoDB

# Opsional: Gateway OpenAI-compatible untuk Asisten AI Penyusun MoM
# Jika tidak diaktifkan, tombol "Format Otomatis" offline tetap berjalan normal.
AI_ROUTER_BASE_URL=http://127.0.0.1:20128/v1
AI_ROUTER_API_KEY=
AI_ROUTER_MODEL=auto
AI_ROUTER_TIMEOUT=60
```

Buat application key Laravel:
```bash
php artisan key:generate
```

### B. Frontend (`/taskwise-client/.env`)
Salin `.env.example` menjadi `.env`:
```bash
cp taskwise-client/.env.example taskwise-client/.env
```
Pastikan isinya mengarah ke backend lokal:
```env
VITE_API_BASE_URL=http://127.0.0.1:8000/api
```
*(Vite dev server sudah dilengkapi proxy `/storage` ke `http://127.0.0.1:8000` di `vite.config.js` agar tampilan gambar Kop A4, Evidence, dan ekspor PDF A4 langsung berjalan same-origin tanpa kendala CORS.)*

## 5. Migrasi Database, Seeder Akun, & Storage Link

Jalankan perintah berikut dari root folder proyek:
```bash
php artisan migrate
php artisan db:seed --class=DemoDataSeeder
php artisan storage:link
```

`DemoDataSeeder` akan menyiapkan **17 akun tim** (CEO, Manager, IT, SPV, HRD, Accounting, Creative, GA, QA, Security, Receptionist) serta **6 label global**, dengan kondisi tugas & proyek **bersih (0 tugas)** agar siap langsung digunakan.

### Contoh Akun Login Awal
Pengguna dapat masuk menggunakan **username** maupun **email**:

| Nama | Jabatan | Role | Username | Email | Password |
|---|---|---|---|---|---|
| Rizal Moch Ganjar | CEO | `admin` | `rizal` | `rizal@natapraja.com` | `rizal@2026` |
| Laudi Fajar Prihatmoko | Manager | `admin` | `laudi` | `laudi@natapraja.com` | `laudi@2026` |
| Cadipa Sidiq | IT | `admin` | `cadipa` | `cadipa@natapraja.com` | `cadipa@2026` |
| Arga Sapto Putra Fani | SPV | `semi_admin` | `arga` | `arga@natapraja.com` | `arga@2026` |
| Atiqa Iffatin Faliha | HRD | `semi_admin` | `atiqa` | `atiqa@natapraja.com` | `atiqa@2026` |
| Prayuda Violita Nurhaliza | Admin HR | `semi_admin` | `prayuda` | `prayuda@natapraja.com` | `prayuda@2026` |

*(Pola akun karyawan lainnya mengikuti format `username@natapraja.com` dan password `username@2026`. Daftar lengkap tersedia di `database/seeders/DemoDataSeeder.php`. Admin dapat mereset password pengguna lain atau mengatur 21 izin akses granular langsung dari menu **Tim & Pengguna**.)*

## 6. Menjalankan Aplikasi di Lokal

Buka **2 terminal terpisah**:

**Terminal 1 (Backend Laravel API):**
```bash
php artisan serve --host=127.0.0.1 --port=8000
```
> **Catatan Batas Upload > 2 MB di Lokal (WAMP/XAMPP):** Default `php.ini` bawaan WAMP/XAMPP sering membatasi `upload_max_filesize = 2M`, padahal Sela mendukung unggahan lampiran hingga **5 MB** dan Kop/Evidence MoM hingga **8 MB**. Ubah `upload_max_filesize = 10M` dan `post_max_size = 16M` pada `php.ini` Anda, atau jalankan server dev langsung dengan flag:
> ```bash
> cd public && php -d upload_max_filesize=10M -d post_max_size=16M -S 127.0.0.1:8000 ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php
> ```

**Terminal 2 (Frontend React Vite):**
```bash
cd taskwise-client
npm run dev
```

Akses aplikasi melalui browser di:
- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://127.0.0.1:8000/api`

### Menjalankan Pengingat Tenggat Secara Manual (Opsional di Lokal)
```bash
php artisan tasks:send-reminders
```

## 7. Troubleshooting Umum Lokal

- **Error `SQLSTATE[42000]: 1071 Specified key was too long`:** Pastikan `DB_ENGINE=InnoDB` di `.env` dan drop/recreate database sebelum menjalankan `php artisan migrate`.
- **Error `419` / CORS saat login:** Pastikan `FRONTEND_URL=http://localhost:5173` di `.env` backend dan `VITE_API_BASE_URL=http://127.0.0.1:8000/api` di `taskwise-client/.env`, lalu jalankan `php artisan config:clear`.
- **Gambar Evidence, Kop A4, atau foto profil tidak tampil:** Pastikan `php artisan storage:link` sudah dijalankan, `APP_URL=http://127.0.0.1:8000`, dan ekstensi PHP `gd` & `fileinfo` aktif di `php.ini`.
- **Error `The file failed to upload` saat unggah PDF/gambar > 2 MB:** Naikkan `upload_max_filesize = 10M` dan `post_max_size = 16M` di `php.ini` (file `public/.user.ini` dan `public/.htaccess` sudah disiapkan otomatis untuk Apache/PHP-FPM).
- **Backup `.ZIP` tidak muncul:** Aktifkan ekstensi `extension=zip` di `php.ini` (backup `.SQL` tetap berfungsi meski tanpa ekstensi `zip`).
- **Error `php` atau `composer` tidak dikenal di Windows:** Tambahkan folder PHP (misalnya `C:\wamp64\bin\php\php8.3.x`) ke Environment Variables `PATH`.
