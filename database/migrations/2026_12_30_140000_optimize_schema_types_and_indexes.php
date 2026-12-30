<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private function indexExists(string $table, string $indexName): bool
    {
        $rows = DB::select('SHOW INDEX FROM `' . $table . '` WHERE Key_name = ?', [$indexName]);
        return !empty($rows);
    }

    public function up(): void
    {
        // 1. task_activities: ubah description ke TEXT (cegah crash > 255 karakter) + composite index timeline
        Schema::table('task_activities', function (Blueprint $table) {
            $table->text('description')->change();
        });
        if (!$this->indexExists('task_activities', 'task_activities_task_created_idx')) {
            Schema::table('task_activities', function (Blueprint $table) {
                $table->index(['task_id', 'created_at'], 'task_activities_task_created_idx');
            });
        }

        // 2. tasks: seragamkan kolom waktu KPI ke DATETIME (konsisten dengan start_date/due_date) + composite indexes
        Schema::table('tasks', function (Blueprint $table) {
            if (Schema::hasColumn('tasks', 'submitted_at')) {
                $table->dateTime('submitted_at')->nullable()->change();
            }
            if (Schema::hasColumn('tasks', 'reviewed_at')) {
                $table->dateTime('reviewed_at')->nullable()->change();
            }
            if (Schema::hasColumn('tasks', 'completed_at')) {
                $table->dateTime('completed_at')->nullable()->change();
            }
            if (Schema::hasColumn('tasks', 'archived_at')) {
                $table->dateTime('archived_at')->nullable()->change();
            }
            if (Schema::hasColumn('tasks', 'recurrence_spawned_at')) {
                $table->dateTime('recurrence_spawned_at')->nullable()->change();
            }
        });
        if (!$this->indexExists('tasks', 'tasks_parent_deleted_idx')) {
            Schema::table('tasks', function (Blueprint $table) {
                $table->index(['parent_task_id', 'deleted_at'], 'tasks_parent_deleted_idx');
            });
        }
        if (!$this->indexExists('tasks', 'tasks_deleted_archived_idx')) {
            Schema::table('tasks', function (Blueprint $table) {
                $table->index(['deleted_at', 'archived_at'], 'tasks_deleted_archived_idx');
            });
        }

        // 3. announcements: rampingkan kolom color + index rentang tanggal kalender
        Schema::table('announcements', function (Blueprint $table) {
            $table->string('color', 20)->default('#1F4D3A')->change();
        });
        if (!$this->indexExists('announcements', 'announcements_date_range_idx')) {
            Schema::table('announcements', function (Blueprint $table) {
                $table->index(['start_date', 'end_date'], 'announcements_date_range_idx');
            });
        }

        // 4. task_comments: composite index untuk thread komentar
        if (!$this->indexExists('task_comments', 'task_comments_thread_idx')) {
            Schema::table('task_comments', function (Blueprint $table) {
                $table->index(['task_id', 'parent_id', 'created_at'], 'task_comments_thread_idx');
            });
        }

        // 5. journal_notes & journals: rampingkan kolom enum/warna
        if (Schema::hasTable('journal_notes') && Schema::hasColumn('journal_notes', 'color')) {
            Schema::table('journal_notes', function (Blueprint $table) {
                $table->string('color', 20)->default('yellow')->change();
            });
        }
        if (Schema::hasTable('journals') && Schema::hasColumn('journals', 'mood')) {
            Schema::table('journals', function (Blueprint $table) {
                $table->string('mood', 20)->nullable()->change();
            });
        }

        // 6. users: rampingkan profile_photo_path dari 2048 -> 255
        if (Schema::hasColumn('users', 'profile_photo_path')) {
            Schema::table('users', function (Blueprint $table) {
                $table->string('profile_photo_path', 255)->nullable()->change();
            });
        }
    }

    public function down(): void
    {
        if ($this->indexExists('task_activities', 'task_activities_task_created_idx')) {
            Schema::table('task_activities', fn(Blueprint $t) => $t->dropIndex('task_activities_task_created_idx'));
        }
        if ($this->indexExists('tasks', 'tasks_parent_deleted_idx')) {
            Schema::table('tasks', fn(Blueprint $t) => $t->dropIndex('tasks_parent_deleted_idx'));
        }
        if ($this->indexExists('tasks', 'tasks_deleted_archived_idx')) {
            Schema::table('tasks', fn(Blueprint $t) => $t->dropIndex('tasks_deleted_archived_idx'));
        }
        if ($this->indexExists('announcements', 'announcements_date_range_idx')) {
            Schema::table('announcements', fn(Blueprint $t) => $t->dropIndex('announcements_date_range_idx'));
        }
        if ($this->indexExists('task_comments', 'task_comments_thread_idx')) {
            Schema::table('task_comments', fn(Blueprint $t) => $t->dropIndex('task_comments_thread_idx'));
        }
    }
};
