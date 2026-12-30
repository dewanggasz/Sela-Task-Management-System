# Panduan Deploy ke Server Produksi (LAN / VPS)

Panduan ini menjelaskan cara mempublikasikan **Sela** ke server produksi (Linux Ubuntu/Debian dengan Nginx atau Apache, serta dukungan satu IP/domain kantor seperti `http://172.16.20.168` atau `https://sela.perusahaan.com`).

## 1. Arsitektur Produksi yang Direkomendasikan

Gunakan **satu domain atau IP** di web server (Nginx/Apache):
- Request ke `/api/*` dan `/storage/*` diarahkan ke **Laravel (`public/index.php` dan `public/storage/`)**.
- Request lainnya (`/`, `/assets/*`, `/avatars/*`, `/brand/*`) menyajikan hasil build statis **React (`taskwise-client/dist`)**.

Keuntungan arsitektur ini: bebas masalah CORS, gambar Kop A4/Evidence & ekspor PDF berjalan *same-origin*, tidak perlu membuka banyak port, dan jauh lebih cepat.

## 2. Prasyarat Server

- Ubuntu 22.04 / 24.04 (atau distro Linux lain)
- **PHP 8.2 / 8.3 / 8.4 FPM** + ekstensi wajib & rekomendasi:
  `php-mysql`, `php-mbstring`, `php-xml`, `php-curl`, `php-gd`, `php-zip`, `php-bcmath`, `php-intl`
  *(Ekstensi `php-gd` wajib untuk sanitasi/re-encoding keamanan upload gambar, dan `php-zip` dibutuhkan untuk fitur Backup Penuh `.ZIP` beserta media. Pastikan pula `upload_max_filesize = 10M` dan `post_max_size = 16M` pada `php.ini` FPM agar unggahan lampiran 5 MB dan Kop/Evidence MoM 8 MB berjalan lancar; file `public/.user.ini` dan `public/.htaccess` sudah disertakan di repository.)*
- **Composer 2**
- **Node.js 20 LTS & NPM** (untuk build frontend)
- **MySQL 8.0+** (InnoDB)
- **Nginx** (direkomendasikan) atau **Apache2**

## 3. Clone & Install di Server

```bash
cd /var/www
sudo git clone https://github.com/dewanggasz/Sela-Task-Management-System.git sela
cd /var/www/sela

# Install dependensi backend (mode produksi)
composer install --no-dev --optimize-autoloader

# Install dependensi frontend
cd taskwise-client
npm ci
```

## 4. Konfigurasi `.env` Produksi

### A. Backend (`/var/www/sela/.env`)
Salin `.env.example` menjadi `.env`, lalu sesuaikan nilai berikut:

```env
APP_NAME=Sela
APP_ENV=production
APP_KEY=
APP_DEBUG=false
APP_URL=http://172.16.20.168
FRONTEND_URL=http://172.16.20.168

APP_LOCALE=id
APP_TIMEZONE=Asia/Jakarta

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=taskwise_api
DB_USERNAME=sela_user
DB_PASSWORD=password_kuat_anda
DB_ENGINE=InnoDB

SESSION_DRIVER=database
CACHE_STORE=database
QUEUE_CONNECTION=database

# Konfigurasi SMTP Email (opsional untuk notifikasi email)
MAIL_MAILER=smtp
MAIL_HOST=smtp.perusahaan.com
MAIL_PORT=587
MAIL_USERNAME=notifikasi@perusahaan.com
MAIL_PASSWORD=password_smtp
MAIL_FROM_ADDRESS="notifikasi@perusahaan.com"
MAIL_FROM_NAME="Sela Workspace"

# Opsional: Gateway OpenAI-compatible untuk Asisten AI Penyusun MoM
# Kosongkan jika hanya ingin memakai fitur Format Otomatis tanpa AI.
AI_ROUTER_BASE_URL=http://127.0.0.1:20128/v1
AI_ROUTER_API_KEY=
AI_ROUTER_MODEL=auto
AI_ROUTER_TIMEOUT=60
```

> **Penting:** Selalu set `APP_ENV=production` dan `APP_DEBUG=false` di server produksi untuk keamanan dan kecepatan respon optimal. Ganti `http://172.16.20.168` dengan IP server atau domain HTTPS Anda.

Generate key (hanya saat install pertama kali):
```bash
php artisan key:generate
```

### B. Frontend (`/var/www/sela/taskwise-client/.env`)
```env
VITE_API_BASE_URL=/api
```

Lalu jalankan build produksi React (otomatis menghasilkan folder `taskwise-client/dist` dengan code splitting, termasuk 16 avatar SVG di `dist/avatars/`):
```bash
cd /var/www/sela/taskwise-client
npm run build
cd /var/www/sela
```

## 5. Migrasi Database, Seeder Awal, Permission, & Optimasi Laravel

```bash
# Jalankan migrasi
php artisan migrate --force

# (Hanya pada instalasi baru / jika ingin mengisi 17 akun tim bersih)
php artisan db:seed --class=DemoDataSeeder --force

# Hubungkan symlink storage untuk lampiran, Kop A4, Evidence, & foto profil
php artisan storage:link

# Pastikan folder backup privat tersedia
mkdir -p /var/www/sela/storage/app/private/backups

# Cache config, route, dan events untuk performa maksimal
php artisan optimize

# Atur kepemilikan dan izin folder (Ubuntu/Debian www-data)
sudo chown -R www-data:www-data /var/www/sela/storage /var/www/sela/bootstrap/cache
sudo chmod -R 775 /var/www/sela/storage /var/www/sela/bootstrap/cache
```

## 6. Contoh Konfigurasi Nginx (`/etc/nginx/sites-available/sela`)

```nginx
server {
    listen 80;
    server_name 172.16.20.168; # Ganti dengan IP atau domain server Anda

    client_max_body_size 12M;

    # Header keamanan dasar
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;

    # Root menyajikan frontend React hasil build (dist)
    root /var/www/sela/taskwise-client/dist;
    index index.html;

    # File upload & foto profil Laravel (diblokir dari eksekusi skrip PHP/HTML/SVG)
    location ^~ /storage/ {
        alias /var/www/sela/public/storage/;
        expires 30d;
        add_header Cache-Control "public, immutable";
        add_header X-Content-Type-Options "nosniff" always;

        location ~* \.(php|phtml|phar|pl|py|jsp|asp|sh|cgi|html|htm|svg)$ {
            deny all;
        }
    }

    # Seluruh endpoint API diteruskan ke Laravel
    location ^~ /api {
        try_files $uri $uri/ @laravel;
    }

    location @laravel {
        include fastcgi_params;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock; # Sesuaikan versi PHP server Anda
        fastcgi_param SCRIPT_FILENAME /var/www/sela/public/index.php;
        fastcgi_param SCRIPT_NAME /index.php;
    }

    # Cache aset JS/CSS hasil build Vite (hash immutable)
    location ^~ /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # SPA fallback untuk React
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

> **Catatan Apache:** Folder `storage/app/public/.htaccess` sudah otomatis disertakan di repositori untuk mematikan eksekusi PHP (`php_flag engine off`), menonaktifkan listing direktori, dan menambahkan header `X-Content-Type-Options: nosniff`. Folder `storage/app/private/backups/` berada di luar `public/` sehingga hanya bisa diunduh oleh Admin melalui endpoint API terautentikasi.

Aktifkan konfigurasi Nginx:
```bash
sudo ln -s /etc/nginx/sites-available/sela /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

## 7. Mengaktifkan Pengingat Tenggat Otomatis & Queue Worker

### A. Cron Laravel Scheduler (Pengingat H-1 & Overdue Otomatis Tiap Jam)
Buka crontab user `www-data`:
```bash
sudo crontab -u www-data -e
```
Tambahkan baris berikut:
```cron
* * * * * cd /var/www/sela && php artisan schedule:run >> /dev/null 2>&1
```

### B. Queue Worker via Supervisor (Opsional, untuk pengiriman email di latar belakang)
Buat file `/etc/supervisor/conf.d/sela-worker.conf`:
```ini
[program:sela-worker]
process_name=%(program_name)s_%(process_num)02d
command=php /var/www/sela/artisan queue:work database --sleep=3 --tries=3 --max-time=3600
autostart=true
autorestart=true
user=www-data
numprocs=1
redirect_stderr=true
stdout_logfile=/var/www/sela/storage/logs/worker.log
```
Aktifkan:
```bash
sudo supervisorctl reread
sudo supervisorctl update
sudo supervisorctl start sela-worker:*
```

## 8. Prosedur Update Rutin di Server (Setelah `git push`)

Setiap kali ada pembaruan kode dari GitHub, jalankan langkah berikut di server:

```bash
cd /var/www/sela
git pull origin main

# Update backend & migrasi baru
composer install --no-dev --optimize-autoloader
php artisan migrate --force
php artisan optimize:clear
php artisan optimize

# Build ulang frontend
cd taskwise-client
npm ci
npm run build
```

## 9. Checklist Troubleshooting Error 500 di Server

Jika muncul HTTP `500 Internal Server Error` pada endpoint `/api/login` atau API lain:
1. Periksa tab **Log Error Server** di menu **Log & Backup Sistem** (jika sudah bisa masuk sebagai Admin) atau cek langsung dari terminal server:
   ```bash
   tail -n 60 /var/www/sela/storage/logs/laravel.log
   ```
2. Pastikan seluruh migrasi terbaru (termasuk `system_logs`, `complaints`, `meeting_notes`, `mom_letterheads`, serta kolom `permissions` & `preferences` pada `users`) sudah berjalan (`php artisan migrate --force`).
3. Pastikan izin tulis folder `storage/` (termasuk `storage/app/private/backups/`) dan `bootstrap/cache/` dimiliki oleh `www-data`.
4. Pastikan ekstensi PHP `pdo_mysql`, `gd`, `fileinfo`, dan `zip` aktif serta kredensial `DB_*` di `.env` dapat terhubung ke MySQL.
5. Jalankan `php artisan config:clear && php artisan cache:clear && php artisan optimize`.
