<?php

namespace App\Policies;

use App\Models\Announcement;
use App\Models\User;
use Illuminate\Auth\Access\HandlesAuthorization;

class AnnouncementPolicy
{
    use HandlesAuthorization;

    public function before(User $user, string $ability): ?bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        return null;
    }

    public function viewAny(User $user): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return $user->hasPermission('announcements.create');
    }

    public function update(User $user, Announcement $announcement): bool
    {
        return $user->hasPermission('announcements.create')
            && ($user->id === $announcement->user_id || $user->hasAdminPrivileges());
    }

    public function delete(User $user, Announcement $announcement): bool
    {
        return $user->hasPermission('announcements.delete')
            && ($user->id === $announcement->user_id || $user->hasAdminPrivileges());
    }
}
