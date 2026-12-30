<?php

namespace App\Policies;

use App\Models\Task;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class TaskPolicy
{
    /**
     * Cache peran proyek per-user dalam 1 request untuk mencegah N+1 query saat meload ratusan kartu tugas.
     * @var array<int, array<int, string>>
     */
    private static array $projectRolesCache = [];

    public static function clearCache(): void
    {
        self::$projectRolesCache = [];
    }

    public function before(User $user, string $ability): ?bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        return null;
    }

    private function getUserProjectRoles(User $user): array
    {
        if (!isset(self::$projectRolesCache[$user->id])) {
            $rolesMap = DB::table('project_user')
                ->where('user_id', $user->id)
                ->pluck('role', 'project_id')
                ->map(fn($r) => (string) $r)
                ->all();

            $ownedIds = DB::table('projects')
                ->where('owner_id', $user->id)
                ->whereNull('deleted_at')
                ->pluck('id')
                ->all();

            foreach ($ownedIds as $pid) {
                $rolesMap[(int) $pid] = 'owner';
            }

            self::$projectRolesCache[$user->id] = $rolesMap;
        }

        return self::$projectRolesCache[$user->id];
    }

    private function isProjectMember(User $user, Task $task, array $roles = ['owner', 'admin', 'member', 'viewer']): bool
    {
        if (!$task->project_id) {
            return false;
        }

        $rolesMap = $this->getUserProjectRoles($user);
        $userRole = $rolesMap[(int) $task->project_id] ?? null;

        return $userRole !== null && in_array($userRole, $roles, true);
    }

    public function view(User $user, Task $task): bool
    {
        if ($user->id === $task->user_id || $user->id === $task->assignee_id) {
            return true;
        }

        if ($task->collaborators()->where('users.id', $user->id)->exists()) {
            return true;
        }

        if ($this->isProjectMember($user, $task)) {
            return true;
        }

        if ($user->hasPermission('tasks.view_all') || $user->role === 'semi_admin') {
            $ownerRole = $task->user?->role;
            return in_array($ownerRole, ['employee', 'semi_admin']);
        }

        return false;
    }

    public function create(User $user): bool
    {
        return $user->hasPermission('tasks.create');
    }

    public function update(User $user, Task $task): bool
    {
        if ($user->id === $task->user_id || $user->id === $task->assignee_id) {
            return true;
        }

        $isEditor = $task->collaborators()
            ->where('users.id', $user->id)
            ->wherePivot('permission', 'edit')
            ->exists();

        if ($isEditor) {
            return true;
        }

        if ($this->isProjectMember($user, $task, ['owner', 'admin', 'member'])) {
            return true;
        }

        if (($user->hasPermission('tasks.edit_all') || $user->role === 'semi_admin') && $task->user?->role !== 'admin') {
            return true;
        }

        return false;
    }

    /**
     * Hanya Admin, Pembuat Tugas, Project Owner/Admin, atau pengguna dengan izin edit_all (untuk tugas non-admin)
     * yang boleh mengubah Tenggat (due_date), Tanggal Mulai (start_date), Bobot Tugas (story_points),
     * dan pengaturan wajib approval — mencegah manipulasi KPI oleh PIC.
     */
    public function manageSchedule(User $user, Task $task): bool
    {
        if ($user->id === $task->user_id) {
            return true;
        }

        if ($this->isProjectMember($user, $task, ['owner', 'admin'])) {
            return true;
        }

        if (($user->hasPermission('tasks.edit_all') || $user->role === 'semi_admin') && $task->user?->role !== 'admin') {
            return true;
        }

        return false;
    }

    /**
     * Hak untuk menyetujui atau meminta revisi hasil kerja (Approval).
     * Anti Self-Approval: PIC (non-Admin) tidak boleh menyetujui tugas yang dikerjakannya sendiri.
     */
    public function approve(User $user, Task $task): bool
    {
        if ($task->assignee_id && (int) $user->id === (int) $task->assignee_id) {
            return false;
        }

        if ($this->manageSchedule($user, $task)) {
            return true;
        }

        return $user->hasPermission('tasks.approve_review') && $task->user?->role !== 'admin';
    }

    public function comment(User $user, Task $task): bool
    {
        if ($user->id === $task->user_id || $user->id === $task->assignee_id) {
            return true;
        }

        $isAllowedCollaborator = $task->collaborators()
            ->where('users.id', $user->id)
            ->whereIn('task_user.permission', ['edit', 'comment'])
            ->exists();

        if ($isAllowedCollaborator) {
            return true;
        }

        if ($this->isProjectMember($user, $task, ['owner', 'admin', 'member'])) {
            return true;
        }

        if ($user->role === 'semi_admin' && in_array($task->user?->role, ['employee', 'semi_admin'])) {
            return true;
        }

        return false;
    }

    public function delete(User $user, Task $task): bool
    {
        if ($user->id === $task->user_id) {
            return true;
        }

        if ($this->isProjectMember($user, $task, ['owner', 'admin'])) {
            return true;
        }

        if (($user->hasPermission('tasks.delete') || $user->role === 'semi_admin') && $task->user?->role !== 'admin') {
            return true;
        }

        return false;
    }
}
