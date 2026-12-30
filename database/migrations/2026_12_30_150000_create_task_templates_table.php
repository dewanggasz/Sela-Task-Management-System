<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('task_templates')) {
            return;
        }

        Schema::create('task_templates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->constrained('projects')->nullOnDelete();
            $table->string('name', 140);
            $table->string('title_template', 255);
            $table->text('description')->nullable();
            $table->string('priority', 20)->default('medium');
            $table->decimal('story_points', 8, 2)->nullable();
            $table->boolean('requires_approval')->default(false);
            $table->boolean('is_milestone')->default(false);
            $table->string('recurrence_type', 20)->default('none');
            $table->json('default_subtasks')->nullable();
            $table->json('default_label_ids')->nullable();
            $table->boolean('is_shared')->default(true);
            $table->timestamps();

            $table->index(['project_id', 'is_shared'], 'task_templates_project_shared_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_templates');
    }
};
