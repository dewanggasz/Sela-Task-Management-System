<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\TaskTemplate;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;

class TaskTemplateController extends Controller
{
    private function ensureStarterTemplates(int $fallbackUserId): void
    {
        if (TaskTemplate::count() > 0) {
            return;
        }

        $starters = [
            [
                'user_id' => $fallbackUserId,
                'project_id' => null,
                'name' => 'Pengajuan SPH & Pengadaan Vendor',
                'title_template' => 'Pengajuan SPH & Evaluasi Vendor - [Nama Barang/Jasa]',
                'description' => '<p>Standar operasional pengadaan barang/jasa perusahaan:</p><ul><li>Kumpulkan minimal 2 perbandingan penawaran harga (SPH) dari vendor.</li><li>Lampirkan dokumen SPH PDF/DOCX dan berita acara kebutuhan.</li><li>Ajukan review persetujuan sebelum penerbitan PO.</li></ul>',
                'priority' => 'high',
                'story_points' => 5,
                'requires_approval' => true,
                'is_milestone' => false,
                'recurrence_type' => 'none',
                'default_subtasks' => [
                    ['title' => 'Kumpulkan spesifikasi & perbandingan harga dari minimal 2 vendor'],
                    ['title' => 'Unggah dokumen SPH & rekap perbandingan biaya'],
                    ['title' => 'Konfirmasi pos anggaran dengan tim Accounting'],
                ],
                'default_label_ids' => [],
                'is_shared' => true,
            ],
            [
                'user_id' => $fallbackUserId,
                'project_id' => null,
                'name' => 'Permintaan Desain & Aset Creative',
                'title_template' => 'Produksi Desain - [Nama Kampanye / Materi]',
                'description' => '<p>Brief standar produksi aset visual divisi Creative:</p><ul><li>Pastikan warna dan tipografi mengikuti identitas visual brand.</li><li>Unggah preview gambar agar tampil sebagai cover kartu untuk review cepat.</li></ul>',
                'priority' => 'medium',
                'story_points' => 4,
                'requires_approval' => true,
                'is_milestone' => false,
                'recurrence_type' => 'none',
                'default_subtasks' => [
                    ['title' => 'Riset konsep & referensi visual awal'],
                    ['title' => 'Pembuatan draft layout utama'],
                    ['title' => 'Finalisasi aset siap cetak / publikasi'],
                ],
                'default_label_ids' => [],
                'is_shared' => true,
            ],
            [
                'user_id' => $fallbackUserId,
                'project_id' => null,
                'name' => 'Onboarding Karyawan Baru (HR)',
                'title_template' => 'Onboarding Karyawan Baru - [Nama & Divisi]',
                'description' => '<p>Checklist persiapan hari pertama karyawan baru agar proses adaptasi berjalan lancar.</p>',
                'priority' => 'high',
                'story_points' => 5,
                'requires_approval' => false,
                'is_milestone' => false,
                'recurrence_type' => 'none',
                'default_subtasks' => [
                    ['title' => 'Siapkan kontrak kerja & berkas administrasi HR'],
                    ['title' => 'Koordinasi akun email, Sela, dan perangkat kerja dengan IT'],
                    ['title' => 'Jadwalkan sesi orientasi SOP bersama Trainer QA'],
                ],
                'default_label_ids' => [],
                'is_shared' => true,
            ],
            [
                'user_id' => $fallbackUserId,
                'project_id' => null,
                'name' => 'Pemeliharaan & Audit Rutin IT / Site',
                'title_template' => 'Audit & Pemeliharaan Berkala - [Nama Perangkat/Site]',
                'description' => '<p>Pemeriksaan rutin perangkat operasional, keamanan jaringan, dan dokumentasi foto bukti lapangan.</p>',
                'priority' => 'medium',
                'story_points' => 3,
                'requires_approval' => false,
                'is_milestone' => false,
                'recurrence_type' => 'weekly',
                'default_subtasks' => [
                    ['title' => 'Pengecekan fisik perangkat & log sistem'],
                    ['title' => 'Unggah foto dokumentasi hasil inspeksi'],
                ],
                'default_label_ids' => [],
                'is_shared' => true,
            ],
        ];

        foreach ($starters as $tpl) {
            TaskTemplate::create($tpl);
        }
    }

    public function index(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $this->ensureStarterTemplates($user->id);

        $query = TaskTemplate::with(['user:id,name', 'project:id,name,color'])
            ->where(function ($q) use ($user) {
                $q->where('is_shared', true)->orWhere('user_id', $user->id);
            });

        if ($request->filled('project_id') && $request->input('project_id') !== 'all') {
            $pid = (int) $request->input('project_id');
            $query->where(function ($q) use ($pid) {
                $q->whereNull('project_id')->orWhere('project_id', $pid);
            });
        }

        return response()->json([
            'data' => $query->orderByDesc('project_id')->orderBy('name')->get(),
        ]);
    }

    public function store(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        $validated = $request->validate([
            'name' => 'required|string|max:140',
            'title_template' => 'required|string|max:255',
            'description' => 'nullable|string|max:20000',
            'priority' => ['sometimes', Rule::in(['low', 'medium', 'high'])],
            'story_points' => 'nullable|numeric|min:0|max:100',
            'requires_approval' => 'sometimes|boolean',
            'is_milestone' => 'sometimes|boolean',
            'recurrence_type' => ['sometimes', Rule::in(['none', 'daily', 'weekly', 'monthly'])],
            'project_id' => 'nullable|integer|exists:projects,id',
            'default_subtasks' => 'sometimes|array|max:30',
            'default_subtasks.*.title' => 'required|string|max:255',
            'default_label_ids' => 'sometimes|array|max:20',
            'default_label_ids.*' => 'integer|exists:labels,id',
            'is_shared' => 'sometimes|boolean',
        ]);

        $template = TaskTemplate::create([
            'user_id' => $user->id,
            'project_id' => $validated['project_id'] ?? null,
            'name' => trim($validated['name']),
            'title_template' => trim($validated['title_template']),
            'description' => $validated['description'] ?? null,
            'priority' => $validated['priority'] ?? 'medium',
            'story_points' => $validated['story_points'] ?? null,
            'requires_approval' => (bool) ($validated['requires_approval'] ?? false),
            'is_milestone' => (bool) ($validated['is_milestone'] ?? false),
            'recurrence_type' => $validated['recurrence_type'] ?? 'none',
            'default_subtasks' => $validated['default_subtasks'] ?? [],
            'default_label_ids' => $validated['default_label_ids'] ?? [],
            'is_shared' => array_key_exists('is_shared', $validated) ? (bool) $validated['is_shared'] : true,
        ]);

        return response()->json([
            'data' => $template->load(['user:id,name', 'project:id,name,color']),
        ], 201);
    }

    public function destroy(TaskTemplate $taskTemplate)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if ((int) $taskTemplate->user_id !== (int) $user->id && !$user->isAdmin()) {
            abort(403, 'Hanya pembuat template atau Admin yang dapat menghapus template ini.');
        }

        $taskTemplate->delete();
        return response()->noContent();
    }
}
