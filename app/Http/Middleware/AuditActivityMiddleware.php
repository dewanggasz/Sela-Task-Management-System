<?php

namespace App\Http\Middleware;

use App\Services\SystemLogService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AuditActivityMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        try {
            $method = strtoupper($request->method());
            $path = '/' . ltrim($request->path(), '/');
            $status = $response->getStatusCode();

            // Abaikan GET sukses agar tidak membebani database; hanya catat mutasi data atau error/peringatan
            if ($method === 'GET' && $status < 400) {
                return $response;
            }

            // Abaikan endpoint login/logout karena sudah dicatat secara eksplisit dengan detail lebih akurat
            if (in_array($path, ['/api/login', '/api/v1/logout'], true)) {
                return $response;
            }

            // Abaikan penandaan baca notifikasi berulang agar log tidak berisik
            if (str_contains($path, '/notifications/') && $status < 400) {
                return $response;
            }

            [$category, $actionLabel] = $this->classify($method, $path);
            $level = $status >= 500 ? 'error' : ($status >= 400 ? 'warning' : 'info');

            $actorName = $request->user()?->name ?? 'Tamu';
            $targetHint = $request->input('title')
                ?? $request->input('name')
                ?? $request->input('username')
                ?? $request->input('status');

            $description = "{$actorName} melakukan {$actionLabel}";
            if (is_string($targetHint) && trim($targetHint) !== '') {
                $description .= ' ("' . mb_substr(trim($targetHint), 0, 80) . '")';
            }
            if ($status >= 400) {
                $description .= " [HTTP {$status}]";
            }

            $context = [];
            if ($status === 422 && $category === 'upload') {
                $context['security_note'] = 'Validasi keamanan file menolak unggahan.';
            }

            SystemLogService::record(
                category: $category,
                action: strtolower($method) . '.' . $category,
                description: $description,
                level: $level,
                context: $context,
                statusCode: $status
            );
        } catch (\Throwable $e) {
            // Jangan ganggu response API
        }

        return $response;
    }

    private function classify(string $method, string $path): array
    {
        $verb = match ($method) {
            'POST' => 'membuat / mengirim',
            'PUT', 'PATCH' => 'memperbarui',
            'DELETE' => 'menghapus',
            default => 'mengakses',
        };

        if (
            str_contains($path, '/attachments') ||
            str_contains($path, '/evidence') ||
            str_contains($path, '/letterheads') ||
            str_contains($path, '/user/photo')
        ) {
            return ['upload', "{$verb} file / media"];
        }
        if (str_contains($path, '/admin/backups')) {
            return ['backup', "{$verb} backup sistem"];
        }
        if (str_contains($path, '/admin/logs')) {
            return ['system', "{$verb} arsip log sistem"];
        }
        if (str_contains($path, '/complaints')) {
            return ['complaint', "{$verb} pengajuan keluhan"];
        }
        if (str_contains($path, '/tasks')) {
            return ['task', "{$verb} tugas"];
        }
        if (str_contains($path, '/projects')) {
            return ['project', "{$verb} proyek"];
        }
        if (str_contains($path, '/users') || str_contains($path, '/user/')) {
            return ['user', "{$verb} akun / profil pengguna"];
        }
        if (str_contains($path, '/tools/')) {
            return ['tools', "{$verb} data Tools (MoM / Whiteboard)"];
        }
        if (str_contains($path, '/announcements')) {
            return ['announcement', "{$verb} pengumuman"];
        }
        if (str_contains($path, '/journals')) {
            return ['journal', "{$verb} jurnal harian"];
        }

        return ['system', "{$verb} sumber daya ({$path})"];
    }
}
