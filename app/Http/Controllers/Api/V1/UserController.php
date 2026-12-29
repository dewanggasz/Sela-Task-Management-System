<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\UserResource;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class UserController extends Controller
{
    public function index(Request $request)
    {
        /** @var \App\Models\User $loggedInUser */
        $loggedInUser = $request->user();

        if ($request->has('page')) {
            if (!$loggedInUser->hasAdminPrivileges()) {
                abort(403, 'Akses ditolak.');
            }

            $query = User::query();

            // Semi-admin hanya dapat mengelola karyawan (tidak melihat/mengubah admin untuk keamanan manajemen user)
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

            $perPage = $request->input('per_page', 10);
            $users = $query->paginate($perPage);
        } else {
            // Dropdown daftar user untuk kolaborator, PIC, mention, & filter
            $query = User::query();

            if ($request->boolean('for_stats') && $loggedInUser->hasAdminPrivileges()) {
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

        if (!$loggedInUser->hasAdminPrivileges()) {
            abort(403, 'Hanya admin yang dapat membuat pengguna baru.');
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

        $user = User::create([
            'name' => $validated['name'],
            'username' => $username,
            'email' => $validated['email'],
            'password' => Hash::make($validated['password']),
            'role' => $validated['role'],
            'jabatan' => $validated['jabatan'] ?? null,
            'division' => $validated['division'] ?? null,
        ]);

        return new UserResource($user);
    }

    public function update(Request $request, User $user)
    {
        /** @var \App\Models\User $loggedInUser */
        $loggedInUser = $request->user();

        if (!$loggedInUser->hasAdminPrivileges()) {
            abort(403, 'Hanya admin yang dapat memperbarui pengguna.');
        }

        // Cegah semi_admin mengubah admin atau semi_admin lain
        if (!$loggedInUser->isAdmin() && $user->role !== 'employee') {
            abort(403, 'Semi-Admin hanya diperbolehkan mengelola akun Karyawan.');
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
        ]);

        $user->fill([
            'name' => $validated['name'],
            'username' => $validated['username'] ?? $user->username,
            'email' => $validated['email'],
            'role' => $validated['role'],
            'jabatan' => $validated['jabatan'] ?? null,
            'division' => $validated['division'] ?? $user->division,
        ]);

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

    public function show(Request $request, User $user)
    {
        /** @var \App\Models\User $loggedInUser */
        $loggedInUser = $request->user();

        if (!$loggedInUser->hasAdminPrivileges()) {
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

        if (!$loggedInUser->hasAdminPrivileges()) {
            abort(403, 'Hanya admin yang dapat menghapus pengguna.');
        }

        if ($loggedInUser->id === $user->id) {
            abort(403, 'Anda tidak dapat menghapus akun Anda sendiri.');
        }

        // Cegah semi_admin menghapus admin atau semi_admin
        if (!$loggedInUser->isAdmin() && $user->role !== 'employee') {
            abort(403, 'Semi-Admin hanya diperbolehkan menghapus akun Karyawan.');
        }

        $user->delete();

        return response()->noContent();
    }
}
