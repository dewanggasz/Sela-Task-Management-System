<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SecureUploadService
{
    private const ALLOWED_IMAGE_MIMES = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];

    private const ALLOWED_DOCUMENT_MIMES = [
        'application/pdf' => 'pdf',
        'application/msword' => 'doc',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document' => 'docx',
        'application/vnd.ms-excel' => 'xls',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' => 'xlsx',
        'application/vnd.ms-powerpoint' => 'ppt',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation' => 'pptx',
        'text/csv' => 'csv',
        'text/plain' => 'txt',
        'application/zip' => 'zip',
        'application/x-zip-compressed' => 'zip',
    ];

    /**
     * Validasi & re-encode gambar melalui PHP GD agar 100% bebas script/PHP shell/XSS/EXIF berbahaya.
     */
    public function storeSafeImage(UploadedFile $file, string $directory, int $maxDimension = 3600): string
    {
        if (!$file->isValid()) {
            throw ValidationException::withMessages(['file' => ['File gambar tidak valid atau rusak saat diunggah.']]);
        }

        $realPath = $file->getRealPath();
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detectedMime = (string) $finfo->file($realPath);

        if (!isset(self::ALLOWED_IMAGE_MIMES[$detectedMime])) {
            throw ValidationException::withMessages([
                'file' => ['Format gambar tidak diizinkan. Gunakan hanya PNG, JPG, WEBP, atau GIF murni.'],
            ]);
        }

        $imgInfo = @getimagesize($realPath);
        if ($imgInfo === false || empty($imgInfo[0]) || empty($imgInfo[1])) {
            throw ValidationException::withMessages([
                'file' => ['File bukan gambar yang valid.'],
            ]);
        }

        [$width, $height] = $imgInfo;
        if ($width > 8000 || $height > 8000) {
            throw ValidationException::withMessages([
                'file' => ['Dimensi gambar terlalu besar (maksimal 8000 x 8000 piksel).'],
            ]);
        }

        // Re-encode via GD untuk menghancurkan payload script/polyglot/EXIF
        $ext = self::ALLOWED_IMAGE_MIMES[$detectedMime];
        $filename = trim($directory, '/') . '/' . Str::uuid() . '.' . $ext;

        if (function_exists('imagecreatefromstring')) {
            $rawBytes = @file_get_contents($realPath);
            $source = $rawBytes ? @imagecreatefromstring($rawBytes) : false;

            if ($source === false) {
                throw ValidationException::withMessages([
                    'file' => ['Konten gambar tidak dapat diproses dengan aman.'],
                ]);
            }

            // Resize aman jika melewati batas dimensi maksimal
            $target = $source;
            if ($width > $maxDimension || $height > $maxDimension) {
                $ratio = min($maxDimension / $width, $maxDimension / $height);
                $newW = max(1, (int) round($width * $ratio));
                $newH = max(1, (int) round($height * $ratio));
                $resized = imagecreatetruecolor($newW, $newH);
                if ($ext === 'png' || $ext === 'webp' || $ext === 'gif') {
                    imagealphablending($resized, false);
                    imagesavealpha($resized, true);
                    $transparent = imagecolorallocatealpha($resized, 0, 0, 0, 127);
                    imagefilledrectangle($resized, 0, 0, $newW, $newH, $transparent);
                }
                imagecopyresampled($resized, $source, 0, 0, 0, 0, $newW, $newH, $width, $height);
                imagedestroy($source);
                $target = $resized;
            } elseif ($ext === 'png' || $ext === 'webp') {
                imagealphablending($target, false);
                imagesavealpha($target, true);
            }

            ob_start();
            $ok = match ($ext) {
                'png' => imagepng($target, null, 6),
                'webp' => function_exists('imagewebp') ? imagewebp($target, null, 88) : imagepng($target, null, 6),
                'gif' => imagegif($target),
                default => imagejpeg($target, null, 88),
            };
            $sanitizedBinary = ob_get_clean();
            imagedestroy($target);

            if (!$ok || empty($sanitizedBinary)) {
                throw ValidationException::withMessages([
                    'file' => ['Gagal memproses keamanan gambar.'],
                ]);
            }

            Storage::disk('public')->put($filename, $sanitizedBinary);
            return $filename;
        }

        // Fallback aman jika GD tidak tersedia: tolak file yang mengandung tag script/PHP
        $head = (string) @file_get_contents($realPath, false, null, 0, 32768);
        if (preg_match('/<\?php|<\?=|<script\b/i', $head)) {
            throw ValidationException::withMessages([
                'file' => ['File ditolak karena mengandung karakter skrip berbahaya.'],
            ]);
        }

        Storage::disk('public')->putFileAs(trim($directory, '/'), $file, basename($filename));
        return $filename;
    }

    /**
     * Simpan lampiran dokumen/gambar secara aman dengan nama file UUID acak.
     *
     * @return array{path: string, original_name: string, resolved_type: string}
     */
    public function storeSafeAttachment(UploadedFile $file, string $directory): array
    {
        if (!$file->isValid()) {
            throw ValidationException::withMessages(['file' => ['File lampiran tidak valid.']]);
        }

        $rawOrig = (string) $file->getClientOriginalName();
        $cleanOrig = $this->sanitizeFilename($rawOrig);

        // Tolak ekstensi ganda berbahaya seperti shell.php.jpg atau script.js.pdf
        if (preg_match('/\.(php|phtml|phar|exe|bat|cmd|sh|js|jsp|asp|aspx|html|htm|svg)\./i', $rawOrig)) {
            throw ValidationException::withMessages([
                'file' => ['Nama file mengandung ekstensi berbahaya dan ditolak oleh sistem keamanan.'],
            ]);
        }

        $realPath = $file->getRealPath();
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detectedMime = (string) $finfo->file($realPath);

        if (isset(self::ALLOWED_IMAGE_MIMES[$detectedMime])) {
            $path = $this->storeSafeImage($file, $directory, 2400);
            return [
                'path' => $path,
                'original_name' => $cleanOrig,
                'resolved_type' => 'image',
            ];
        }

        if (!isset(self::ALLOWED_DOCUMENT_MIMES[$detectedMime])) {
            throw ValidationException::withMessages([
                'file' => ['Tipe file tidak diizinkan. Gunakan hanya PDF, Office (Word/Excel), CSV, TXT, ZIP, atau Gambar.'],
            ]);
        }

        // Cek awal isi file terhadap skrip PHP / HTML XSS
        $head = (string) @file_get_contents($realPath, false, null, 0, 16384);
        if (preg_match('/<\?php|<\?=|<script\b/i', $head)) {
            throw ValidationException::withMessages([
                'file' => ['File ditolak karena terdeteksi mengandung skrip berbahaya.'],
            ]);
        }

        $ext = self::ALLOWED_DOCUMENT_MIMES[$detectedMime];
        $safeName = Str::uuid() . '.' . $ext;
        $path = Storage::disk('public')->putFileAs(trim($directory, '/'), $file, $safeName);

        return [
            'path' => $path,
            'original_name' => $cleanOrig,
            'resolved_type' => 'file',
        ];
    }

    /**
     * Pastikan tautan eksternal hanya menggunakan protokol http:// atau https:// (cegah XSS javascript:).
     */
    public function validateSafeUrl(string $url): string
    {
        $trimmed = trim($url);
        $scheme = strtolower((string) parse_url($trimmed, PHP_URL_SCHEME));
        if (!in_array($scheme, ['http', 'https'], true)) {
            throw ValidationException::withMessages([
                'url' => ['Tautan harus diawali dengan http:// atau https://.'],
            ]);
        }
        return $trimmed;
    }

    public function sanitizeFilename(string $filename): string
    {
        $base = basename(str_replace(['\\', '/'], DIRECTORY_SEPARATOR, $filename));
        $clean = preg_replace('/[^\p{L}\p{N}\s\.\-_()]/u', '', $base);
        $clean = trim((string) $clean);
        return $clean !== '' ? Str::limit($clean, 160, '') : 'lampiran';
    }

    public static function publicUrl(?string $path): ?string
    {
        if (!$path) {
            return null;
        }
        /** @var \Illuminate\Filesystem\FilesystemAdapter $disk */
        $disk = Storage::disk('public');
        return $disk->url($path);
    }
}
