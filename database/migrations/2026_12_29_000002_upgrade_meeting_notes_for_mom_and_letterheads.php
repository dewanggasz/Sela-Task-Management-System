<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('mom_letterheads')) {
            Schema::create('mom_letterheads', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->string('name', 120);
                $table->enum('mode', ['full_page', 'header_footer'])->default('full_page');
                $table->string('full_page_path')->nullable();
                $table->string('header_path')->nullable();
                $table->string('footer_path')->nullable();
                $table->unsignedSmallInteger('margin_top_mm')->default(36);
                $table->unsignedSmallInteger('margin_bottom_mm')->default(28);
                $table->unsignedSmallInteger('margin_x_mm')->default(16);
                $table->boolean('is_default')->default(false);
                $table->timestamps();
            });
        }

        Schema::table('meeting_notes', function (Blueprint $table) {
            if (!Schema::hasColumn('meeting_notes', 'meeting_time')) {
                $table->string('meeting_time', 60)->nullable()->after('meeting_date');
            }
            if (!Schema::hasColumn('meeting_notes', 'location')) {
                $table->string('location', 160)->nullable()->after('meeting_time');
            }
            if (!Schema::hasColumn('meeting_notes', 'info_header_label')) {
                $table->string('info_header_label', 80)->default('Informasi Rapat')->after('location');
            }
            if (!Schema::hasColumn('meeting_notes', 'topics')) {
                $table->json('topics')->nullable()->after('summary');
            }
            if (!Schema::hasColumn('meeting_notes', 'evidence_images')) {
                $table->json('evidence_images')->nullable()->after('action_items');
            }
            if (!Schema::hasColumn('meeting_notes', 'theme')) {
                $table->string('theme', 30)->default('forest')->after('evidence_images');
            }
            if (!Schema::hasColumn('meeting_notes', 'letterhead_id')) {
                $table->foreignId('letterhead_id')->nullable()->after('theme')->constrained('mom_letterheads')->nullOnDelete();
            }
            if (!Schema::hasColumn('meeting_notes', 'show_action_items_in_pdf')) {
                $table->boolean('show_action_items_in_pdf')->default(true)->after('letterhead_id');
            }
        });
    }

    public function down(): void
    {
        Schema::table('meeting_notes', function (Blueprint $table) {
            if (Schema::hasColumn('meeting_notes', 'letterhead_id')) {
                $table->dropConstrainedForeignId('letterhead_id');
            }
            foreach (['meeting_time', 'location', 'info_header_label', 'topics', 'evidence_images', 'theme', 'show_action_items_in_pdf'] as $col) {
                if (Schema::hasColumn('meeting_notes', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::dropIfExists('mom_letterheads');
    }
};
