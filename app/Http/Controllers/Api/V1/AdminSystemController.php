<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\SystemLog;
use App\Services\DatabaseBackupService;
use App\Services\SystemLogService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;

class AdminSystemController extends Controller
{
    private function ensureLogAccess(Request $request): void
    {
        $user = $request->user();
        if (!$user || (!$user->isAdmin() && !$user->hasPermission('system.view_logs'))) {
            abort(403, 'Anda tidak memiliki izin untuk mengakses log sistem.');
        }
    }

    private function ensureBackupAccess(Request $request): void
    {
        $user = $request->user();
        if (!$user || (!$user->isAdmin() && !$user->hasPermission('system.manage_backups'))) {
            abort(403, 'Anda tidak memiliki izin untuk mengelola backup sistem.');
        }
    }

    // =========================================================
    // AUDIT LOG & LOG AKTIVITAS + ERROR
    // =========================================================

    public function indexLogs(Request $request)
    {
        $this->ensureLogAccess($request);

        $perPage = min(50, max(10, (int) $request->input('per_page', 25)));

        $query = SystemLog::query()->orderByDesc('created_at')->orderByDesc('id');

        if ($level = trim((string) $request->input('level', ''))) {
            $query->where('level', $level);
        }

        if ($category = trim((string) $request->input('category', ''))) {
            $query->where('category', $category);
        }

        if ($userId = $request->input('user_id')) {
            $query->where('user_id', (int) $userId);
        }

        if ($dateFrom = trim((string) $request->input('date_from', ''))) {
            $query->where('created_at', '>=', "{$dateFrom} 00:00:00");
        }

        if ($dateTo = trim((string) $request->input('date_to', ''))) {
            $query->where('created_at', '<=', "{$dateTo} 23:59:59");
        }

        if ($search = trim((string) $request->input('q', ''))) {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $search) . '%';
            $query->where(function ($sub) use ($like) {
                $sub->where('description', 'like', $like)
                    ->orWhere('action', 'like', $like)
                    ->orWhere('user_name', 'like', $like)
                    ->orWhere('route', 'like', $like)
                    ->orWhere('ip_address', 'like', $like);
            });
        }

        $paginated = $query->paginate($perPage);

        // Ringkasan cepat 24 jam terakhir memanfaatkan composite index (created_at / level, created_at)
        $since24h = now()->subDay();
        $stats = [
            'total_24h' => SystemLog::where('created_at', '>=', $since24h)->count(),
            'errors_24h' => SystemLog::where('level', 'error')->where('created_at', '>=', $since24h)->count(),
            'warnings_24h' => SystemLog::where('level', 'warning')->where('created_at', '>=', $since24h)->count(),
            'active_users_24h' => SystemLog::where('created_at', '>=', $since24h)
                ->whereNotNull('user_id')
                ->distinct('user_id')
                ->count('user_id'),
        ];

        return response()->json([
            'data' => $paginated->items(),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
            'stats' => $stats,
        ]);
    }

    public function pruneLogs(Request $request)
    {
        $this->ensureLogAccess($request);

        $validated = $request->validate([
            'days' => 'sometimes|integer|min:7|max:365',
        ]);

        $days = (int) ($validated['days'] ?? 30);
        $cutoff = now()->subDays($days);
        $deleted = SystemLog::where('created_at', '<', $cutoff)->delete();

        SystemLogService::record(
            category: 'system',
            action: 'logs.prune',
            description: "{$request->user()->name} membersihkan {$deleted} arsip log yang lebih lama dari {$days} hari.",
            level: 'info'
        );

        return response()->json([
            'message' => "{$deleted} catatan log lebih lama dari {$days} hari berhasil dibersihkan.",
            'deleted' => $deleted,
        ]);
    }

    /**
     * Baca bagian akhir storage/logs/laravel.log secara efisien (maksimal 96 KB terakhir via fseek).
     */
    public function serverErrorLog(Request $request)
    {
        $this->ensureLogAccess($request);

        $logFile = storage_path('logs' . DIRECTORY_SEPARATOR . 'laravel.log');
        $search = strtolower(trim((string) $request->input('q', '')));

        if (!File::exists($logFile)) {
            return response()->json([
                'entries' => [],
                'file_size_kb' => 0,
            ]);
        }

        $fileSize = filesize($logFile) ?: 0;
        $maxBytes = 98304; // 96 KB tail agar selalu instan dan hemat RAM
        $fh = fopen($logFile, 'rb');
        if ($fh === false) {
            return response()->json(['entries' => [], 'file_size_kb' => 0]);
        }

        if ($fileSize > $maxBytes) {
            fseek($fh, -$maxBytes, SEEK_END);
        }
        $chunk = (string) fread($fh, $maxBytes);
        fclose($fh);

        $lines = preg_split('/\r\n|\r|\n/', $chunk);
        $entries = [];
        $current = null;

        foreach ($lines as $line) {
            if (preg_match('/^\[(\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2})\]\s+([A-Za-z0-9_-]+)\.([A-Z]+):\s*(.*)$/', $line, $m)) {
                if ($current) {
                    $entries[] = $current;
                }
                $current = [
                    'timestamp' => $m[1],
                    'env' => $m[2],
                    'level' => strtolower($m[3]),
                    'message' => mb_substr($m[4], 0, 600),
                    'trace' => '',
                ];
            } elseif ($current && strlen($current['trace']) < 900 && trim($line) !== '') {
                $current['trace'] .= ($current['trace'] ? "\n" : '') . mb_substr($line, 0, 220);
            }
        }
        if ($current) {
            $entries[] = $current;
        }

        $entries = array_reverse($entries);
        if ($search !== '') {
            $entries = array_values(array_filter(
                $entries,
                fn($e) => str_contains(strtolower($e['message'] . ' ' . $e['level'] . ' ' . $e['trace']), $search)
            ));
        }

        return response()->json([
            'entries' => array_slice($entries, 0, 60),
            'file_size_kb' => round($fileSize / 1024, 1),
        ]);
    }

    // =========================================================
    // BACKUP DATABASE & MEDIA (ADMIN ONLY)
    // =========================================================

    public function listBackups(Request $request, DatabaseBackupService $backupService)
    {
        $this->ensureBackupAccess($request);

        return response()->json([
            'data' => $backupService->listBackups(),
            'zip_supported' => class_exists(\ZipArchive::class),
        ]);
    }

    public function createBackup(Request $request, DatabaseBackupService $backupService)
    {
        $this->ensureBackupAccess($request);

        $validated = $request->validate([
            'include_media' => 'sometimes|boolean',
        ]);

        $includeMedia = (bool) ($validated['include_media'] ?? false);
        $created = $backupService->createBackup($includeMedia);

        SystemLogService::record(
            category: 'backup',
            action: 'backup.create',
            description: "{$request->user()->name} membuat cadangan data ({$created['filename']}, {$created['size_human']}).",
            level: 'info'
        );

        return response()->json([
            'message' => 'Backup berhasil dibuat dan siap diunduh.',
            'data' => $created,
        ], 201);
    }

    public function downloadBackup(Request $request, string $filename, DatabaseBackupService $backupService)
    {
        $this->ensureBackupAccess($request);

        $path = $backupService->resolveSafePath($filename);
        if (!$path) {
            abort(404, 'File backup tidak ditemukan.');
        }

        SystemLogService::record(
            category: 'backup',
            action: 'backup.download',
            description: "{$request->user()->name} mengunduh file backup ({$filename}).",
            level: 'info'
        );

        return response()->download($path, basename($path));
    }

    public function deleteBackup(Request $request, string $filename, DatabaseBackupService $backupService)
    {
        $this->ensureBackupAccess($request);

        $deleted = $backupService->deleteBackup($filename);
        if (!$deleted) {
            abort(404, 'File backup tidak ditemukan.');
        }

        SystemLogService::record(
            category: 'backup',
            action: 'backup.delete',
            description: "{$request->user()->name} menghapus arsip backup ({$filename}).",
            level: 'warning'
        );

        return response()->noContent();
    }
}
