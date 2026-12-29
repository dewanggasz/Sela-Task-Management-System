# Panduan Instalasi Lokal (Development)

Panduan ini menjelaskan cara menyiapkan dan menjalankan **Sela** di laptop/komputer lokal (Windows dengan WAMP/XAMPP/Laragon, macOS, maupun Linux).

## 1. Prasyarat Sistem

Pastikan perangkat Anda sudah terpasang:
- **PHP >= 8.2** dengan ekstensi standar Laravel (`pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `tokenizer`, `xml`, `ctype`, `json`)
- **Composer >= 2.x**
- **Node.js >= 20.x** dan **NPM >= 10.x**
- **MySQL 8.0+** (misalnya via WAMP, XAMPP, Laragon, atau MariaDB 10.6+)
- **Git**

## 2. Clone Repository & Install Dependensi

```bash
git clone https://github.com/dewanggasz/Gotugas-Management.git
cd Gotugas-Management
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
Sesuaikan pengaturan database dan URL di `.env`:
```env
APP_NAME=Sela
APP_ENV=local
APP_DEBUG=true
APP_URL=http://127.0.0.1:8000
FRONTEND_URL=http://localhost:5173

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=taskwise_api
DB_USERNAME=root
DB_PASSWORD=
DB_ENGINE=InnoDB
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

*(Pola akun karyawan lainnya mengikuti format `username@natapraja.com` dan password `username@2026`. Daftar lengkap tersedia di `database/seeders/DemoDataSeeder.php`.)*

## 6. Menjalankan Aplikasi di Lokal

Buka **2 terminal terpisah**:

**Terminal 1 (Backend Laravel API):**
```bash
php artisan serve --host=127.0.0.1 --port=8000
```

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
- **Lampiran atau foto profil tidak tampil:** Pastikan `php artisan storage:link` sudah dijalankan dan `APP_URL` sesuai alamat backend.
- **Error `php` atau `composer` tidak dikenal di Windows:** Tambahkan folder PHP (misalnya `C:\wamp64\bin\php\php8.3.x`) ke Environment Variables `PATH`.
