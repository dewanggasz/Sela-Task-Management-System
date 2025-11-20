<?php

namespace App\Services;

use App\Models\Task;
use Illuminate\Support\Collection;

class TaskProgressService
{
    /**
     * Update progress percentage and potentially status of a parent task based on its children.
     *
     * @param Task $parentTask The parent task model instance.
     * @return void
     */
    public function updateParentProgressAndStatus(Task $parentTask): void
    {
        // Pastikan ini adalah parent task (meskipun tidak wajib, bisa jadi pengaman)
        // if ($parentTask->isSubtask()) {
        //     return;
        // }

        // Eager load children dengan kolom yang relevan saja untuk performa
        $children = $parentTask->children()->select(['id', 'status', 'story_points'])->get();

        if ($children->isEmpty()) {
            // Jika tidak punya anak, progress 0%, status tidak diubah otomatis
            // Kecuali jika statusnya completed, biarkan completed.
            $parentTask->progress_percent = ($parentTask->status === 'completed') ? 100 : 0;
            $parentTask->saveQuietly(); // Simpan tanpa memicu event observer lagi
            return;
        }

        // --- Hitung Progress Berdasarkan Story Points ---
        $totalPoints = $children->sum('story_points');
        $completedPoints = $children->where('status', 'completed')->sum('story_points');

        // Hindari pembagian dengan nol
        $progressPercent = ($totalPoints > 0) ? ($completedPoints / $totalPoints) * 100 : 0;

            // Jika tidak ada story points sama sekali pada children, hitung berdasarkan jumlah
            if ($totalPoints == 0) {
                $totalChildren = $children->count();
                $completedChildren = $children->where('status', 'completed')->count();
                $progressPercent = ($totalChildren > 0) ? ($completedChildren / $totalChildren) * 100 : 0; // Atau 100? Tentukan. Default: 0
            }


        // --- Tentukan Status Parent Berdasarkan Children ---
        $allCompleted = $children->every(fn($child) => $child->status === 'completed');
        $anyInProgress = $children->some(fn($child) => $child->status === 'in_progress');
        // $allCancelled = $children->every(fn($child) => $child->status === 'cancelled'); // Opsional

        $newStatus = $parentTask->status; // Defaultnya, jangan ubah status parent

        if ($allCompleted) {
            $newStatus = 'completed';
            $progressPercent = 100; // Pastikan 100% jika semua selesai
        } elseif ($anyInProgress) {
            $newStatus = 'in_progress';
        }
        // Tambahkan logika lain jika perlu (misal: jika semua dibatalkan?)
        // Jika tidak ada yg in progress dan tidak semua completed -> mungkin kembali ke not_started? (Hati-hati, bisa menimpa status manual)
        // Untuk amannya, kita hanya otomatisasi ke 'in_progress' dan 'completed'


        // --- Simpan Perubahan ke Parent Task ---
        $parentTask->progress_percent = round($progressPercent);
        // Hanya update status jika status baru berbeda dan bukan manual update ke completed/cancelled (opsional)
        if ($parentTask->status !== $newStatus) {
                // Mungkin tambahkan kondisi: jangan timpa jika status parent 'cancelled'?
            // if ($parentTask->status !== 'cancelled') {
                $parentTask->status = $newStatus;
            // }
        }

        // Simpan perubahan tanpa memicu observer lagi untuk mencegah loop tak terbatas
        $parentTask->saveQuietly();
    }

        /**
         * Calculate progress for a task without children (leaf task).
        * Progress is 0% unless completed (100%).
        *
        * @param Task $task
        * @return int
        */
        public function calculateLeafTaskProgress(Task $task): int
        {
            return ($task->status === 'completed') ? 100 : 0;
        }
}

