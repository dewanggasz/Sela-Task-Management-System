<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Task;
use App\Models\User;
use App\Models\Journal;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Carbon\CarbonPeriod;

class StatisticsController extends Controller
{
    /**
     * Filter hanya tugas leaf (tanpa subtask aktif) agar tugas induk tidak terhitung ganda dengan subtask-nya.
     */
    private function applyLeafTasksOnly(Builder $query): Builder
    {
        return $query->whereNotIn('id', function ($sub) {
            $sub->select('parent_task_id')
                ->from('tasks')
                ->whereNull('deleted_at')
                ->whereNotNull('parent_task_id');
        });
    }

    /**
     * Atribusi kepemilikan tugas yang adil & konsisten dengan Beranda + KPI:
     * 1. Jika ada PIC (assignee_id), hanya jatuh ke PIC utama (bukan kolaborator).
     * 2. Jika belum ada PIC, jatuh ke kolaborator berizin 'edit' atau pembuat tugas.
     */
    private function applyUserOwnershipScope(Builder $query, int $targetUserId): Builder
    {
        return $query->where(function (Builder $q) use ($targetUserId) {
            $q->where('assignee_id', $targetUserId)
              ->orWhere(function (Builder $sub) use ($targetUserId) {
                  $sub->whereNull('assignee_id')
                      ->where(function (Builder $inner) use ($targetUserId) {
                          $inner->where('user_id', $targetUserId)
                                ->orWhereHas('collaborators', fn(Builder $c) => $c->where('users.id', $targetUserId)->where('task_user.permission', 'edit'));
                      });
              });
        });
    }

    public function index(Request $request)
    {
        $user = $request->user();
        $canViewAll = $user->hasPermission('analytics.view_all_users');
        if (!$canViewAll && !$user->hasPermission('analytics.view_own')) {
            abort(403, 'Anda tidak memiliki izin untuk membuka halaman Pelaporan & KPI.');
        }

        $period = $request->input('period', '30d');
        $endDate = now()->endOfDay();

        if ($period === 'custom') {
            $request->validate(['start_date' => 'required|date', 'end_date' => 'required|date|after_or_equal:start_date']);
            $startDate = Carbon::parse($request->input('start_date'))->startOfDay();
            $endDate = Carbon::parse($request->input('end_date'))->endOfDay();
        } elseif ($period === 'this_year') {
            $startDate = $endDate->copy()->startOfYear();
        } elseif ($period === '90d') {
            $startDate = $endDate->copy()->subDays(89)->startOfDay();
        } elseif ($period === '7d') {
            $startDate = $endDate->copy()->subDays(6)->startOfDay();
        } else {
            $startDate = $endDate->copy()->subDays(29)->startOfDay();
        }

        // Gunakan hanya leaf tasks agar angka Ringkasan, Grafik, Output Bobot, & Tabel KPI 100% sinkron
        $baseQuery = $this->applyLeafTasksOnly(Task::query());
        $selectedUserId = $canViewAll ? $request->input('user_id') : null;

        if ($canViewAll && $selectedUserId) {
            $this->applyUserOwnershipScope($baseQuery, (int) $selectedUserId);
        } elseif (!$canViewAll) {
            $this->applyUserOwnershipScope($baseQuery, (int) $user->id);
        }

        $individualMoodData = null;
        if ($selectedUserId && $period !== 'custom') {
            $individualMoodData = $this->getIndividualMoodSummary($selectedUserId, $startDate, $endDate);
        }

        $performanceData = [];
        if ($canViewAll) {
            $performanceData = $this->getPerformanceData($startDate, $endDate, $selectedUserId);
        }

        return response()->json([
            'summary' => $this->getSummaryData(clone $baseQuery, $startDate, $endDate),
            'trend' => $this->getTrendData(clone $baseQuery, $startDate, $endDate, $period),
            'velocity_trend' => $this->getVelocityTrendData(clone $baseQuery, $startDate, $endDate, $period),
            'status_composition' => $this->getStatusCompositionData(clone $baseQuery, $startDate, $endDate),
            'performance' => $performanceData,
            'mood_trend' => $this->getMoodTrendData($user, $startDate, $endDate, $period),
            'individual_mood' => $individualMoodData,
            'overall_mood' => $this->getOverallMoodSummary($user, $startDate, $endDate),
            'kpi_data' => $this->getKpiData($user, $startDate, $endDate, $selectedUserId),
        ]);
    }

    private function getSummaryData(Builder $query, Carbon $startDate, Carbon $endDate): array
    {
        // Gabungkan 4 metrik periode menjadi 1 query agregasi tunggal
        $periodStats = (clone $query)
            ->whereBetween('created_at', [$startDate, $endDate])
            ->selectRaw("
                COUNT(*) as created_in_period,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_in_period,
                SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_in_period,
                SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress_in_period
            ")
            ->first();

        $createdInPeriod = (int) ($periodStats->created_in_period ?? 0);
        $completedInPeriod = (int) ($periodStats->completed_in_period ?? 0);
        $cancelledInPeriod = (int) ($periodStats->cancelled_in_period ?? 0);
        $inProgressInPeriod = (int) ($periodStats->in_progress_in_period ?? 0);

        // Gabungkan overdue aktif & pending_review dalam 1 query agregasi
        $now = now();
        $activeStats = (clone $query)
            ->whereNull('archived_at')
            ->whereNotIn('status', ['completed', 'cancelled'])
            ->selectRaw("
                SUM(CASE WHEN review_status = 'pending_review' THEN 1 ELSE 0 END) as pending_review,
                SUM(CASE WHEN due_date IS NOT NULL AND due_date < ? AND (review_status != 'pending_review' OR submitted_at IS NULL OR submitted_at > due_date) THEN 1 ELSE 0 END) as overdue
            ", [$now])
            ->first();

        return [
            'created_in_period' => $createdInPeriod,
            'completed_in_period' => $completedInPeriod,
            'cancelled_in_period' => $cancelledInPeriod,
            'in_progress_in_period' => $inProgressInPeriod,
            'overdue' => (int) ($activeStats->overdue ?? 0),
            'pending_review' => (int) ($activeStats->pending_review ?? 0),
        ];
    }

    private function getTrendData(Builder $query, Carbon $startDate, Carbon $endDate, string $period): Collection
    {
        $daysDifference = $startDate->diffInDays($endDate);

        if ($period === 'this_year' || ($period === 'custom' && $daysDifference > 90)) {
            $groupByFormat = '%Y-%m';
            $periodIteratorInterval = '1 month';
        } elseif ($period === '90d' || ($period === 'custom' && $daysDifference > 31)) {
            $groupByFormat = '%x-%v';
            $periodIteratorInterval = '1 week';
        } else {
            $groupByFormat = '%Y-%m-%d';
            $periodIteratorInterval = '1 day';
        }

        $actualData = $query->whereBetween('created_at', [$startDate, $endDate])
            ->select(
                DB::raw("DATE_FORMAT(created_at, '{$groupByFormat}') as period_key"),
                DB::raw('COUNT(*) as count')
            )
            ->groupBy('period_key')
            ->orderBy('period_key')
            ->pluck('count', 'period_key');

        $trendData = new Collection();
        $periodIterator = CarbonPeriod::create($startDate, $periodIteratorInterval, $endDate);

        foreach ($periodIterator as $date) {
            if ($periodIteratorInterval === '1 month') {
                $key = $date->format('Y-m');
                $label = $date->isoFormat('MMM YYYY');
            } elseif ($periodIteratorInterval === '1 week') {
                $key = $date->format('o-W');
                $label = 'Minggu ' . $date->format('W');
            } else {
                $key = $date->format('Y-m-d');
                $label = $date->format('d M');
            }

            $trendData->push([
                'name' => $label,
                'Tugas Dibuat' => $actualData->get($key, 0),
            ]);
        }

        return $trendData;
    }

    private function getVelocityTrendData(Builder $query, Carbon $startDate, Carbon $endDate, string $period): Collection
    {
        $daysDifference = $startDate->diffInDays($endDate);

        if ($period === 'this_year' || ($period === 'custom' && $daysDifference > 90)) {
            $groupByFormat = '%Y-%m';
            $periodIteratorInterval = '1 month';
        } elseif ($period === '90d' || ($period === 'custom' && $daysDifference > 31)) {
            $groupByFormat = '%x-%v';
            $periodIteratorInterval = '1 week';
        } else {
            $groupByFormat = '%Y-%m-%d';
            $periodIteratorInterval = '1 day';
        }

        // Gunakan submitted_at/completed_at (fallback updated_at) dan hanya leaf tasks agar bobot tidak terhitung ganda
        $completionTimestamp = 'COALESCE(submitted_at, completed_at, updated_at)';

        $actualData = $query
            ->where('status', 'completed')
            ->whereNotIn('id', function ($sub) {
                $sub->select('parent_task_id')
                    ->from('tasks')
                    ->whereNull('deleted_at')
                    ->whereNotNull('parent_task_id');
            })
            ->whereRaw("{$completionTimestamp} BETWEEN ? AND ?", [$startDate, $endDate])
            ->select(
                DB::raw("DATE_FORMAT({$completionTimestamp}, '{$groupByFormat}') as period_key"),
                DB::raw('SUM(COALESCE(story_points, 1)) as total_weight')
            )
            ->groupBy('period_key')
            ->orderBy('period_key')
            ->pluck('total_weight', 'period_key');

        $trendData = new Collection();
        $periodIterator = CarbonPeriod::create($startDate, $periodIteratorInterval, $endDate);

        foreach ($periodIterator as $date) {
            if ($periodIteratorInterval === '1 month') {
                $key = $date->format('Y-m');
                $label = $date->isoFormat('MMM YYYY');
            } elseif ($periodIteratorInterval === '1 week') {
                $key = $date->format('o-W');
                $label = 'Minggu ' . $date->format('W');
            } else {
                $key = $date->format('Y-m-d');
                $label = $date->format('d M');
            }

            $trendData->push([
                'name' => $label,
                'Bobot Selesai' => (float) ($actualData->get($key, 0) ?? 0),
            ]);
        }

        return $trendData;
    }

    private function getStatusCompositionData(Builder $query, Carbon $startDate, Carbon $endDate): Collection
    {
        $statusCounts = $query->whereBetween('created_at', [$startDate, $endDate])
            ->select('status', DB::raw('count(*) as total'))
            ->groupBy('status')
            ->pluck('total', 'status');

        return collect([
            'not_started' => ['key' => 'not_started', 'name' => 'Belum Dimulai', 'value' => 0, 'fill' => '#A7C4B2'],
            'in_progress' => ['key' => 'in_progress', 'name' => 'Dikerjakan', 'value' => 0, 'fill' => '#7DA6F7'],
            'completed' => ['key' => 'completed', 'name' => 'Selesai', 'value' => 0, 'fill' => '#1F4D3A'],
            'cancelled' => ['key' => 'cancelled', 'name' => 'Dibatalkan', 'value' => 0, 'fill' => '#F7B896'],
        ])->map(function ($item, $key) use ($statusCounts) {
            $item['value'] = $statusCounts->get($key, 0);
            return $item;
        })->values();
    }

    private function moodScoreSql(string $column = 'mood'): string
    {
        // Perbaikan: dukung mood 'angry' agar tidak terhitung 0
        return "CASE {$column}
            WHEN 'joyful' THEN 5
            WHEN 'excited' THEN 4
            WHEN 'happy' THEN 3
            WHEN 'neutral' THEN 2
            WHEN 'sad' THEN 1
            WHEN 'angry' THEN 1
            ELSE NULL END";
    }

    private function getOverallMoodSummary($user, Carbon $startDate, Carbon $endDate): ?array
    {
        $moodScoreCase = $this->moodScoreSql('journals.mood');

        $query = Journal::query()
            ->whereBetween('entry_date', [$startDate, $endDate])
            ->whereNotNull('mood');

        if ($user->hasPermission('analytics.view_all_users')) {
            $query->join('users', 'journals.user_id', '=', 'users.id')
                ->whereIn('users.role', ['employee', 'semi_admin']);
        } else {
            $query->where('user_id', $user->id);
        }

        $averageScore = $query->select(DB::raw("AVG($moodScoreCase) as avg_score"))->value('avg_score');

        if ($averageScore === null) {
            return null;
        }

        return ['average_score' => (float) $averageScore];
    }

    private function getIndividualMoodSummary($userId, Carbon $startDate, Carbon $endDate): ?array
    {
        $moodScoreCase = $this->moodScoreSql('mood');

        $averageScore = Journal::query()
            ->where('user_id', $userId)
            ->whereBetween('entry_date', [$startDate, $endDate])
            ->whereNotNull('mood')
            ->select(DB::raw("AVG($moodScoreCase) as avg_score"))
            ->value('avg_score');

        if ($averageScore === null) {
            return null;
        }

        return [
            'user_id' => $userId,
            'average_score' => (float) $averageScore,
        ];
    }

    private function getPerformanceData(Carbon $startDate, Carbon $endDate, ?string $selectedUserId): Collection
    {
        $usersQuery = User::select(['id', 'name', 'role']);
        if ($selectedUserId) {
            $usersQuery->where('id', $selectedUserId);
        }
        $users = $usersQuery->get();
        if ($users->isEmpty()) {
            return collect();
        }

        $userIdSet = $users->pluck('id')->flip();
        $now = now();

        // 1 query tunggal (tanpa N+1) khusus leaf tasks agar 100% sinkron dengan Tabel KPI & tidak terhitung ganda
        $leafTasks = $this->applyLeafTasksOnly(Task::query())
            ->where(function (Builder $periodQ) use ($startDate, $endDate) {
                $periodQ->whereBetween('created_at', [$startDate, $endDate])
                    ->orWhereBetween('completed_at', [$startDate, $endDate])
                    ->orWhereBetween('due_date', [$startDate, $endDate]);
            })
            ->with(['collaborators' => fn($q) => $q->wherePivot('permission', 'edit')->select('users.id')])
            ->get(['id', 'user_id', 'assignee_id', 'status', 'review_status', 'due_date', 'submitted_at', 'completed_at', 'archived_at']);

        $buckets = [];
        foreach ($users as $u) {
            $buckets[$u->id] = [
                'Selesai' => 0,
                'Dikerjakan' => 0,
                'Belum Dimulai' => 0,
                'Terlambat' => 0,
                'Dibatalkan' => 0,
            ];
        }

        foreach ($leafTasks as $t) {
            if ($t->assignee_id) {
                $ownerIds = [$t->assignee_id];
            } else {
                $editorIds = $t->collaborators->pluck('id')->all();
                $ownerIds = !empty($editorIds) ? $editorIds : [$t->user_id];
            }

            $submittedOnTime = $t->review_status === 'pending_review'
                && $t->submitted_at
                && (!$t->due_date || $t->submitted_at->lte($t->due_date));
            $isOverdue = is_null($t->archived_at)
                && !in_array($t->status, ['completed', 'cancelled'], true)
                && $t->due_date
                && $t->due_date->lt($now)
                && !$submittedOnTime;

            foreach ($ownerIds as $uid) {
                if (!$userIdSet->has($uid)) {
                    continue;
                }
                if ($t->status === 'completed') {
                    $buckets[$uid]['Selesai']++;
                } elseif ($t->status === 'cancelled') {
                    $buckets[$uid]['Dibatalkan']++;
                } elseif ($isOverdue) {
                    $buckets[$uid]['Terlambat']++;
                } elseif ($t->status === 'in_progress') {
                    $buckets[$uid]['Dikerjakan']++;
                } else {
                    $buckets[$uid]['Belum Dimulai']++;
                }
            }
        }

        return $users->filter(function ($u) use ($buckets, $selectedUserId) {
            if ($selectedUserId || $u->role !== 'admin') {
                return true;
            }
            return array_sum($buckets[$u->id]) > 0;
        })->map(fn($u) => array_merge(['name' => $u->name], $buckets[$u->id]))->values();
    }

    private function getMoodTrendData($user, Carbon $startDate, Carbon $endDate, string $period): Collection
    {
        $daysDifference = $startDate->diffInDays($endDate);

        if ($period === 'this_year' || ($period === 'custom' && $daysDifference > 90)) {
            $groupByFormat = '%Y-%m';
            $periodIteratorInterval = '1 month';
        } elseif ($period === '90d' || ($period === 'custom' && $daysDifference > 31)) {
            $groupByFormat = '%x-%v';
            $periodIteratorInterval = '1 week';
        } else {
            $groupByFormat = '%Y-%m-%d';
            $periodIteratorInterval = '1 day';
        }

        $moodScoreCase = $this->moodScoreSql('journals.mood');

        $query = Journal::query()
            ->whereBetween('entry_date', [$startDate, $endDate])
            ->whereNotNull('journals.mood')
            ->join('users', 'journals.user_id', '=', 'users.id')
            ->select(
                DB::raw("DATE_FORMAT(entry_date, '{$groupByFormat}') as period_key"),
                DB::raw("AVG($moodScoreCase) as avg_score")
            );

        if ($user->hasPermission('analytics.view_all_users')) {
            $query->whereIn('users.role', ['employee', 'semi_admin']);
        } else {
            $query->where('journals.user_id', $user->id);
        }

        $actualData = $query->groupBy('period_key')
            ->orderBy('period_key')
            ->get()
            ->keyBy('period_key');

        $trendData = new Collection();
        $periodIterator = CarbonPeriod::create($startDate, $periodIteratorInterval, $endDate);

        foreach ($periodIterator as $date) {
            if ($periodIteratorInterval === '1 month') {
                $key = $date->format('Y-m');
                $label = $date->isoFormat('MMM YYYY');
            } elseif ($periodIteratorInterval === '1 week') {
                $key = $date->format('o-W');
                $label = 'Minggu ' . $date->format('W');
            } else {
                $key = $date->format('Y-m-d');
                $label = $date->format('d M');
            }

            $trendData->push([
                'name' => $label,
                'score' => $actualData->has($key) ? (float) $actualData->get($key)->avg_score : null,
            ]);
        }

        return $trendData;
    }

    private function getKpiData($loggedInUser, Carbon $startDate, Carbon $endDate, ?string $selectedUserId): Collection
    {
        $canViewAll = $loggedInUser->hasPermission('analytics.view_all_users');
        $usersQuery = User::select(['id', 'name', 'profile_photo_path', 'jabatan', 'division', 'role']);

        if ($canViewAll) {
            if ($selectedUserId) {
                $usersQuery->where('id', $selectedUserId);
            }
        } else {
            $usersQuery->where('id', $loggedInUser->id);
        }

        $users = $usersQuery->get();
        if ($users->isEmpty()) {
            return collect();
        }

        $userIdSet = $users->pluck('id')->flip();
        $now = now();

        // Ambil semua leaf task dalam periode (termasuk yang sudah diarsipkan agar histori KPI utuh)
        // Periode dihitung berdasarkan tanggal selesai/pengajuan (untuk tugas selesai) atau tanggal tenggat/dibuat (untuk tugas aktif).
        $leafTasks = Task::query()
            ->where('status', '!=', 'cancelled')
            ->whereNotIn('id', function ($sub) {
                $sub->select('parent_task_id')
                    ->from('tasks')
                    ->whereNull('deleted_at')
                    ->whereNotNull('parent_task_id');
            })
            ->where(function (Builder $q) use ($startDate, $endDate) {
                $q->where(function (Builder $doneQ) use ($startDate, $endDate) {
                    $doneQ->where('status', 'completed')
                        ->whereRaw('COALESCE(submitted_at, completed_at, updated_at) BETWEEN ? AND ?', [$startDate, $endDate]);
                })
                ->orWhere(function (Builder $activeDueQ) use ($startDate, $endDate) {
                    $activeDueQ->where('status', '!=', 'completed')
                        ->whereNull('archived_at')
                        ->whereNotNull('due_date')
                        ->whereBetween('due_date', [$startDate, $endDate]);
                })
                ->orWhere(function (Builder $activeNoDueQ) use ($startDate, $endDate) {
                    $activeNoDueQ->where('status', '!=', 'completed')
                        ->whereNull('archived_at')
                        ->whereNull('due_date')
                        ->whereBetween('created_at', [$startDate, $endDate]);
                });
            })
            ->with(['collaborators' => function ($q) {
                $q->wherePivot('permission', 'edit')->select('users.id');
            }])
            ->get([
                'id', 'user_id', 'assignee_id', 'status', 'review_status', 'story_points',
                'due_date', 'submitted_at', 'completed_at', 'archived_at', 'revision_count', 'updated_at', 'created_at',
            ]);

        // Inisialisasi akumulator metrik KPI per karyawan
        $buckets = [];
        foreach ($users as $u) {
            $buckets[$u->id] = [
                'max_possible_score' => 0.0,
                'actual_score' => 0.0,
                'evaluated_tasks' => 0,
                'completed_tasks' => 0,
                'completed_weight' => 0.0,
                'on_time_tasks' => 0,
                'late_tasks' => 0,
                'overdue_active' => 0,
                'active_on_track' => 0,
                'pending_review' => 0,
                'revision_count' => 0,
            ];
        }

        foreach ($leafTasks as $task) {
            // Atribusi PIC yang adil:
            // 1. Jika ada assignee_id (PIC utama), skor & bobot hanya jatuh ke PIC utama.
            // 2. Jika belum ada PIC, fallback ke kolaborator dengan izin 'edit' (bukan viewer/commenter), atau pembuat jika tidak ada editor.
            $ownerIds = [];
            if ($task->assignee_id) {
                $ownerIds = [$task->assignee_id];
            } else {
                $editorIds = $task->collaborators->pluck('id')->all();
                $ownerIds = !empty($editorIds) ? $editorIds : [$task->user_id];
            }

            $weight = (float) ($task->story_points ?? 1.0);
            if ($weight <= 0) {
                $weight = 1.0;
            }
            $revisions = (int) ($task->revision_count ?? 0);

            foreach ($ownerIds as $uid) {
                if (!$userIdSet->has($uid)) {
                    continue;
                }

                $b = &$buckets[$uid];
                $b['revision_count'] += $revisions;

                if ($task->status === 'completed') {
                    $effectiveDone = $task->submitted_at ?? $task->completed_at ?? $task->updated_at;
                    $b['completed_tasks']++;
                    $b['completed_weight'] += $weight;
                    $b['evaluated_tasks']++;
                    $b['max_possible_score'] += $weight;

                    if (!$task->due_date || ($effectiveDone && $effectiveDone->lte($task->due_date))) {
                        $b['on_time_tasks']++;
                        // Penalti ringan kualitas jika mengalami >= 2x revisi berulang
                        $multiplier = $revisions >= 2 ? 0.90 : 1.00;
                    } else {
                        $b['late_tasks']++;
                        $hoursLate = $task->due_date->diffInHours($effectiveDone);
                        $multiplier = $hoursLate <= 72 ? 0.65 : 0.40;
                    }

                    $b['actual_score'] += ($weight * $multiplier);
                } else {
                    // Tugas aktif (belum selesai & belum batal)
                    if ($task->review_status === 'pending_review') {
                        $b['pending_review']++;
                    }

                    $submittedOnTime = $task->review_status === 'pending_review'
                        && $task->submitted_at
                        && (!$task->due_date || $task->submitted_at->lte($task->due_date));

                    $isOverdue = $task->due_date && $task->due_date->lt($now) && !$submittedOnTime;

                    if ($isOverdue) {
                        $b['overdue_active']++;
                        $b['evaluated_tasks']++;
                        $b['max_possible_score'] += $weight;

                        $hoursOverdue = $task->due_date->diffInHours($now);
                        $penaltyMultiplier = $hoursOverdue <= 72 ? -0.50 : -1.00;
                        $b['actual_score'] += ($weight * $penaltyMultiplier);
                    } else {
                        // Tugas aktif yang masih on-track (atau sudah diajukan review tepat waktu) TIDAK memotong denominator KPI
                        $b['active_on_track']++;
                    }
                }
                unset($b);
            }
        }

        return $users->filter(function ($user) use ($buckets, $selectedUserId, $canViewAll) {
            // Tampilkan semua employee & semi_admin; untuk admin (misal Lead IT) tampilkan otomatis jika punya tugas terevaluasi / aktif
            if (!$canViewAll || $selectedUserId || $user->role !== 'admin') {
                return true;
            }
            $b = $buckets[$user->id];
            return $b['evaluated_tasks'] > 0 || $b['completed_tasks'] > 0 || $b['active_on_track'] > 0;
        })->map(function ($user) use ($buckets) {
            $b = $buckets[$user->id];
            $maxPossible = $b['max_possible_score'];
            $actual = $b['actual_score'];
            $evaluated = $b['evaluated_tasks'];

            $efficiencyScore = null;
            if ($evaluated > 0 && $maxPossible > 0) {
                $raw = ($actual / $maxPossible) * 100;
                $efficiencyScore = (int) round(max(0, min(100, $raw)));
            }

            $onTimeRate = $b['completed_tasks'] > 0
                ? (int) round(($b['on_time_tasks'] / $b['completed_tasks']) * 100)
                : null;

            return [
                'id' => $user->id,
                'name' => $user->name,
                'profile_photo_url' => $user->profile_photo_url,
                'jabatan' => $user->jabatan,
                'division' => $user->division,
                'efficiency_score' => $efficiencyScore,
                'on_time_rate' => $onTimeRate,
                'stats' => [
                    'actual_score' => round($actual, 2),
                    'max_possible_score' => round($maxPossible, 2),
                    'evaluated_tasks' => $evaluated,
                    'completed_tasks' => $b['completed_tasks'],
                    'completed_weight' => round($b['completed_weight'], 1),
                    'on_time_tasks' => $b['on_time_tasks'],
                    'late_tasks' => $b['late_tasks'],
                    'overdue_active' => $b['overdue_active'],
                    'active_on_track' => $b['active_on_track'],
                    'pending_review' => $b['pending_review'],
                    'revision_count' => $b['revision_count'],
                ],
            ];
        })->sort(function ($a, $b) {
            // Karyawan yang sudah punya tugas terevaluasi tampil di atas
            $aHas = $a['efficiency_score'] !== null ? 1 : 0;
            $bHas = $b['efficiency_score'] !== null ? 1 : 0;
            if ($aHas !== $bHas) {
                return $bHas <=> $aHas;
            }
            if (($a['efficiency_score'] ?? -1) !== ($b['efficiency_score'] ?? -1)) {
                return ($b['efficiency_score'] ?? -1) <=> ($a['efficiency_score'] ?? -1);
            }
            return ($b['stats']['completed_weight'] ?? 0) <=> ($a['stats']['completed_weight'] ?? 0);
        })->values();
    }
}
