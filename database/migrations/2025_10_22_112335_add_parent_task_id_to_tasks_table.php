<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->foreignId('parent_task_id')
                    ->nullable() // Subtask bersifat opsional
                    ->constrained('tasks') // Foreign key ke tabel tasks itu sendiri
                    ->onDelete('cascade') // Jika parent dihapus, subtask ikut terhapus
                    ->after('id'); // Posisikan setelah kolom ID (opsional)

            // Tambahkan index untuk performa query relasi
            $table->index('parent_task_id');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            // Hapus index dulu
            $table->dropIndex(['parent_task_id']);
            // Hapus foreign key constraint
            $table->dropForeign(['parent_task_id']);
            // Hapus kolomnya
            $table->dropColumn('parent_task_id');
        });
    }
};

