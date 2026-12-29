<?php

namespace App\Observers;

use App\Models\AppNotification;
use App\Models\Task;
use App\Models\User;
use App\Models\TaskActivity;
use App\Mail\TaskCompletedNotification;
use App\Services\TaskProgressService;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Carbon;

class TaskObserver
{
    protected function recordActivity(string $description, Task $task, ?int $userId): void
    {
        if (!$userId) {
            $userId = Auth::id();
            if (!$userId) return;
        }

        TaskActivity::create([
            'task_id' => $task->id,
            'user_id' => $userId,
            'description' => $description,
        ]);
    }

    protected function recordActivityInParent(string $description, Task $parentTask, ?int $userId): void
    {
        if (!$userId) {
            $userId = Auth::id();
            if (!$userId) return;
        }

        TaskActivity::create([
            'task_id' => $parentTask->id,
            'user_id' => $userId,
            'description' => $description,
        ]);
    }

    protected function sendCompletionNotification(Task $task): void
    {
        $completer = Auth::user();
        if (!$completer) return;

        $task->loadMissing('user', 'assignee', 'collaborators');
        $teamMembers = collect($task->collaborators);
        if ($task->user) $teamMembers->push($task->user);
        if ($task->assignee) $teamMembers->push($task->assignee);
        $admins = User::where('role', 'admin')->get();
        $recipients = $teamMembers->merge($admins)->unique('id');

        foreach ($recipients as $recipient) {
            if ($recipient->id === $completer->id) continue;

            AppNotification::create([
                'user_id' => $recipient->id,
                'actor_id' => $completer->id,
                'type' => 'task_completed',
                'title' => 'Tugas Selesai',
                'message' => "{$completer->name} menandai tugas \"{$task->title}\" selesai.",
                'task_id' => $task->id,
                'project_id' => $task->project_id,
            ]);

            try {
                Mail::to($recipient->email)->queue(new TaskCompletedNotification($task, $completer, $recipient));
            } catch (\Throwable $e) {
                Log::warning("Gagal queue email selesai tugas: " . $e->getMessage());
            }
        }
    }

    protected function updateParentTask(?int $parentId): void
    {
        if (!$parentId) return;

        try {
            $parentTask = Task::find($parentId);
            if ($parentTask) {
                $service = new TaskProgressService();
                $service->updateParentProgressAndStatus($parentTask);
            }
        } catch (\Exception $e) {
            Log::error("Gagal update progress parent task ID {$parentId}: " . $e->getMessage());
        }
    }

    protected function calculateLeafTaskProgress(Task $task): void
    {
        if (!$task->hasSubtasks()) {
            try {
                $service = new TaskProgressService();
                $progress = $service->calculateLeafTaskProgress($task);

                if ($task->progress_percent !== $progress) {
                    $task->progress_percent = $progress;
                    $task->saveQuietly();
                }
            } catch (\Exception $e) {
                Log::error("Gagal kalkulasi progress leaf task ID {$task->id}: " . $e->getMessage());
            }
        }
    }

    public function creating(Task $task): void
    {
        if ($task->status === 'completed' && is_null($task->completed_at)) {
            $task->completed_at = now();
        }
    }

    public function created(Task $task): void
    {
        $creatorId = Auth::id();
        $this->recordActivity('membuat tugas ini', $task, $creatorId);

        if ($task->parent_task_id) {
            $task->loadMissing('parent');
            if ($task->parent) {
                $this->recordActivity("menjadi subtask untuk tugas '{$task->parent->title}'", $task, $creatorId);
                $this->recordActivityInParent("menambahkan subtask '{$task->title}'", $task->parent, $creatorId);
            }
            $this->updateParentTask($task->parent_task_id);
        }

        if (!$task->hasSubtasks()) {
            $this->calculateLeafTaskProgress($task);
        }
    }

    public function updating(Task $task): void
    {
        $original = $task->getOriginal();

        // Selalu jaga konsistensi completed_at untuk KPI & Velocity yang akurat
        if ($task->isDirty('status')) {
            if ($task->status === 'completed' && ($original['status'] ?? '') !== 'completed') {
                $task->completed_at = now();
            } elseif ($task->status !== 'completed' && ($original['status'] ?? '') === 'completed') {
                $task->completed_at = null;
            }
        }

        if (!Auth::check()) return;
        $userId = Auth::id();

        if ($task->isDirty('status')) {
            $originalStatus = $original['status'] ?? 'N/A';
            $this->recordActivity(
                "mengubah status dari '{$originalStatus}' menjadi '{$task->status}'",
                $task,
                $userId
            );

            if ($task->isSubtask()) {
                $task->loadMissing('parent');
                if ($task->parent) {
                    $this->recordActivityInParent(
                        "subtask '{$task->title}' statusnya menjadi '{$task->status}'",
                        $task->parent,
                        $userId
                    );
                }
            }

            if ($task->status === 'completed' && ($original['status'] ?? '') !== 'completed') {
                $this->sendCompletionNotification($task);
            }
        }

        if ($task->isDirty('assignee_id')) {
            $newAssignee = $task->assignee_id ? User::find($task->assignee_id)?->name : 'Belum ditugaskan';
            $this->recordActivity("menetapkan PIC menjadi '{$newAssignee}'", $task, $userId);
        }

        if ($task->isDirty('title')) {
            $this->recordActivity("memperbarui judul menjadi '{$task->title}'", $task, $userId);
        }
        if ($task->isDirty('description')) {
            $this->recordActivity("memperbarui deskripsi", $task, $userId);
        }
        if ($task->isDirty('priority')) {
            $originalPriority = $original['priority'] ?? 'N/A';
            $this->recordActivity("mengubah prioritas dari '{$originalPriority}' menjadi '{$task->priority}'", $task, $userId);
        }
        if ($task->isDirty('story_points')) {
            $originalPoints = $original['story_points'] ?? '0';
            $this->recordActivity("mengubah bobot tugas dari '{$originalPoints}' menjadi '{$task->story_points}' poin", $task, $userId);
        }
        if ($task->isDirty('due_date')) {
            $originalDate = !empty($original['due_date']) ? Carbon::parse($original['due_date'])->format('Y-m-d H:i') : 'N/A';
            $newDate = $task->due_date ? Carbon::parse($task->due_date)->format('Y-m-d H:i') : 'N/A';
            $this->recordActivity("mengubah jatuh tempo dari '{$originalDate}' menjadi '{$newDate}'", $task, $userId);
        }
        if ($task->isDirty('parent_task_id')) {
            $originalParentId = $original['parent_task_id'] ?? null;
            $newParentId = $task->parent_task_id;
            $task->loadMissing('parent');
            $originalParent = $originalParentId ? Task::find($originalParentId) : null;
            $newParentTitle = $task->parent ? "'{$task->parent->title}'" : "tugas mandiri";
            $originalParentTitle = $originalParent ? "'{$originalParent->title}'" : "tugas mandiri";

            if ($newParentId && !$originalParentId) {
                $this->recordActivity("menjadi subtask untuk {$newParentTitle}", $task, $userId);
                if ($task->parent) $this->recordActivityInParent("menambahkan subtask '{$task->title}'", $task->parent, $userId);
            } elseif (!$newParentId && $originalParentId) {
                $this->recordActivity("menjadi {$newParentTitle}", $task, $userId);
                if ($originalParent) $this->recordActivityInParent("subtask '{$task->title}' dilepas", $originalParent, $userId);
            } elseif ($newParentId && $originalParentId && $newParentId !== $originalParentId) {
                $this->recordActivity("dipindahkan dari {$originalParentTitle} ke {$newParentTitle}", $task, $userId);
                if ($originalParent) $this->recordActivityInParent("subtask '{$task->title}' dipindahkan", $originalParent, $userId);
                if ($task->parent) $this->recordActivityInParent("menambahkan subtask '{$task->title}'", $task->parent, $userId);
            }
        }
    }

    public function updated(Task $task): void
    {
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
                $this->calculateLeafTaskProgress($task);
            }
        }
    }

    public function deleting(Task $task): void
    {
        if (Auth::check()) {
            $userId = Auth::id();
            if ($task->isSubtask()) {
                $task->loadMissing('parent');
                if ($task->parent) {
                    $this->recordActivityInParent("subtask '{$task->title}' dihapus", $task->parent, $userId);
                }
            }
        }
    }

    public function deleted(Task $task): void
    {
        $parentId = $task->parent_task_id;
        if ($parentId) {
            $this->updateParentTask($parentId);
        }
    }
}
