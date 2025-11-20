<?php

namespace App\Observers;

use App\Models\Task;
use App\Models\User;
use App\Models\TaskActivity;
use App\Models\TaskComment;
use App\Mail\TaskCompletedNotification;
use App\Services\TaskProgressService;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Carbon;

class TaskObserver
{
    /**
     * Helper function untuk mencatat aktivitas.
     */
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

    /**
     * Helper function untuk mencatat aktivitas di parent task.
     */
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


    /**
     * Helper function baru untuk mengirim notifikasi penyelesaian tugas.
     */
    protected function sendCompletionNotification(Task $task): void
    {
        $completer = Auth::user();
        if (!$completer) return;

        $task->loadMissing('user', 'collaborators');
        $teamMembers = $task->collaborators->push($task->user);
        $admins = User::where('role', 'admin')->get();
        $recipients = $teamMembers->merge($admins)->unique('id');

        foreach ($recipients as $recipient) {
            if ($recipient->id === $completer->id) continue;
            Mail::to($recipient->email)->queue(new TaskCompletedNotification($task, $completer, $recipient));
        }
    }

    /**
     * Helper untuk memanggil service update parent.
     */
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

    /**
     * Helper untuk kalkulasi progress task mandiri (leaf task).
     *
     * --- PERBAIKAN BAGIAN 1 ---
     * Fungsi ini HARUS diisi agar bisa MENYIMPAN progress 0% atau 100%.
     */
    protected function calculateLeafTaskProgress(Task $task): void
    {
         // Hanya jalankan jika task ini BUKAN parent
         if (!$task->hasSubtasks()) { 
            try {
                $service = new TaskProgressService();
                
                // 1. Ambil nilai kalkulasi dari service (0 atau 100)
                $progress = $service->calculateLeafTaskProgress($task);

                // 2. Hanya simpan jika nilainya berbeda
                if ($task->progress_percent !== $progress) {
                    $task->progress_percent = $progress;
                    // 3. Simpan diam-diam (tanpa memicu observer lagi)
                    $task->saveQuietly(); 
                }

            } catch (\Exception $e) {
                Log::error("Gagal kalkulasi progress leaf task ID {$task->id}: " . $e->getMessage());
            }
        }
    }


    // --- EVENTS ---

    /**
     * Handle the Task "created" event.
     */
    public function created(Task $task): void
    {
        $creatorId = Auth::id();
        $this->recordActivity('membuat tugas ini', $task, $creatorId);

        if ($task->parent_task_id) {
            $task->loadMissing('parent');
            if($task->parent) {
                $this->recordActivity("menjadi subtask untuk tugas '{$task->parent->title}'", $task, $creatorId);
                $this->recordActivityInParent("menambahkan subtask '{$task->title}'", $task->parent, $creatorId);
            }
            $this->updateParentTask($task->parent_task_id);
        } 
        
        // Panggil juga saat membuat task baru
        // (Ini akan mengecek $task->status, jika 'completed' langsung 100%)
         if (!$task->hasSubtasks()) {
             $this->calculateLeafTaskProgress($task);
         }
    }

    /**
     * Handle the Task "updating" event.
     */
    public function updating(Task $task): void
    {
        if (!Auth::check()) return;
        $userId = Auth::id();
        $original = $task->getOriginal();

        // Catat perubahan Status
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

        // ... (kode updating lainnya tetap sama) ...
        if ($task->isDirty('title')) { $this->recordActivity("memperbarui judul menjadi '{$task->title}'", $task, $userId); }
        if ($task->isDirty('description')) { $this->recordActivity("memperbarui deskripsi", $task, $userId); }
        if ($task->isDirty('priority')) { $originalPriority = $original['priority'] ?? 'N/A'; $this->recordActivity("mengubah prioritas dari '{$originalPriority}' menjadi '{$task->priority}'", $task, $userId); }
        if ($task->isDirty('story_points')) { $originalPoints = $original['story_points'] ?? '0'; $this->recordActivity("mengubah estimasi story points dari '{$originalPoints}' menjadi '{$task->story_points}'", $task, $userId); }
        if ($task->isDirty('due_date')) { $originalDate = !empty($original['due_date']) ? Carbon::parse($original['due_date'])->format('Y-m-d H:i') : 'N/A'; $newDate = $task->due_date ? Carbon::parse($task->due_date)->format('Y-m-d H:i') : 'N/A'; $this->recordActivity("mengubah jatuh tempo dari '{$originalDate}' menjadi '{$newDate}'", $task, $userId); }
        if ($task->isDirty('parent_task_id')) { $originalParentId = $original['parent_task_id'] ?? null; $newParentId = $task->parent_task_id; $task->loadMissing('parent'); $originalParent = $originalParentId ? Task::find($originalParentId) : null; $newParentTitle = $task->parent ? "'{$task->parent->title}'" : "tugas mandiri"; $originalParentTitle = $originalParent ? "'{$originalParent->title}'" : "tugas mandiri"; if ($newParentId && !$originalParentId) { $this->recordActivity("menjadi subtask untuk {$newParentTitle}", $task, $userId); if ($task->parent) $this->recordActivityInParent("menambahkan subtask '{$task->title}'", $task->parent, $userId); } elseif (!$newParentId && $originalParentId) { $this->recordActivity("menjadi {$newParentTitle}", $task, $userId); if ($originalParent) $this->recordActivityInParent("subtask '{$task->title}' dilepas", $originalParent, $userId); } elseif ($newParentId && $originalParentId && $newParentId !== $originalParentId) { $this->recordActivity("dipindahkan dari {$originalParentTitle} ke {$newParentTitle}", $task, $userId); if ($originalParent) $this->recordActivityInParent("subtask '{$task->title}' dipindahkan", $originalParent, $userId); if ($task->parent) $this->recordActivityInParent("menambahkan subtask '{$task->title}'", $task->parent, $userId); } }
    }

     /**
     * Handle the Task "updated" event.
     */
    public function updated(Task $task): void
    {
        // Cek jika ada perubahan yang memengaruhi progress
        if ($task->wasChanged('status') || $task->wasChanged('story_points') || $task->wasChanged('parent_task_id')) {

            $originalParentId = $task->getOriginal('parent_task_id');
            $newParentId = $task->parent_task_id;

            // Update parent BARU (jika ada)
            if ($newParentId) {
                $this->updateParentTask($newParentId);
            }

            // Update parent LAMA (jika berubah/dihapus)
            if ($originalParentId && $originalParentId !== $newParentId) {
                $this->updateParentTask($originalParentId);
            }

            // --- PERBAIKAN BAGIAN 2 ---
            // Bug Anda ada di sini. Kode sebelumnya adalah:
            // if (!$newParentId && !$task->hasSubtasks())
            // Ini salah karena subtask ("resdf") MEMILIKI $newParentId,
            // sehingga kondisinya gagal dan progress-nya tidak dihitung.
            
            // Perbaikan: Hitung progress untuk APAPUN yang tidak punya anak.
            if (!$task->hasSubtasks()) {
                 $this->calculateLeafTaskProgress($task);
            }
        }
    }

    /**
     * Handle the Task "deleting" event.
     */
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

     /**
     * Handle the Task "deleted" event.
     */
    public function deleted(Task $task): void
    {
        $parentId = $task->parent_task_id;
        if ($parentId) {
            $this->updateParentTask($parentId);
        }
    }
}
