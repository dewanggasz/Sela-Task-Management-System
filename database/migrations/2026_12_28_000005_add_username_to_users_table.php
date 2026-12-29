<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('username', 60)->nullable()->unique()->after('name');
        });

        // Backfill username untuk user yang sudah ada di database (aman untuk server existing)
        $users = DB::table('users')->select('id', 'email', 'username')->get();
        foreach ($users as $u) {
            if (!$u->username) {
                $base = Str::slug(Str::before($u->email, '@'), '_');
                $candidate = $base ?: ('user_' . $u->id);
                $suffix = 1;
                while (DB::table('users')->where('username', $candidate)->where('id', '!=', $u->id)->exists()) {
                    $candidate = ($base ?: 'user') . '_' . $suffix++;
                }
                DB::table('users')->where('id', $u->id)->update(['username' => $candidate]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['username']);
            $table->dropColumn('username');
        });
    }
};
