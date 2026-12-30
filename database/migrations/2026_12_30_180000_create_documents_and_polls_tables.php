<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // =========================================================
        // 1. ARSIP & MODUL DOKUMEN (FOLDER BERTINGKAT + PERMISSION)
        // =========================================================
        if (!Schema::hasTable('document_folders')) {
            Schema::create('document_folders', function (Blueprint $table) {
                $table->id();
                $table->foreignId('parent_id')->nullable()->constrained('document_folders')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->string('name', 140);
                $table->text('description')->nullable();
                $table->string('color', 20)->default('#1F4D3A');
                $table->string('visibility_type', 20)->default('all'); // all | selected
                $table->timestamps();

                $table->index(['parent_id', 'visibility_type'], 'doc_folders_parent_vis_idx');
            });
        }

        if (!Schema::hasTable('document_folder_user')) {
            Schema::create('document_folder_user', function (Blueprint $table) {
                $table->id();
                $table->foreignId('folder_id')->constrained('document_folders')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->string('permission', 20)->default('view'); // view | edit
                $table->timestamps();

                $table->unique(['folder_id', 'user_id'], 'doc_folder_user_unique');
            });
        }

        if (!Schema::hasTable('documents')) {
            Schema::create('documents', function (Blueprint $table) {
                $table->id();
                $table->foreignId('folder_id')->nullable()->constrained('document_folders')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->string('title', 180);
                $table->text('description')->nullable();
                $table->string('file_path', 255);
                $table->string('original_name', 255);
                $table->string('file_type', 20)->default('file'); // image | pdf | document | spreadsheet | archive | file
                $table->string('mime_type', 120)->nullable();
                $table->unsignedBigInteger('file_size')->default(0);
                $table->string('visibility_type', 20)->default('all'); // all | selected
                $table->unsignedInteger('download_count')->default(0);
                $table->timestamps();

                $table->index(['folder_id', 'created_at'], 'documents_folder_created_idx');
                $table->index(['visibility_type', 'created_at'], 'documents_vis_created_idx');
            });
        }

        if (!Schema::hasTable('document_user')) {
            Schema::create('document_user', function (Blueprint $table) {
                $table->id();
                $table->foreignId('document_id')->constrained('documents')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->string('permission', 20)->default('view'); // view | edit
                $table->timestamps();

                $table->unique(['document_id', 'user_id'], 'doc_user_unique');
            });
        }

        // =========================================================
        // 2. POLLING TIM & POLLING MEDIA (GAMBAR / DOKUMEN)
        // =========================================================
        if (!Schema::hasTable('polls')) {
            Schema::create('polls', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->string('title', 200);
                $table->text('description')->nullable();
                $table->boolean('allow_multiple')->default(false);
                $table->boolean('is_anonymous')->default(false);
                $table->string('audience_type', 20)->default('all'); // all | selected
                $table->string('status', 20)->default('open'); // open | closed
                $table->dateTime('closes_at')->nullable();
                $table->dateTime('closed_at')->nullable();
                $table->timestamps();

                $table->index(['status', 'created_at'], 'polls_status_created_idx');
                $table->index(['audience_type', 'status'], 'polls_audience_status_idx');
            });
        }

        if (!Schema::hasTable('poll_options')) {
            Schema::create('poll_options', function (Blueprint $table) {
                $table->id();
                $table->foreignId('poll_id')->constrained('polls')->cascadeOnDelete();
                $table->string('label', 200);
                $table->text('description')->nullable();
                $table->string('media_path', 255)->nullable();
                $table->string('media_original_name', 255)->nullable();
                $table->string('media_type', 20)->nullable(); // image | pdf | file
                $table->unsignedSmallInteger('position')->default(0);
                $table->timestamps();

                $table->index(['poll_id', 'position'], 'poll_options_poll_pos_idx');
            });
        }

        if (!Schema::hasTable('poll_participants')) {
            Schema::create('poll_participants', function (Blueprint $table) {
                $table->id();
                $table->foreignId('poll_id')->constrained('polls')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->timestamps();

                $table->unique(['poll_id', 'user_id'], 'poll_participants_unique');
            });
        }

        if (!Schema::hasTable('poll_votes')) {
            Schema::create('poll_votes', function (Blueprint $table) {
                $table->id();
                $table->foreignId('poll_id')->constrained('polls')->cascadeOnDelete();
                $table->foreignId('poll_option_id')->constrained('poll_options')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->timestamps();

                $table->unique(['poll_option_id', 'user_id'], 'poll_votes_option_user_unique');
                $table->index(['poll_id', 'user_id'], 'poll_votes_poll_user_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('poll_votes');
        Schema::dropIfExists('poll_participants');
        Schema::dropIfExists('poll_options');
        Schema::dropIfExists('polls');
        Schema::dropIfExists('document_user');
        Schema::dropIfExists('documents');
        Schema::dropIfExists('document_folder_user');
        Schema::dropIfExists('document_folders');
    }
};
