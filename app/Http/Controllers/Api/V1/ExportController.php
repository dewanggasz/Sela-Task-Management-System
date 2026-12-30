<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Task;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExportController extends Controller
{
    /**
     * Cegah CSV Formula Injection saat file dibuka di Microsoft Excel / LibreOffice.
     */
    private function safeCsvRow(array $row): array
    {
        return array_map(function ($value) {
            $str = (string) ($value ?? '');
            if ($str !== '' && preg_match('/^[=+\-@\t\r]/', $str) && !is_numeric($str)) {
                return "'" . $str;
            }
            return $str;
        }, $row);
    }

    public function tasksCsv(Request $request): StreamedResponse
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$user->hasPermission('analytics.export')) {
            abort(403, 'Anda tidak memiliki izin untuk mengekspor laporan.');
        }

        $query = Task::with([
            'project:id,name',
            'column:id,name',
            'assignee:id,name,division',
            'user:id,name',
            'labels:id,name',
            'customFieldValues.customField:id,name',
        ]);

        if (!$user->isAdmin()) {
            $query->where(function ($q) use ($user) {
                $q->where('user_id', $user->id)
                  ->orWhere('assignee_id', $user->id)
                  ->orWhereHas('collaborators', fn($subQ) => $subQ->where('users.id', $user->id))
                  ->orWhereHas('project.members', fn($subQ) => $subQ->where('users.id', $user->id));
                if ($user->role === 'semi_admin') {
                    $q->orWhereHas('user', fn($u) => $u->whereIn('role', ['employee', 'semi_admin']));
                }
            });
        }

        if ($request->boolean('archived')) {
            $query->whereNotNull('archived_at');
        } else {
            $query->whereNull('archived_at');
        }
        if ($request->filled('project_id') && $request->project_id !== 'all') {
            $request->project_id === 'none'
                ? $query->whereNull('project_id')
                : $query->where('project_id', $request->project_id);
        }
        if ($request->filled('priority') && $request->priority !== 'all') {
            $query->where('priority', $request->priority);
        }
        if ($request->filled('review_status') && $request->review_status !== 'all') {
            $query->where('review_status', $request->review_status);
        }
        if ($request->filled('label_id') && $request->label_id !== 'all') {
            $query->whereHas('labels', fn($q) => $q->where('labels.id', $request->label_id));
        }
        if ($request->filled('division') && $request->division !== 'all') {
            $div = $request->division;
            $query->where(function ($q) use ($div) {
                $q->whereHas('assignee', fn($u) => $u->where('division', $div))
                  ->orWhereHas('user', fn($u) => $u->where('division', $div));
            });
        }
        if ($request->boolean('my_tasks')) {
            $query->where(function ($q) use ($user) {
                $q->where('assignee_id', $user->id)
                  ->orWhere(fn($sub) => $sub->whereNull('assignee_id')->where('user_id', $user->id));
            });
        }
        if ($request->boolean('overdue')) {
            $query->whereNotIn('status', ['completed', 'cancelled'])
                  ->whereNotNull('due_date')
                  ->where('due_date', '<', now());
        }
        if ($request->filled('search')) {
            $s = $request->input('search');
            $query->where(fn($q) => $q->where('title', 'like', "%{$s}%")->orWhere('description', 'like', "%{$s}%"));
        }

        $tasks = $query->orderBy('created_at', 'desc')->get();
        $filename = 'sela-daftar-tugas-' . now()->format('Ymd-His') . '.csv';

        $statusLabels = [
            'not_started' => 'Belum Dimulai',
            'in_progress' => 'Dikerjakan',
            'completed' => 'Selesai',
            'cancelled' => 'Dibatalkan',
        ];
        $priorityLabels = [
            'low' => 'Rendah',
            'medium' => 'Sedang',
            'high' => 'Tinggi',
        ];
        $reviewLabels = [
            'none' => '-',
            'pending_review' => 'Menunggu Review',
            'approved' => 'Disetujui',
            'changes_requested' => 'Perlu Revisi',
        ];
        $recurrenceLabels = [
            'none' => 'Tidak',
            'daily' => 'Harian',
            'weekly' => 'Mingguan',
            'monthly' => 'Bulanan',
        ];

        return response()->streamDownload(function () use ($tasks, $statusLabels, $priorityLabels, $reviewLabels, $recurrenceLabels) {
            $handle = fopen('php://output', 'w');
            // UTF-8 BOM agar Excel langsung membaca karakter Indonesia dengan benar
            fprintf($handle, chr(0xEF) . chr(0xBB) . chr(0xBF));

            fputcsv($handle, [
                'ID',
                'Judul Tugas',
                'Proyek',
                'Kolom Board',
                'Status',
                'Status Review',
                'Prioritas',
                'Milestone',
                'Pengulangan',
                'PIC',
                'Divisi',
                'Pembuat',
                'Tanggal Mulai',
                'Tenggat',
                'Tanggal Selesai',
                'Bobot (Poin)',
                'Revisi',
                'Label',
                'Data Khusus (Custom Fields)',
            ]);

            foreach ($tasks as $t) {
                $customSummary = $t->customFieldValues
                    ->filter(fn($v) => $v->value !== null && $v->value !== '')
                    ->map(fn($v) => ($v->customField?->name ?? 'Field') . ': ' . $v->value)
                    ->implode(' | ');

                fputcsv($handle, $this->safeCsvRow([
                    $t->id,
                    $t->title,
                    $t->project?->name ?? 'Tanpa Proyek',
                    $t->column?->name ?? '-',
                    $statusLabels[$t->status] ?? $t->status,
                    $reviewLabels[$t->review_status ?? 'none'] ?? '-',
                    $priorityLabels[$t->priority] ?? $t->priority,
                    $t->is_milestone ? 'Ya' : 'Tidak',
                    $recurrenceLabels[$t->recurrence_type ?? 'none'] ?? 'Tidak',
                    $t->assignee?->name ?? '-',
                    $t->assignee?->division ?? '-',
                    $t->user?->name ?? '-',
                    $t->start_date?->format('Y-m-d') ?? '-',
                    $t->due_date?->format('Y-m-d H:i') ?? '-',
                    $t->completed_at?->format('Y-m-d H:i') ?? '-',
                    $t->story_points ?? 1,
                    $t->revision_count ?? 0,
                    $t->labels->pluck('name')->implode(', '),
                    $customSummary ?: '-',
                ]));
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    public function kpiCsv(Request $request): StreamedResponse
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$user->hasPermission('analytics.export')) {
            abort(403, 'Anda tidak memiliki izin untuk mengekspor laporan KPI.');
        }

        $statsController = app(StatisticsController::class);
        $response = $statsController->index($request);
        $payload = $response->getData(true);
        $kpiRows = $payload['kpi_data'] ?? [];
        $period = $request->input('period', '30d');

        $filename = "sela-laporan-kpi-{$period}-" . now()->format('Ymd-His') . '.csv';

        return response()->streamDownload(function () use ($kpiRows) {
            $handle = fopen('php://output', 'w');
            fprintf($handle, chr(0xEF) . chr(0xBB) . chr(0xBF));

            fputcsv($handle, [
                'Nama Anggota',
                'Jabatan',
                'Divisi',
                'Tugas Selesai',
                'Output Selesai (Poin)',
                'Selesai Tepat Waktu',
                'Selesai Terlambat',
                'Ketepatan Waktu (%)',
                'Aktif On-Track',
                'Menunggu Review',
                'Terlambat Aktif',
                'Total Revisi',
                'Poin Aktual',
                'Poin Maksimal',
                'Skor KPI (0-100)',
            ]);

            foreach ($kpiRows as $row) {
                $st = $row['stats'] ?? [];
                fputcsv($handle, $this->safeCsvRow([
                    $row['name'] ?? '-',
                    $row['jabatan'] ?? '-',
                    $row['division'] ?? '-',
                    $st['completed_tasks'] ?? 0,
                    $st['completed_weight'] ?? 0,
                    $st['on_time_tasks'] ?? 0,
                    $st['late_tasks'] ?? 0,
                    $row['on_time_rate'] !== null ? $row['on_time_rate'] . '%' : '-',
                    $st['active_on_track'] ?? 0,
                    $st['pending_review'] ?? 0,
                    $st['overdue_active'] ?? 0,
                    $st['revision_count'] ?? 0,
                    $st['actual_score'] ?? 0,
                    $st['max_possible_score'] ?? 0,
                    $row['efficiency_score'] !== null ? $row['efficiency_score'] : 'Belum Terevaluasi',
                ]));
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }
}
