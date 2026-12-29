<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('whiteboards')) {
            Schema::create('whiteboards', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->foreignId('project_id')->nullable()->constrained('projects')->nullOnDelete();
                $table->string('title', 140);
                $table->longText('canvas_data')->nullable(); // JSON strokes & sticky notes
                $table->boolean('is_shared')->default(true);
                $table->timestamps();
                $table->index(['is_shared', 'updated_at']);
            });
        }

        if (!Schema::hasTable('meeting_notes')) {
            Schema::create('meeting_notes', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->foreignId('project_id')->nullable()->constrained('projects')->nullOnDelete();
                $table->string('title', 160);
                $table->date('meeting_date')->nullable();
                $table->json('attendees')->nullable();
                $table->text('summary')->nullable();
                $table->json('action_items')->nullable(); // [{ id, text, assignee_id, due_date, converted_task_id }]
                $table->boolean('is_shared')->default(true);
                $table->timestamps();
                $table->index(['meeting_date', 'is_shared']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('meeting_notes');
        Schema::dropIfExists('whiteboards');
    }
};
