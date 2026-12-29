<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            if (!Schema::hasColumn('tasks', 'is_milestone')) {
                $table->boolean('is_milestone')->default(false)->after('priority');
            }
            if (!Schema::hasColumn('tasks', 'recurrence_type')) {
                $table->enum('recurrence_type', ['none', 'daily', 'weekly', 'monthly'])->default('none')->after('is_milestone');
            }
            if (!Schema::hasColumn('tasks', 'recurrence_interval')) {
                $table->unsignedSmallInteger('recurrence_interval')->default(1)->after('recurrence_type');
            }
            if (!Schema::hasColumn('tasks', 'recurrence_end_date')) {
                $table->date('recurrence_end_date')->nullable()->after('recurrence_interval');
            }
            if (!Schema::hasColumn('tasks', 'recurrence_parent_id')) {
                $table->foreignId('recurrence_parent_id')->nullable()->after('recurrence_end_date')->constrained('tasks')->nullOnDelete();
            }
            if (!Schema::hasColumn('tasks', 'recurrence_spawned_at')) {
                $table->timestamp('recurrence_spawned_at')->nullable()->after('recurrence_parent_id');
            }
        });

        Schema::table('projects', function (Blueprint $table) {
            if (!Schema::hasColumn('projects', 'is_template')) {
                $table->boolean('is_template')->default(false)->after('is_archived');
            }
        });

        Schema::table('project_user', function (Blueprint $table) {
            if (!Schema::hasColumn('project_user', 'is_favorite')) {
                $table->boolean('is_favorite')->default(false)->after('role');
            }
        });

        if (!Schema::hasTable('project_custom_fields')) {
            Schema::create('project_custom_fields', function (Blueprint $table) {
                $table->id();
                $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
                $table->string('name', 80);
                $table->enum('field_type', ['text', 'number', 'select', 'date'])->default('text');
                $table->json('options')->nullable();
                $table->unsignedInteger('position')->default(0);
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('task_custom_field_values')) {
            Schema::create('task_custom_field_values', function (Blueprint $table) {
                $table->id();
                $table->foreignId('task_id')->constrained('tasks')->cascadeOnDelete();
                $table->foreignId('custom_field_id')->constrained('project_custom_fields')->cascadeOnDelete();
                $table->text('value')->nullable();
                $table->timestamps();
                $table->unique(['task_id', 'custom_field_id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('task_custom_field_values');
        Schema::dropIfExists('project_custom_fields');

        Schema::table('project_user', function (Blueprint $table) {
            if (Schema::hasColumn('project_user', 'is_favorite')) {
                $table->dropColumn('is_favorite');
            }
        });

        Schema::table('projects', function (Blueprint $table) {
            if (Schema::hasColumn('projects', 'is_template')) {
                $table->dropColumn('is_template');
            }
        });

        Schema::table('tasks', function (Blueprint $table) {
            if (Schema::hasColumn('tasks', 'recurrence_parent_id')) {
                $table->dropConstrainedForeignId('recurrence_parent_id');
            }
            foreach (['is_milestone', 'recurrence_type', 'recurrence_interval', 'recurrence_end_date', 'recurrence_spawned_at'] as $col) {
                if (Schema::hasColumn('tasks', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
