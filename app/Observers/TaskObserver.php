<?php

namespace App\Observers;

use App\Mail\TaskCompletedNotification;
use App\Models\AppNotification;
use App\Models\Task;
use App\Models\TaskActivity;
use App\Models\User;
use App\Services\TaskProgressService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class TaskObserver
{
    /**
     * Buffer status completion agar notifikasi dikirim SETELAH DB commit (di event updated),
     * bukan di updating() sebelum transaksi berhasil disimpan.
     *
     * @var array<int, bool>
     */
    private static array $pendingCompletionNotify = [];

    protected function recordActivity(string $description, Task $task, ?int $userId): void
    {
        $userId = $userId ?: Auth::id();
        if (!$userId) {
            return;
        }

        TaskActivity::create([
            'task_id' => $task->id,
            'user_id' => $userId,
            'description' => $description,
        ]);
    }

    protected function recordActivityInParent(string $description, Task $parentTask, ?int $userId): void
    {
        $userId = $userId ?: Auth::id();
        if (!$userId) {
            return;
        }

        TaskActivity::create([
            'task_id' => $parentTask->id,
            'user_id' => $userId,
            'description' => $description,
        ]);
    }

    /**
     * Kirim notifikasi selesai hanya ke pihak relevan (pembuat, PIC, kolaborator, & owner/admin proyek terkait)
     * agar tidak membanjiri Inbox seluruh admin perusahaan untuk tugas yang tidak terkait.
     */
    protected function sendCompletionNotification(Task $task): void
    {
        $completer = Auth::user();
        if (!$completer) {
            return;
        }

        $task->loadMissing([
            'user',
            'assignee',
            'collaborators',
            'project.owner',
            'project.members' => fn($q) => $q->wherePivotIn('role', ['owner', 'admin']),
        ]);

        $recipients = collect($task->collaborators);
        if ($task->user) {
            $recipients->push($task->user);
        }
        if ($task->assignee) {
            $recipients->push($task->assignee);
        }
        if ($task->project) {
            if ($task->project->owner) {
                $recipients->push($task->project->owner);
            }
            if ($task->project->members) {
                $recipients = $recipients->merge($task->project->members);
            }
        }

        $uniqueRecipients = $recipients
            ->filter(fn($u) => $u && (int) $u->id !== (int) $completer->id)
            ->unique('id')
            ->values();

        if ($uniqueRecipients->isEmpty()) {
            return;
        }

        $now = now();
        // Cegah notifikasi duplikat jika status selesai tersentuh berulang dalam 2 menit
        $recentRecipientIds = AppNotification::where('task_id', $task->id)
            ->where('actor_id', $completer->id)
            ->where('type', 'task_completed')
            ->where('created_at', '>=', $now->copy()->subSeconds(120))
            ->pluck('user_id')
            ->map(fn($id) => (int) $id)
            ->all();

        $filteredRecipients = $uniqueRecipients->reject(
            fn($u) => in_array((int) $u->id, $recentRecipientIds, true)
        )->values();

        if ($filteredRecipients->isEmpty()) {
            return;
        }

        $notificationRows = $filteredRecipients->map(fn($recipient) => [
            'user_id' => $recipient->id,
            'actor_id' => $completer->id,
            'type' => 'task_completed',
            'title' => 'Tugas Selesai',
            'message' => "{$completer->name} menandai tugas \"{$task->title}\" selesai.",
            'task_id' => $task->id,
            'project_id' => $task->project_id,
            'created_at' => $now,
            'updated_at' => $now,
        ])->all();

        AppNotification::insert($notificationRows);

        foreach ($filteredRecipients as $recipient) {
            try {
                Mail::to($recipient->email)->queue(new TaskCompletedNotification($task, $completer, $recipient));
            } catch (\Throwable $e) {
                Log::warning('Gagal queue email selesai tugas: ' . $e->getMessage());
            }
        }
    }

    protected function updateParentTask(?int $parentId): void
    {
        if (!$parentId) {
            return;
        }

        try {
            $parentTask = Task::find($parentId);
            if ($parentTask) {
                (new TaskProgressService())->updateParentProgressAndStatus($parentTask);
            }
        } catch (\Throwable $e) {
            Log::error("Gagal update progress parent task ID {$parentId}: " . $e->getMessage());
        }
    }

    protected function calculateLeafTaskProgress(Task $task, bool $skipSubtaskCheck = false): void
    {
        if (!$skipSubtaskCheck && $task->hasSubtasks()) {
            return;
        }

        try {
            $progress = (new TaskProgressService())->calculateLeafTaskProgress($task);
            if ((int) $task->progress_percent !== $progress) {
                $task->progress_percent = $progress;
                $task->saveQuietly();
            }
        } catch (\Throwable $e) {
            Log::error("Gagal kalkulasi progress leaf task ID {$task->id}: " . $e->getMessage());
        }
    }

    public function creating(Task $task): void
    {
        if ($task->status === 'completed' && is_null($task->completed_at)) {
            $task->completed_at = now();
        }
        // Set progress awal leaf task langsung sebelum INSERT agar tidak perlu 1 query UPDATE tambahan
        $task->progress_percent = ($task->status === 'completed') ? 100 : 0;
    }

    public function created(Task $task): void
    {
        $creatorId = Auth::id();
        $now = now();
        $rows = [];

        if ($creatorId) {
            $rows[] = [
                'task_id' => $task->id,
                'user_id' => $creatorId,
                'description' => 'membuat tugas ini',
                'created_at' => $now,
            ];
        }

        if ($task->parent_task_id) {
            $task->loadMissing('parent');
            if ($creatorId && $task->parent) {
                $rows[] = [
                    'task_id' => $task->id,
                    'user_id' => $creatorId,
                    'description' => "menjadi subtask untuk tugas '{$task->parent->title}'",
                    'created_at' => $now,
                ];
                $rows[] = [
                    'task_id' => $task->parent->id,
                    'user_id' => $creatorId,
                    'description' => "menambahkan subtask '{$task->title}'",
                    'created_at' => $now,
                ];
            }
            if (!empty($rows)) {
                TaskActivity::insert($rows);
            }
            $this->updateParentTask($task->parent_task_id);
            return;
        }

        if (!empty($rows)) {
            TaskActivity::insert($rows);
        }
    }

    public function updating(Task $task): void
    {
        $original = $task->getOriginal();

        // Selalu jaga konsistensi completed_at untuk KPI & Velocity yang akurat
        if ($task->isDirty('status')) {
            if ($task->status === 'completed' && ($original['status'] ?? '') !== 'completed') {
                $task->completed_at = now();
                self::$pendingCompletionNotify[$task->id] = true;
            } elseif ($task->status !== 'completed' && ($original['status'] ?? '') === 'completed') {
                $task->completed_at = null;
            }
        }

        if (!Auth::check()) {
            return;
        }

        $userId = Auth::id();
        $now = now();
        $activityRows = [];

        $pushActivity = function (int $targetTaskId, string $desc) use (&$activityRows, $userId, $now): void {
            $activityRows[] = [
                'task_id' => $targetTaskId,
                'user_id' => $userId,
                'description' => $desc,
                'created_at' => $now,
            ];
        };

        if ($task->isDirty('status')) {
            $originalStatus = $original['status'] ?? 'N/A';
            $pushActivity($task->id, "mengubah status dari '{$originalStatus}' menjadi '{$task->status}'");

            if ($task->isSubtask()) {
                $task->loadMissing('parent');
                if ($task->parent) {
                    $pushActivity($task->parent->id, "subtask '{$task->title}' statusnya menjadi '{$task->status}'");
                }
            }
        }

        if ($task->isDirty('assignee_id')) {
            $newAssignee = $task->assignee_id ? (User::where('id', $task->assignee_id)->value('name') ?? 'Belum ditugaskan') : 'Belum ditugaskan';
            $pushActivity($task->id, "menetapkan PIC menjadi '{$newAssignee}'");
        }

        if ($task->isDirty('title')) {
            $pushActivity($task->id, "memperbarui judul menjadi '{$task->title}'");
        }
        if ($task->isDirty('description')) {
            $pushActivity($task->id, 'memperbarui deskripsi');
        }
        if ($task->isDirty('priority')) {
            $originalPriority = $original['priority'] ?? 'N/A';
            $pushActivity($task->id, "mengubah prioritas dari '{$originalPriority}' menjadi '{$task->priority}'");
        }
        if ($task->isDirty('story_points')) {
            $originalPoints = $original['story_points'] ?? '0';
            $pushActivity($task->id, "mengubah bobot tugas dari '{$originalPoints}' menjadi '{$task->story_points}' poin");
        }
        if ($task->isDirty('due_date')) {
            $originalDate = !empty($original['due_date']) ? Carbon::parse($original['due_date'])->format('Y-m-d H:i') : 'N/A';
            $newDate = $task->due_date ? Carbon::parse($task->due_date)->format('Y-m-d H:i') : 'N/A';
            $pushActivity($task->id, "mengubah jatuh tempo dari '{$originalDate}' menjadi '{$newDate}'");
        }
        if ($task->isDirty('parent_task_id')) {
            $originalParentId = $original['parent_task_id'] ?? null;
            $newParentId = $task->parent_task_id;
            $task->loadMissing('parent');
            $originalParent = $originalParentId ? Task::select(['id', 'title'])->find($originalParentId) : null;
            $newParentTitle = $task->parent ? "'{$task->parent->title}'" : 'tugas mandiri';
            $originalParentTitle = $originalParent ? "'{$originalParent->title}'" : 'tugas mandiri';

            if ($newParentId && !$originalParentId) {
                $pushActivity($task->id, "menjadi subtask untuk {$newParentTitle}");
                if ($task->parent) {
                    $pushActivity($task->parent->id, "menambahkan subtask '{$task->title}'");
                }
            } elseif (!$newParentId && $originalParentId) {
                $pushActivity($task->id, "menjadi {$newParentTitle}");
                if ($originalParent) {
                    $pushActivity($originalParent->id, "subtask '{$task->title}' dilepas");
                }
            } elseif ($newParentId && $originalParentId && $newParentId !== $originalParentId) {
                $pushActivity($task->id, "dipindahkan dari {$originalParentTitle} ke {$newParentTitle}");
                if ($originalParent) {
                    $pushActivity($originalParent->id, "subtask '{$task->title}' dipindahkan");
                }
                if ($task->parent) {
                    $pushActivity($task->parent->id, "menambahkan subtask '{$task->title}'");
                }
            }
        }

        if (!empty($activityRows)) {
            TaskActivity::insert($activityRows);
        }
    }

    public function updated(Task $task): void
    {
        if (!empty(self::$pendingCompletionNotify[$task->id])) {
            unset(self::$pendingCompletionNotify[$task->id]);
            $taskId = $task->id;
            DB::afterCommit(function () use ($taskId) {
                $freshTask = Task::find($taskId);
                if ($freshTask && $freshTask->status === 'completed') {
                    $this->sendCompletionNotification($freshTask);
                }
            });
        }

        if ($task->wasChanged('status') || $task->wasChanged('story_points') || $task->wasChanged('parent_task_id')) {
            $originalParentId = $task->getOriginal('parent_task_id');
            $newParentId = $task->parent_task_id;

            if ($newParentId) {
                $this->updateParentTask($newParentId);
            }

            if ($originalParentId && $originalParentId !== $newParentId) {
                $this->updateParentTask($originalParentId);
            }

            if (!$task->hasSubtasks()) {
                $this->calculateLeafTaskProgress($task, true);
            }
        }
    }

    public function deleting(Task $task): void
    {
        if (Auth::check() && $task->isSubtask()) {
            $task->loadMissing('parent');
            if ($task->parent) {
                $this->recordActivityInParent("subtask '{$task->title}' dihapus", $task->parent, Auth::id());
            }
        }
    }

    public function deleted(Task $task): void
    {
        if ($task->parent_task_id) {
            $this->updateParentTask($task->parent_task_id);
        }
    }
}
