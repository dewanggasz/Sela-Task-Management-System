<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('system_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('user_name', 120)->nullable();
            $table->string('level', 16)->default('info'); // info, warning, error
            $table->string('category', 32)->default('system'); // auth, user, task, project, upload, tools, complaint, backup, error
            $table->string('action', 100);
            $table->text('description');
            $table->string('method', 10)->nullable();
            $table->string('route', 180)->nullable();
            $table->unsignedSmallInteger('status_code')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->json('context')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index('created_at');
            $table->index(['level', 'created_at']);
            $table->index(['category', 'created_at']);
            $table->index(['user_id', 'created_at']);
            $table->index('action');
        });

        Schema::create('complaints', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('ticket_code', 32)->unique();
            $table->string('title', 180);
            $table->string('category', 32)->default('technical'); // technical, account, workflow, suggestion, other
            $table->string('priority', 20)->default('normal'); // low, normal, urgent
            $table->text('description');
            $table->string('attachment_path', 255)->nullable();
            $table->string('status', 24)->default('open'); // open, in_progress, resolved, rejected
            $table->text('admin_response')->nullable();
            $table->foreignId('handled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();

            $table->index(['status', 'created_at']);
            $table->index(['user_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('complaints');
        Schema::dropIfExists('system_logs');
    }
};
