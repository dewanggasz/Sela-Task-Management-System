<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use ZipArchive;

class DatabaseBackupService
{
    private string $backupDir;

    public function __construct()
    {
        $this->backupDir = storage_path('app' . DIRECTORY_SEPARATOR . 'private' . DIRECTORY_SEPARATOR . 'backups');
        if (!File::isDirectory($this->backupDir)) {
            File::makeDirectory($this->backupDir, 0750, true);
        }
    }

    public function listBackups(): array
    {
        $files = File::files($this->backupDir);
        $items = [];

        foreach ($files as $file) {
            $name = $file->getFilename();
            if (!preg_match('/^[A-Za-z0-9._-]+\.(sql|zip)$/', $name)) {
                continue;
            }
            $size = $file->getSize();
            $ext = strtolower($file->getExtension());
            $items[] = [
                'filename' => $name,
                'type' => $ext === 'zip' ? 'full_zip' : 'database_sql',
                'size_bytes' => $size,
                'size_human' => $this->formatBytes($size),
                'created_at' => date('c', $file->getMTime()),
            ];
        }

        usort($items, fn($a, $b) => strcmp($b['created_at'], $a['created_at']));
        return $items;
    }

    /**
     * Buat backup database (.sql) atau full backup (.zip berisi database.sql + file unggahan).
     * Memakai PDO chunked streaming agar hemat memori dan berjalan mulus di Windows/WAMP maupun Linux server.
     */
    public function createBackup(bool $includeMedia = false): array
    {
        $timestamp = now()->format('Ymd_His');
        $dbName = (string) config('database.connections.mysql.database', 'taskwise_api');
        $safeDb = preg_replace('/[^A-Za-z0-9_-]/', '', $dbName) ?: 'sela';
        $sqlFilename = "sela_backup_{$safeDb}_{$timestamp}.sql";
        $sqlPath = $this->backupDir . DIRECTORY_SEPARATOR . $sqlFilename;

        $this->dumpDatabaseViaPdo($sqlPath, $dbName);

        $finalFilename = $sqlFilename;
        $finalPath = $sqlPath;

        if ($includeMedia && class_exists(ZipArchive::class)) {
            $zipFilename = "sela_full_backup_{$safeDb}_{$timestamp}.zip";
            $zipPath = $this->backupDir . DIRECTORY_SEPARATOR . $zipFilename;
            $zip = new ZipArchive();

            if ($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) === true) {
                $zip->addFile($sqlPath, $sqlFilename);

                $publicStorage = storage_path('app' . DIRECTORY_SEPARATOR . 'public');
                if (File::isDirectory($publicStorage)) {
                    foreach (File::allFiles($publicStorage) as $mediaFile) {
                        $ext = strtolower($mediaFile->getExtension());
                        if (in_array($ext, ['php', 'phtml', 'phar', 'htaccess'], true) || str_starts_with($mediaFile->getFilename(), '.')) {
                            continue;
                        }
                        $relPath = 'media/' . str_replace('\\', '/', $mediaFile->getRelativePathname());
                        $zip->addFile($mediaFile->getRealPath(), $relPath);
                    }
                }
                $zip->close();
                @unlink($sqlPath);
                $finalFilename = $zipFilename;
                $finalPath = $zipPath;
            }
        }

        $size = File::exists($finalPath) ? File::size($finalPath) : 0;

        return [
            'filename' => $finalFilename,
            'type' => str_ends_with($finalFilename, '.zip') ? 'full_zip' : 'database_sql',
            'size_bytes' => $size,
            'size_human' => $this->formatBytes($size),
            'created_at' => now()->toIso8601String(),
        ];
    }

    public function resolveSafePath(string $filename): ?string
    {
        $base = basename($filename);
        if (!preg_match('/^[A-Za-z0-9._-]+\.(sql|zip)$/', $base)) {
            return null;
        }
        $candidate = realpath($this->backupDir . DIRECTORY_SEPARATOR . $base);
        $allowedRoot = realpath($this->backupDir);
        if (!$candidate || !$allowedRoot || !str_starts_with($candidate, $allowedRoot)) {
            return null;
        }
        return $candidate;
    }

    public function deleteBackup(string $filename): bool
    {
        $path = $this->resolveSafePath($filename);
        if (!$path || !File::exists($path)) {
            return false;
        }
        return File::delete($path);
    }

    private function dumpDatabaseViaPdo(string $outputPath, string $dbName): void
    {
        $pdo = DB::connection()->getPdo();
        $fh = fopen($outputPath, 'wb');
        if ($fh === false) {
            throw new \RuntimeException('Tidak dapat menulis file backup di server.');
        }

        try {
            fwrite($fh, "-- Sela Database Backup\n");
            fwrite($fh, "-- Database: {$dbName}\n");
            fwrite($fh, "-- Generated at: " . now()->toDateTimeString() . "\n\n");
            fwrite($fh, "SET FOREIGN_KEY_CHECKS=0;\n");
            fwrite($fh, "SET SQL_MODE='NO_AUTO_VALUE_ON_ZERO';\n\n");

            $tablesStmt = $pdo->query('SHOW FULL TABLES WHERE Table_type = "BASE TABLE"');
            $tables = $tablesStmt ? $tablesStmt->fetchAll(\PDO::FETCH_COLUMN, 0) : [];

            foreach ($tables as $table) {
                $safeTable = str_replace('`', '``', (string) $table);
                $createRow = $pdo->query("SHOW CREATE TABLE `{$safeTable}`")->fetch(\PDO::FETCH_NUM);
                if (!$createRow || empty($createRow[1])) {
                    continue;
                }

                fwrite($fh, "-- --------------------------------------------------------\n");
                fwrite($fh, "-- Table: `{$safeTable}`\n");
                fwrite($fh, "-- --------------------------------------------------------\n");
                fwrite($fh, "DROP TABLE IF EXISTS `{$safeTable}`;\n");
                fwrite($fh, $createRow[1] . ";\n\n");

                // Skip tabel sesi/cache sementara agar backup ringkas & cepat
                if (in_array($table, ['sessions', 'cache', 'cache_locks'], true)) {
                    continue;
                }

                $count = (int) $pdo->query("SELECT COUNT(*) FROM `{$safeTable}`")->fetchColumn();
                if ($count === 0) {
                    continue;
                }

                $chunkSize = 200;
                for ($offset = 0; $offset < $count; $offset += $chunkSize) {
                    $stmt = $pdo->query("SELECT * FROM `{$safeTable}` LIMIT {$chunkSize} OFFSET {$offset}");
                    $rows = $stmt ? $stmt->fetchAll(\PDO::FETCH_ASSOC) : [];
                    if (empty($rows)) {
                        break;
                    }

                    $columns = array_map(fn($c) => '`' . str_replace('`', '``', $c) . '`', array_keys($rows[0]));
                    $colList = implode(', ', $columns);

                    $valuesSql = [];
                    foreach ($rows as $row) {
                        $escaped = [];
                        foreach ($row as $val) {
                            $escaped[] = $val === null ? 'NULL' : $pdo->quote((string) $val);
                        }
                        $valuesSql[] = '(' . implode(', ', $escaped) . ')';
                    }

                    fwrite($fh, "INSERT INTO `{$safeTable}` ({$colList}) VALUES\n" . implode(",\n", $valuesSql) . ";\n");
                }
                fwrite($fh, "\n");
            }

            fwrite($fh, "SET FOREIGN_KEY_CHECKS=1;\n");
        } finally {
            fclose($fh);
        }
    }

    private function formatBytes(int $bytes): string
    {
        if ($bytes >= 1048576) {
            return round($bytes / 1048576, 2) . ' MB';
        }
        if ($bytes >= 1024) {
            return round($bytes / 1024, 1) . ' KB';
        }
        return $bytes . ' B';
    }
}
