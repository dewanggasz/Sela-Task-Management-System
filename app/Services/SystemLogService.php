<?php

namespace App\Services;

use App\Models\SystemLog;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

class SystemLogService
{
    /**
     * Catat log aktivitas / keamanan / error secara ringan tanpa pernah mengganggu alur utama.
     */
    public static function record(
        string $category,
        string $action,
        string $description,
        string $level = 'info',
        array $context = [],
        ?int $statusCode = null,
        ?User $actor = null
    ): void {
        try {
            $request = app()->bound('request') ? request() : null;
            $user = $actor ?? Auth::user();

            $safeContext = self::sanitizeContext($context);

            SystemLog::create([
                'user_id' => $user?->id,
                'user_name' => $user?->name ?? ($context['login_identifier'] ?? null),
                'level' => in_array($level, ['info', 'warning', 'error'], true) ? $level : 'info',
                'category' => Str::limit($category, 32, ''),
                'action' => Str::limit($action, 100, ''),
                'description' => Str::limit($description, 2000, '...'),
                'method' => $request ? Str::limit($request->method(), 10, '') : null,
                'route' => $request ? Str::limit('/' . ltrim($request->path(), '/'), 180, '') : null,
                'status_code' => $statusCode,
                'ip_address' => $request?->ip(),
                'user_agent' => $request ? Str::limit((string) $request->userAgent(), 255, '') : null,
                'context' => !empty($safeContext) ? $safeContext : null,
                'created_at' => now(),
            ]);
        } catch (\Throwable $e) {
            // Jangan sampai kegagalan penulisan log mengganggu aplikasi utama
        }
    }

    /**
     * Catat exception server yang tidak terduga (5xx / runtime error).
     */
    public static function recordException(\Throwable $e): void
    {
        if (
            $e instanceof ValidationException ||
            $e instanceof AuthenticationException ||
            $e instanceof AuthorizationException
        ) {
            return;
        }

        if ($e instanceof HttpExceptionInterface && $e->getStatusCode() < 500) {
            return;
        }

        $statusCode = $e instanceof HttpExceptionInterface ? $e->getStatusCode() : 500;
        $shortClass = class_basename($e);

        self::record(
            category: 'error',
            action: "exception.{$shortClass}",
            description: Str::limit($e->getMessage() ?: $shortClass, 1000),
            level: 'error',
            context: [
                'exception' => get_class($e),
                'file' => str_replace(base_path() . DIRECTORY_SEPARATOR, '', $e->getFile()),
                'line' => $e->getLine(),
            ],
            statusCode: $statusCode
        );
    }

    private static function sanitizeContext(array $context): array
    {
        $blockedKeys = ['password', 'current_password', 'password_confirmation', 'token', 'api_key', 'secret'];
        $clean = [];

        foreach ($context as $key => $val) {
            $lower = strtolower((string) $key);
            if (in_array($lower, $blockedKeys, true)) {
                $clean[$key] = '[REDACTED]';
                continue;
            }
            if (is_string($val)) {
                $clean[$key] = Str::limit($val, 300, '...');
            } elseif (is_scalar($val) || is_null($val)) {
                $clean[$key] = $val;
            } elseif (is_array($val)) {
                $clean[$key] = array_slice($val, 0, 15);
            }
        }

        return $clean;
    }
}
