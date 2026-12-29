<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\UserResource;
use App\Models\User;
use App\Services\SystemLogService;
use App\Support\Permissions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class UserController extends Controller
{
    public function permissionsCatalog()
    {
        return response()->json([
            'groups' => Permissions::catalog(),
            'role_defaults' => [
                'admin' => Permissions::defaultsForRole('admin'),
                'semi_admin' => Permissions::defaultsForRole('semi_admin'),
                'employee' => Permissions::defaultsForRole('employee'),
            ],
        ]);
    }

    public function index(Request $request)
    {
        /** @var \App\Models\User $loggedInUser */
        $loggedInUser = $request->user();

        if ($request->has('page')) {
            if (!$loggedInUser->hasPermission('users.view') && !$loggedInUser->hasAdminPrivileges()) {
                abort(403, 'Anda tidak memiliki hak akses untuk melihat daftar pengguna.');
            }

            $query = User::query();

            // Non-admin hanya mengelola karyawan (tidak dapat mengubah admin)
            if (!$loggedInUser->isAdmin()) {
                $query->where('role', 'employee');
            }

            if ($request->filled('role') && $request->role !== 'all') {
                $query->where('role', $request->role);
            }

            if ($request->filled('jabatan')) {
                $query->where('jabatan', 'like', '%' . $request->jabatan . '%');
            }

            $sortBy = $request->input('sort_by', 'name_asc');
            match ($sortBy) {
                'name_desc' => $query->orderBy('name', 'desc'),
                'email_asc' => $query->orderBy('email', 'asc'),
                'email_desc' => $query->orderBy('email', 'desc'),
                'jabatan_asc' => $query->orderBy('jabatan', 'asc'),
                'jabatan_desc' => $query->orderBy('jabatan', 'desc'),
                default => $query->orderBy('name', 'asc'),
            };

            $perPage = min(50, max(5, (int) $request->input('per_page', 10)));
            $users = $query->paginate($perPage);
        } else {
            $query = User::query();

            if ($request->boolean('for_stats') && ($loggedInUser->hasPermission('analytics.view_all_users') || $loggedInUser->hasAdminPrivileges())) {
                $query->whereIn('role', ['employee', 'semi_admin']);
            }

            $users = $query->orderBy('name')->get();
        }

        return UserResource::collection($users);
    }

    public function store(Request $request)
    {
        /** @var \App\Models\User $loggedInUser */
        $loggedInUser = $request->user();

        if (!$loggedInUser->hasPermission('users.manage')) {
            abort(403, 'Anda tidak memiliki izin untuk membuat pengguna baru.');
        }

        $allowedRoles = $loggedInUser->isAdmin()
            ? ['admin', 'semi_admin', 'employee']
            : ['employee'];

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'username' => ['nullable', 'string', 'alpha_dash', 'min:3', 'max:60', 'unique:users'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users'],
            'password' => ['required', 'confirmed', Password::defaults()],
            'role' => ['required', Rule::in($allowedRoles)],
            'jabatan' => ['nullable', 'string', 'max:255'],
            'division' => ['nullable', 'string', 'max:255'],
            'permissions' => ['nullable', 'array'],
        ]);

        $username = $validated['username'] ?? null;
        if (!$username) {
            $base = \Illuminate\Support\Str::slug(\Illuminate\Support\Str::before($validated['email'], '@'), '_');
            $username = $base ?: 'user';
            $suffix = 1;
            while (User::where('username', $username)->exists()) {
                $username = ($base ?: 'user') . '_' . $suffix++;
            }
        }

        $sanitizedPerms = $loggedInUser->isAdmin() && isset($validated['permissions'])
            ? $this->sanitizePermissions($validated['permissions'])
            : null;

        $user = User::create([
            'name' => $validated['name'],
            'username' => $username,
            'email' => $validated['email'],
            'password' => Hash::make($validated['password']),
            'role' => $validated['role'],
            'permissions' => $validated['role'] === 'admin' ? null : $sanitizedPerms,
            'jabatan' => $validated['jabatan'] ?? null,
            'division' => $validated['division'] ?? null,
        ]);

        return new UserResource($user);
    }

    public function update(Request $request, User $user)
    {
        /** @var \App\Models\User $loggedInUser */
        $loggedInUser = $request->user();

        if (!$loggedInUser->hasPermission('users.manage')) {
            abort(403, 'Anda tidak memiliki izin untuk memperbarui pengguna.');
        }

        if (!$loggedInUser->isAdmin() && $user->role !== 'employee') {
            abort(403, 'Hanya Admin utama yang diperbolehkan mengelola akun Admin atau Semi-Admin.');
        }

        $allowedRoles = $loggedInUser->isAdmin()
            ? ['admin', 'semi_admin', 'employee']
            : ['employee'];

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'username' => ['nullable', 'string', 'alpha_dash', 'min:3', 'max:60', Rule::unique('users')->ignore($user->id)],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique('users')->ignore($user->id)],
            'role' => ['required', Rule::in($allowedRoles)],
            'password' => ['nullable', 'confirmed', Password::defaults()],
            'jabatan' => ['nullable', 'string', 'max:255'],
            'division' => ['nullable', 'string', 'max:255'],
            'permissions' => ['nullable', 'array'],
        ]);

        $user->fill([
            'name' => $validated['name'],
            'username' => $validated['username'] ?? $user->username,
            'email' => $validated['email'],
            'role' => $validated['role'],
            'jabatan' => $validated['jabatan'] ?? null,
            'division' => $validated['division'] ?? $user->division,
        ]);

        if ($loggedInUser->isAdmin() && array_key_exists('permissions', $validated)) {
            $user->permissions = ($validated['role'] === 'admin' || $validated['permissions'] === null)
                ? null
                : $this->sanitizePermissions($validated['permissions']);
        }

        if (!empty($validated['password'])) {
            if (Hash::check($validated['password'], $user->password)) {
                throw ValidationException::withMessages([
                    'password' => ['Password baru tidak boleh sama dengan password yang lama.'],
                ]);
            }
            $user->password = Hash::make($validated['password']);
        }

        $user->save();

        return new UserResource($user);
    }

    /**
     * Atur hak akses granular (checkbox permission) per user oleh Admin.
     */
    public function updatePermissions(Request $request, User $user)
    {
        /** @var \App\Models\User $loggedInUser */
        $loggedInUser = $request->user();

        if (!$loggedInUser->isAdmin()) {
            abort(403, 'Hanya Admin utama yang dapat mengatur matriks hak akses pengguna.');
        }

        if ($user->isAdmin()) {
            return response()->json([
                'message' => 'Pengguna dengan peran Admin selalu memiliki akses penuh secara otomatis.',
                'data' => new UserResource($user),
            ]);
        }

        $validated = $request->validate([
            'permissions' => ['nullable', 'array'],
            'reset_to_role_default' => ['sometimes', 'boolean'],
        ]);

        if (!empty($validated['reset_to_role_default']) || $validated['permissions'] === null) {
            $user->permissions = null;
        } else {
            $user->permissions = $this->sanitizePermissions($validated['permissions']);
        }

        $user->save();

        SystemLogService::record(
            category: 'user',
            action: 'user.permissions_updated',
            description: "{$loggedInUser->name} memperbarui hak akses (permissions) untuk {$user->name}.",
            level: 'info'
        );

        return response()->json([
            'message' => "Hak akses untuk {$user->name} berhasil diperbarui.",
            'data' => new UserResource($user->fresh()),
        ]);
    }

    /**
     * Reset / ganti password pengguna lain oleh Admin (atau Semi-Admin khusus untuk Karyawan).
     */
    public function resetPassword(Request $request, User $user)
    {
        /** @var \App\Models\User $loggedInUser */
        $loggedInUser = $request->user();

        if (!$loggedInUser->hasPermission('users.reset_password')) {
            abort(403, 'Anda tidak memiliki izin untuk mereset password pengguna lain.');
        }

        if (!$loggedInUser->isAdmin() && $user->role !== 'employee') {
            abort(403, 'Hanya Admin utama yang dapat mereset password akun Admin atau Semi-Admin.');
        }

        $validated = $request->validate([
            'password' => ['required', 'string', 'min:6', 'confirmed'],
            'revoke_sessions' => ['sometimes', 'boolean'],
        ]);

        $user->update([
            'password' => Hash::make($validated['password']),
        ]);

        if (!empty($validated['revoke_sessions'])) {
            $user->tokens()->delete();
        }

        SystemLogService::record(
            category: 'user',
            action: 'user.password_reset',
            description: "{$loggedInUser->name} mereset password akun {$user->name}" . (!empty($validated['revoke_sessions']) ? ' dan mengeluarkan semua sesi aktif.' : '.'),
            level: 'warning'
        );

        return response()->json([
            'message' => "Password untuk {$user->name} berhasil diperbarui.",
        ]);
    }

    public function show(Request $request, User $user)
    {
        /** @var \App\Models\User $loggedInUser */
        $loggedInUser = $request->user();

        if (!$loggedInUser->hasPermission('users.view') && !$loggedInUser->hasAdminPrivileges()) {
            abort(403, 'Akses ditolak.');
        }

        if (!$loggedInUser->isAdmin() && $user->role === 'admin') {
            abort(403, 'Akses ditolak.');
        }

        return new UserResource($user);
    }

    public function destroy(Request $request, User $user)
    {
        /** @var \App\Models\User $loggedInUser */
        $loggedInUser = $request->user();

        if (!$loggedInUser->hasPermission('users.manage')) {
            abort(403, 'Anda tidak memiliki izin untuk menghapus pengguna.');
        }

        if ($loggedInUser->id === $user->id) {
            abort(403, 'Anda tidak dapat menghapus akun Anda sendiri.');
        }

        if (!$loggedInUser->isAdmin() && $user->role !== 'employee') {
            abort(403, 'Hanya Admin utama yang diperbolehkan menghapus akun Admin atau Semi-Admin.');
        }

        $user->delete();

        return response()->noContent();
    }

    private function sanitizePermissions(array $input): array
    {
        $validKeys = Permissions::allKeys();
        $clean = [];
        foreach ($validKeys as $key) {
            if (array_key_exists($key, $input)) {
                $clean[$key] = (bool) $input[$key];
            }
        }
        return $clean;
    }
}
