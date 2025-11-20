<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB; // Impor DB facade

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Gunakan DB::statement untuk mengubah tipe kolom karena change()
        // mungkin tidak didukung untuk semua perubahan tipe di semua database
        // dan doctrine/dbal tidak terinstall by default.
        // Sesuaikan sintaks SQL jika Anda menggunakan database selain MySQL/MariaDB.
        DB::statement('ALTER TABLE tasks MODIFY due_date DATETIME NULL');

        // Alternatif jika menggunakan change() dan doctrine/dbal terinstall:
        // Schema::table('tasks', function (Blueprint $table) {
        //     $table->dateTime('due_date')->nullable()->change();
        // });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Mengembalikan ke tipe DATE jika rollback
        DB::statement('ALTER TABLE tasks MODIFY due_date DATE NULL');

        // Alternatif jika menggunakan change():
        // Schema::table('tasks', function (Blueprint $table) {
        //     $table->date('due_date')->nullable()->change();
        // });
    }
};
