<?php

namespace App\Services;

use App\Models\Task;

class TaskProgressService
{
    public function updateParentProgressAndStatus(Task $parentTask): void
    {
        $children = $parentTask->children()->select(['id', 'status', 'story_points'])->get();

        if ($children->isEmpty()) {
            $parentTask->progress_percent = ($parentTask->status === 'completed') ? 100 : 0;
            $parentTask->saveQuietly();
            return;
        }

        // Hitung progress dari subtask yang tidak dibatalkan (jika semua cancelled, gunakan semua)
        $activeChildren = $children->where('status', '!=', 'cancelled');
        $effectiveChildren = $activeChildren->isNotEmpty() ? $activeChildren : $children;

        $totalPoints = $effectiveChildren->sum('story_points');
        $completedPoints = $effectiveChildren->where('status', 'completed')->sum('story_points');

        if ($totalPoints > 0) {
            $progressPercent = ($completedPoints / $totalPoints) * 100;
        } else {
            $totalChildren = $effectiveChildren->count();
            $completedChildren = $effectiveChildren->where('status', 'completed')->count();
            $progressPercent = ($totalChildren > 0) ? ($completedChildren / $totalChildren) * 100 : 0;
        }

        $allCompleted = $effectiveChildren->every(fn($child) => $child->status === 'completed');
        $allCancelled = $children->every(fn($child) => $child->status === 'cancelled');
        $anyInProgress = $effectiveChildren->some(fn($child) => $child->status === 'in_progress');
        $anyCompleted = $effectiveChildren->some(fn($child) => $child->status === 'completed');

        $newStatus = $parentTask->status;

        if ($allCancelled) {
            $newStatus = 'cancelled';
            $progressPercent = 0;
        } elseif ($allCompleted) {
            $progressPercent = 100;
            // Jika tugas induk wajib review & belum disetujui, tahan di in_progress (100%) agar PIC/Lead mengajukan review dulu
            if ($parentTask->requires_approval && $parentTask->review_status !== 'approved') {
                $newStatus = 'in_progress';
            } else {
                $newStatus = 'completed';
            }
        } elseif ($anyInProgress || $anyCompleted) {
            $newStatus = 'in_progress';
        } elseif ($parentTask->status === 'completed') {
            // Perbaikan bug: jika semua subtask dibuka kembali ke not_started, kembalikan status parent dari completed
            $newStatus = 'not_started';
        }

        $parentTask->progress_percent = (int) round($progressPercent);

        if ($parentTask->status !== $newStatus) {
            $parentTask->status = $newStatus;
            $parentTask->completed_at = ($newStatus === 'completed')
                ? ($parentTask->completed_at ?? now())
                : null;

            // Sinkronkan kolom project jika task berada di sebuah project
            if ($parentTask->project_id) {
                $matchingColumn = $parentTask->project?->columns()
                    ->where('status_mapping', $newStatus)
                    ->orderBy('position')
                    ->first();
                if ($matchingColumn) {
                    $parentTask->column_id = $matchingColumn->id;
                }
            }
        }

        $parentTask->saveQuietly();
    }

    public function calculateLeafTaskProgress(Task $task): int
    {
        return ($task->status === 'completed') ? 100 : 0;
    }
}
