<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->index(['project_id', 'archived_at', 'deleted_at', 'status'], 'tasks_board_project_idx');
            $table->index(['assignee_id', 'archived_at', 'status', 'due_date'], 'tasks_assignee_status_due_idx');
            $table->index(['review_status', 'archived_at', 'status'], 'tasks_review_queue_idx');
        });

        Schema::table('app_notifications', function (Blueprint $table) {
            $table->index(['user_id', 'read_at', 'created_at'], 'notif_user_unread_idx');
        });
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropIndex('tasks_board_project_idx');
            $table->dropIndex('tasks_assignee_status_due_idx');
            $table->dropIndex('tasks_review_queue_idx');
        });

        Schema::table('app_notifications', function (Blueprint $table) {
            $table->dropIndex('notif_user_unread_idx');
        });
    }
};
