<?php

namespace App\Console\Commands;

use App\Models\AppNotification;
use App\Models\Task;
use Illuminate\Console\Command;

class SendTaskDeadlineReminders extends Command
{
    protected $signature = 'tasks:send-reminders';
    protected $description = 'Kirim notifikasi pengingat otomatis untuk tugas mendekati tenggat (H-1) dan tugas terlambat.';

    public function handle(): int
    {
        $now = now();
        $in24Hours = $now->copy()->addHours(24);
        $sent = 0;

        // 1. Tugas mendekati tenggat dalam 24 jam ke depan
        $dueSoonTasks = Task::with(['assignee:id,preferences', 'user:id,preferences'])
            ->whereNull('archived_at')
            ->whereNotIn('status', ['completed', 'cancelled'])
            ->whereNotNull('due_date')
            ->whereBetween('due_date', [$now, $in24Hours])
            ->get();

        foreach ($dueSoonTasks as $task) {
            $recipient = $task->assignee ?? $task->user;
            if (!$recipient || !($recipient->resolvedPreferences()['due_reminders'] ?? true)) {
                continue;
            }
            $recipientId = $recipient->id;

            $alreadySentToday = AppNotification::where('user_id', $recipientId)
                ->where('task_id', $task->id)
                ->where('type', 'deadline_soon')
                ->where('created_at', '>=', $now->copy()->subHours(20))
                ->exists();

            if (!$alreadySentToday) {
                AppNotification::create([
                    'user_id' => $recipientId,
                    'type' => 'deadline_soon',
                    'title' => 'Tenggat Mendekati (Kurang dari 24 Jam)',
                    'message' => "Tugas \"{$task->title}\" jatuh tempo pada " . $task->due_date->format('d M Y H:i') . '.',
                    'task_id' => $task->id,
                    'project_id' => $task->project_id,
                ]);
                $sent++;
            }
        }

        // 2. Tugas yang sudah melewati tenggat (maksimal 1 pengingat per hari per tugas)
        $overdueTasks = Task::with(['assignee:id,preferences', 'user:id,preferences'])
            ->whereNull('archived_at')
            ->whereNotIn('status', ['completed', 'cancelled'])
            ->whereNotNull('due_date')
            ->where('due_date', '<', $now)
            ->get();

        foreach ($overdueTasks as $task) {
            $recipient = $task->assignee ?? $task->user;
            if (!$recipient || !($recipient->resolvedPreferences()['due_reminders'] ?? true)) {
                continue;
            }
            $recipientId = $recipient->id;

            $alreadySentToday = AppNotification::where('user_id', $recipientId)
                ->where('task_id', $task->id)
                ->where('type', 'task_overdue')
                ->whereDate('created_at', $now->toDateString())
                ->exists();

            if (!$alreadySentToday) {
                AppNotification::create([
                    'user_id' => $recipientId,
                    'type' => 'task_overdue',
                    'title' => 'Tugas Melewati Tenggat',
                    'message' => "Tugas \"{$task->title}\" telah melewati tenggat (" . $task->due_date->format('d M Y H:i') . ").",
                    'task_id' => $task->id,
                    'project_id' => $task->project_id,
                ]);
                $sent++;
            }
        }

        $this->info("Berhasil mengirim {$sent} pengingat tenggat.");
        return self::SUCCESS;
    }
}
