<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->dateTime('start_date')->nullable()->after('priority');
            $table->boolean('requires_approval')->default(false)->after('status');
            $table->enum('review_status', ['none', 'pending_review', 'approved', 'changes_requested'])
                ->default('none')
                ->after('requires_approval')
                ->index();
            $table->timestamp('submitted_at')->nullable()->after('due_date');
            $table->foreignId('submitted_by')->nullable()->after('submitted_at')->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable()->after('submitted_by');
            $table->foreignId('reviewed_by')->nullable()->after('reviewed_at')->constrained('users')->nullOnDelete();
            $table->text('review_note')->nullable()->after('reviewed_by');
            $table->unsignedSmallInteger('revision_count')->default(0)->after('review_note');
        });

        Schema::create('task_dependencies', function (Blueprint $table) {
            $table->id();
            $table->foreignId('task_id')->constrained('tasks')->cascadeOnDelete();
            $table->foreignId('depends_on_task_id')->constrained('tasks')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['task_id', 'depends_on_task_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_dependencies');

        Schema::table('tasks', function (Blueprint $table) {
            $table->dropForeign(['submitted_by']);
            $table->dropForeign(['reviewed_by']);
            $table->dropColumn([
                'start_date',
                'requires_approval',
                'review_status',
                'submitted_at',
                'submitted_by',
                'reviewed_at',
                'reviewed_by',
                'review_note',
                'revision_count',
            ]);
        });
    }
};
