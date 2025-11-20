<?php

namespace App\Policies;

use App\Models\Announcement;
use App\Models\User;
use Illuminate\Auth\Access\HandlesAuthorization;

class AnnouncementPolicy
{
    use HandlesAuthorization;

    /**
     * Izinkan semua pengguna yang login untuk melihat semua pengumuman.
     */
    public function viewAny(User $user): bool
    {
        return true;
    }

    /**
     * Izinkan semua pengguna yang login untuk membuat pengumuman.
     */
    public function create(User $user): bool
    {
        return true;
    }

    /**
     * Tentukan apakah pengguna dapat memperbarui pengumuman.
     * HANYA jika dia adalah pembuatnya.
     */
    public function update(User $user, Announcement $announcement): bool
    {
        return $user->id === $announcement->user_id;
    }

    /**
     * Tentukan apakah pengguna dapat menghapus pengumuman.
     * HANYA jika dia adalah pembuatnya.
     */
    public function delete(User $user, Announcement $announcement): bool
    {
        return $user->id === $announcement->user_id;
    }
}