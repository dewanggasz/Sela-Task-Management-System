<?php

namespace Database\Seeders;

use App\Models\Label;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;

class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        $this->command->info('Membersihkan seluruh data tugas dan mengisi 17 akun tim...');

        Schema::disableForeignKeyConstraints();
        $tablesToClean = [
            'app_notifications',
            'task_comments',
            'task_attachments',
            'task_activities',
            'task_dependencies',
            'task_user',
            'label_task',
            'tasks',
            'project_columns',
            'project_user',
            'projects',
            'labels',
            'announcements',
            'journal_notes',
            'journals',
            'personal_access_tokens',
            'users',
        ];

        foreach ($tablesToClean as $table) {
            if (Schema::hasTable($table)) {
                DB::table($table)->truncate();
            }
        }
        Schema::enableForeignKeyConstraints();

        // 17 Akun Tim
        $members = [
            [
                'name' => 'Rizal Moch Ganjar',
                'username' => 'rizal',
                'email' => 'rizal@natapraja.com',
                'password' => 'rizal@2026',
                'role' => 'admin',
                'jabatan' => 'CEO',
                'division' => 'Executive',
            ],
            [
                'name' => 'Laudi Fajar Prihatmoko',
                'username' => 'laudi',
                'email' => 'laudi@natapraja.com',
                'password' => 'laudi@2026',
                'role' => 'admin',
                'jabatan' => 'Manager',
                'division' => 'Management',
            ],
            [
                'name' => 'Cadipa Sidiq',
                'username' => 'cadipa',
                'email' => 'cadipa@natapraja.com',
                'password' => 'cadipa@2026',
                'role' => 'admin',
                'jabatan' => 'IT',
                'division' => 'IT',
            ],
            [
                'name' => 'Adi Latif Pradana',
                'username' => 'adi',
                'email' => 'adi@natapraja.com',
                'password' => 'adi@2026',
                'role' => 'employee',
                'jabatan' => 'Security',
                'division' => 'Security',
            ],
            [
                'name' => 'Dimas Subakti',
                'username' => 'dimas',
                'email' => 'dimas@natapraja.com',
                'password' => 'dimas@2026',
                'role' => 'employee',
                'jabatan' => 'Security',
                'division' => 'Security',
            ],
            [
                'name' => 'Hanifah Nur Aini',
                'username' => 'hanifah',
                'email' => 'hanifah@natapraja.com',
                'password' => 'hanifah@2026',
                'role' => 'employee',
                'jabatan' => 'Accounting',
                'division' => 'Accounting',
            ],
            [
                'name' => 'Arga Sapto Putra Fani',
                'username' => 'arga',
                'email' => 'arga@natapraja.com',
                'password' => 'arga@2026',
                'role' => 'semi_admin',
                'jabatan' => 'SPV',
                'division' => 'Operations',
            ],
            [
                'name' => 'Mohammad Fathur Nur Khalis',
                'username' => 'fathur',
                'email' => 'fathur@natapraja.com',
                'password' => 'fathur@2026',
                'role' => 'employee',
                'jabatan' => 'IT',
                'division' => 'IT',
            ],
            [
                'name' => 'Indra Perdana Putra',
                'username' => 'indra',
                'email' => 'indra@natapraja.com',
                'password' => 'indra@2026',
                'role' => 'employee',
                'jabatan' => 'IT Network',
                'division' => 'IT',
            ],
            [
                'name' => 'Arimbi Fauziyah',
                'username' => 'arimbi',
                'email' => 'arimbi@natapraja.com',
                'password' => 'arimbi@2026',
                'role' => 'employee',
                'jabatan' => 'Accounting',
                'division' => 'Accounting',
            ],
            [
                'name' => 'Y. Dewangga Surya Pratama',
                'username' => 'dewangga',
                'email' => 'dewangga@natapraja.com',
                'password' => 'dewangga@2026',
                'role' => 'employee',
                'jabatan' => 'Creative',
                'division' => 'Creative',
            ],
            [
                'name' => 'Erlyna Dwi Rahmawati',
                'username' => 'erlyna',
                'email' => 'erlyna@natapraja.com',
                'password' => 'erlyna@2026',
                'role' => 'employee',
                'jabatan' => 'TRAINER QA',
                'division' => 'QA & Training',
            ],
            [
                'name' => 'Atiqa Iffatin Faliha',
                'username' => 'atiqa',
                'email' => 'atiqa@natapraja.com',
                'password' => 'atiqa@2026',
                'role' => 'semi_admin',
                'jabatan' => 'HRD',
                'division' => 'HR',
            ],
            [
                'name' => 'Muhammad Tegar Baihaqi',
                'username' => 'tegar',
                'email' => 'tegar@natapraja.com',
                'password' => 'tegar@2026',
                'role' => 'employee',
                'jabatan' => 'GA - Procurement',
                'division' => 'GA & Procurement',
            ],
            [
                'name' => 'Prayuda Violita Nurhaliza',
                'username' => 'prayuda',
                'email' => 'prayuda@natapraja.com',
                'password' => 'prayuda@2026',
                'role' => 'semi_admin',
                'jabatan' => 'Admin HR',
                'division' => 'HR',
            ],
            [
                'name' => 'Aliciavia Muthia Ananda',
                'username' => 'aliciavia',
                'email' => 'aliciavia@natapraja.com',
                'password' => 'aliciavia@2026',
                'role' => 'employee',
                'jabatan' => 'Receptionist',
                'division' => 'Front Office',
            ],
            [
                'name' => 'Haris Nur Azis',
                'username' => 'haris',
                'email' => 'haris@natapraja.com',
                'password' => 'haris@2026',
                'role' => 'employee',
                'jabatan' => 'PTA - HR Rekrutmen',
                'division' => 'HR',
            ],
        ];

        foreach ($members as $member) {
            User::create([
                'name' => $member['name'],
                'username' => $member['username'],
                'email' => $member['email'],
                'password' => Hash::make($member['password']),
                'role' => $member['role'],
                'jabatan' => $member['jabatan'],
                'division' => $member['division'],
                'email_verified_at' => now(),
            ]);
        }

        // Label global siap pakai (tanpa tugas dummy)
        $defaultLabels = [
            ['name' => 'Urgent', 'color' => '#C86446'],
            ['name' => 'Operasional', 'color' => '#1F4D3A'],
            ['name' => 'IT & Sistem', 'color' => '#7DA6F7'],
            ['name' => 'Kreatif', 'color' => '#6B5CA5'],
            ['name' => 'HR & GA', 'color' => '#5A8F73'],
            ['name' => 'Keuangan', 'color' => '#202B28'],
        ];

        foreach ($defaultLabels as $lbl) {
            Label::create($lbl);
        }

        $this->command->info('Selesai! 17 akun tim berhasil dibuat dan seluruh tugas bersih (0 tugas).');
    }
}
