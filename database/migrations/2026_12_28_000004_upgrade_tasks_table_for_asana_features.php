<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->foreignId('project_id')->nullable()->after('user_id')->constrained('projects')->nullOnDelete();
            $table->foreignId('column_id')->nullable()->after('project_id')->constrained('project_columns')->nullOnDelete();
            $table->foreignId('assignee_id')->nullable()->after('column_id')->constrained('users')->nullOnDelete();
            $table->unsignedInteger('position')->default(0)->after('progress_percent')->index();
            $table->timestamp('completed_at')->nullable()->after('due_date')->index();
            $table->timestamp('archived_at')->nullable()->after('completed_at')->index();
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropSoftDeletes();
            $table->dropForeign(['project_id']);
            $table->dropForeign(['column_id']);
            $table->dropForeign(['assignee_id']);
            $table->dropColumn([
                'project_id',
                'column_id',
                'assignee_id',
                'position',
                'completed_at',
                'archived_at',
            ]);
        });
    }
};
