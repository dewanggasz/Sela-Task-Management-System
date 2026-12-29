<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\SecureUploadService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class ProfileController extends Controller
{
    public const AVATAR_PRESETS = [
        'kucing-teh',
        'panda-fokus',
        'rubah-kreatif',
        'burung-hantu',
        'beruang-hangat',
        'kelinci-gesit',
        'koala-santai',
        'shiba-ceria',
        'pinguin-rapi',
        'tupai-sigap',
        'kapibara-tenang',
        'kura-sabar',
        'astronot-sela',
        'robot-ramah',
        'lebah-sigap',
        'kaktus-senyum',
    ];
    /**
     * Update the user's profile information (name).
     */
    public function updateProfile(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'username' => ['sometimes', 'nullable', 'string', 'alpha_dash', 'min:3', 'max:60', \Illuminate\Validation\Rule::unique('users')->ignore($request->user()->id)],
        ]);

        $request->user()->update($validated);

        return response()->json(['message' => 'Profil berhasil diperbarui.']);
    }

    /**
     * Update the user's password.
     */
    public function updatePassword(Request $request)
    {
        $validated = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', Password::defaults(), 'confirmed'],
        ]);

        // --- PERUBAHAN DI SINI: Logika Pengecekan Password ---
        // Cek apakah password baru sama dengan yang lama (yang juga sama dengan current_password)
        if (Hash::check($validated['password'], $request->user()->password)) {
            throw ValidationException::withMessages([
                'password' => ['Password baru tidak boleh sama dengan password Anda saat ini.'],
            ]);
        }

        $request->user()->update([
            'password' => Hash::make($validated['password']),
        ]);

        return response()->json(['message' => 'Password berhasil diperbarui.']);
    }

    /**
     * Update the user's profile photo.
     */
    public function updatePhoto(Request $request, SecureUploadService $uploadService)
    {
        $request->validate([
            'photo' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ]);

        $user = $request->user();
        $path = $uploadService->storeSafeImage($request->file('photo'), 'profile-photos', 800);

        if ($user->profile_photo_path && !str_starts_with($user->profile_photo_path, 'preset:')) {
            Storage::disk('public')->delete($user->profile_photo_path);
        }

        $user->update([
            'profile_photo_path' => $path,
        ]);

        return response()->json([
            'message' => 'Foto profil berhasil diperbarui.',
            'profile_photo_url' => $user->fresh()->profile_photo_url,
        ]);
    }

    /**
     * Pilih avatar ilustrasi bawaan Sela yang lucu & ramah.
     */
    public function updateAvatarPreset(Request $request)
    {
        $validated = $request->validate([
            'avatar_id' => ['required', 'string', Rule::in(self::AVATAR_PRESETS)],
        ]);

        $user = $request->user();
        if ($user->profile_photo_path && !str_starts_with($user->profile_photo_path, 'preset:')) {
            Storage::disk('public')->delete($user->profile_photo_path);
        }

        $user->update([
            'profile_photo_path' => 'preset:' . $validated['avatar_id'],
        ]);

        return response()->json([
            'message' => 'Avatar profil berhasil diperbarui.',
            'profile_photo_url' => $user->fresh()->profile_photo_url,
        ]);
    }

    /**
     * Simpan preferensi tampilan, tema warna, & pengaturan ruang kerja pribadi pengguna.
     */
    public function updatePreferences(Request $request)
    {
        $validated = $request->validate([
            'theme' => ['sometimes', Rule::in(['forest', 'ocean', 'slate', 'terracotta', 'plum', 'teal'])],
            'start_page' => ['sometimes', Rule::in(['home', 'myTasks', 'allTasks', 'tools'])],
            'default_task_view' => ['sometimes', Rule::in(['list', 'board', 'timeline', 'calendar'])],
            'density' => ['sometimes', Rule::in(['comfortable', 'compact'])],
            'font_size' => ['sometimes', Rule::in(['small', 'normal', 'large'])],
            'reduce_motion' => ['sometimes', 'boolean'],
            'timer_sound' => ['sometimes', 'boolean'],
            'due_reminders' => ['sometimes', 'boolean'],
            'time_format' => ['sometimes', Rule::in(['24h', '12h'])],
        ]);

        $user = $request->user();
        $current = $user->resolvedPreferences();
        $merged = array_merge($current, $validated);

        $user->update(['preferences' => $merged]);

        return response()->json([
            'message' => 'Pengaturan tampilan dan preferensi berhasil disimpan.',
            'preferences' => $user->fresh()->resolvedPreferences(),
        ]);
    }
}
