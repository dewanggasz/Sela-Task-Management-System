<?php

namespace App\Support;

class Permissions
{
    /**
     * Katalog lengkap hak akses granular Sela yang dikelompokkan per modul korporat.
     */
    public static function catalog(): array
    {
        return [
            [
                'group' => 'tasks_projects',
                'label' => 'Tugas & Proyek',
                'items' => [
                    ['key' => 'tasks.view_all', 'label' => 'Lihat Semua Tugas Lintas Tim', 'desc' => 'Mengakses daftar seluruh tugas perusahaan, bukan hanya tugas pribadi.'],
                    ['key' => 'tasks.create', 'label' => 'Buat Tugas Baru', 'desc' => 'Membuat tugas baru dan menugaskan PIC.'],
                    ['key' => 'tasks.edit_all', 'label' => 'Edit Tugas Pengguna Lain', 'desc' => 'Mengubah jadwal, bobot, dan isi tugas milik rekan lain.'],
                    ['key' => 'tasks.delete', 'label' => 'Hapus & Pulihkan Tugas', 'desc' => 'Memindahkan tugas ke sampah atau memulihkannya kembali.'],
                    ['key' => 'tasks.approve_review', 'label' => 'Setujui / Revisi Hasil Kerja', 'desc' => 'Melakukan review, menyetujui, atau meminta revisi tugas yang diajukan.'],
                    ['key' => 'projects.manage', 'label' => 'Kelola Proyek & Kolom Papan', 'desc' => 'Membuat, mengubah, menduplikat proyek, template, dan kolom Kanban.'],
                ],
            ],
            [
                'group' => 'analytics',
                'label' => 'Analitik & Pelaporan KPI',
                'items' => [
                    ['key' => 'analytics.view_own', 'label' => 'Lihat Statistik & KPI Pribadi', 'desc' => 'Membuka halaman Pelaporan untuk performa pribadi.'],
                    ['key' => 'analytics.view_all_users', 'label' => 'Lihat Analisis KPI Semua User', 'desc' => 'Melihat skor KPI, produktivitas, dan beban kerja seluruh karyawan.'],
                    ['key' => 'analytics.export', 'label' => 'Export Laporan Excel (CSV) & PDF', 'desc' => 'Mengunduh data tugas dan rekap KPI bulanan.'],
                ],
            ],
            [
                'group' => 'communication',
                'label' => 'Pengumuman & Keluhan',
                'items' => [
                    ['key' => 'announcements.create', 'label' => 'Buat & Edit Pengumuman', 'desc' => 'Membuat agenda dan pengumuman resmi tim pada kalender.'],
                    ['key' => 'announcements.delete', 'label' => 'Hapus Pengumuman', 'desc' => 'Menghapus pengumuman yang sudah dipublikasikan.'],
                    ['key' => 'complaints.manage', 'label' => 'Kelola & Tanggapi Keluhan Semua User', 'desc' => 'Melihat seluruh tiket keluhan karyawan dan memberikan tanggapan resmi.'],
                    ['key' => 'documents.manage', 'label' => 'Unggah & Buat Folder Arsip/Modul', 'desc' => 'Membuat folder, mengunggah dokumen modul, dan mengatur hak akses folder.'],
                    ['key' => 'polls.create', 'label' => 'Buat & Kelola Polling Tim', 'desc' => 'Membuat polling teks/media, mengundang peserta, dan menutup hasil polling.'],
                ],
            ],
            [
                'group' => 'tools',
                'label' => 'Tools, MoM & Asisten AI',
                'items' => [
                    ['key' => 'tools.access', 'label' => 'Akses Menu Tools & Utilitas', 'desc' => 'Menggunakan Task Timer, Whiteboard, Matriks Prioritas, Acak Giliran, dan Latihan Mengetik.'],
                    ['key' => 'tools.mom_manage', 'label' => 'Buat & Kelola MoM (A4)', 'desc' => 'Menulis notulen rapat A4, unggah Evidence, dan unduh PDF.'],
                    ['key' => 'tools.letterhead_manage', 'label' => 'Kelola Kop Surat A4 Perusahaan', 'desc' => 'Mengunggah, mengganti, atau menghapus template Kop/Header/Footer A4.'],
                    ['key' => 'tools.ai_assistant', 'label' => 'Gunakan Asisten AI MoM', 'desc' => 'Merapikan catatan rapat mentah otomatis dengan Asisten AI.'],
                ],
            ],
            [
                'group' => 'users',
                'label' => 'Manajemen Tim & Pengguna',
                'items' => [
                    ['key' => 'users.view', 'label' => 'Akses Halaman Tim & Pengguna', 'desc' => 'Melihat daftar pengguna, jabatan, divisi, dan peran.'],
                    ['key' => 'users.manage', 'label' => 'Tambah, Edit & Hapus Pengguna', 'desc' => 'Mengelola data akun karyawan dan mengatur peran.'],
                    ['key' => 'users.reset_password', 'label' => 'Reset / Ganti Password User Lain', 'desc' => 'Mengatur ulang kata sandi pengguna lain apabila lupa atau dibutuhkan.'],
                ],
            ],
            [
                'group' => 'system',
                'label' => 'Keamanan, Log & Backup',
                'items' => [
                    ['key' => 'system.view_logs', 'label' => 'Lihat Log Aktivitas & Error Server', 'desc' => 'Memantau audit log seluruh pengguna serta catatan error server.'],
                    ['key' => 'system.manage_backups', 'label' => 'Kelola Backup Database & Media', 'desc' => 'Membuat, mengunduh, dan menghapus cadangan sistem.'],
                ],
            ],
        ];
    }

    public static function allKeys(): array
    {
        $keys = [];
        foreach (self::catalog() as $group) {
            foreach ($group['items'] as $item) {
                $keys[] = $item['key'];
            }
        }
        return $keys;
    }

    public static function defaultsForRole(string $role): array
    {
        $all = self::allKeys();

        if ($role === 'admin') {
            return array_fill_keys($all, true);
        }

        if ($role === 'semi_admin') {
            $granted = [
                'tasks.view_all',
                'tasks.create',
                'tasks.edit_all',
                'tasks.delete',
                'tasks.approve_review',
                'projects.manage',
                'analytics.view_own',
                'analytics.view_all_users',
                'analytics.export',
                'announcements.create',
                'announcements.delete',
                'documents.manage',
                'polls.create',
                'tools.access',
                'tools.mom_manage',
                'tools.letterhead_manage',
                'tools.ai_assistant',
                'users.view',
                'users.manage',
                'users.reset_password',
            ];
            return self::mapFromList($all, $granted);
        }

        // Default Employee
        $granted = [
            'tasks.create',
            'analytics.view_own',
            'announcements.create',
            'documents.manage',
            'polls.create',
            'tools.access',
            'tools.mom_manage',
            'tools.ai_assistant',
        ];
        return self::mapFromList($all, $granted);
    }

    public static function defaultPreferences(): array
    {
        return [
            'theme' => 'forest',
            'start_page' => 'home',
            'default_task_view' => 'list',
            'density' => 'comfortable',
            'font_size' => 'normal',
            'reduce_motion' => false,
            'timer_sound' => true,
            'due_reminders' => true,
            'time_format' => '24h',
        ];
    }

    private static function mapFromList(array $allKeys, array $granted): array
    {
        $set = array_flip($granted);
        $map = [];
        foreach ($allKeys as $k) {
            $map[$k] = isset($set[$k]);
        }
        return $map;
    }
}
