<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\TaskResource;
use App\Http\Resources\Api\V1\TaskActivityResource;
use App\Models\AppNotification;
use App\Models\Project;
use App\Models\ProjectColumn;
use App\Models\Task;
use App\Models\TaskActivity;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use App\Jobs\SendTaskAssignedNotification;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Illuminate\Database\Eloquent\Builder;

class TaskController extends Controller
{
    use AuthorizesRequests;

    private function applyVisibilityScope(Builder $query, $user): void
    {
        if ($user->isAdmin()) {
            return;
        }

        if ($user->hasPermission('tasks.view_all') || $user->role === 'semi_admin') {
            $query->where(function (Builder $q) use ($user) {
                $q->where('user_id', $user->id)
                  ->orWhere('assignee_id', $user->id)
                  ->orWhereHas('collaborators', fn(Builder $subQ) => $subQ->where('users.id', $user->id))
                  ->orWhereHas('project.members', fn(Builder $subQ) => $subQ->where('users.id', $user->id))
                  ->orWhereHas('user', fn(Builder $subQ) => $subQ->whereIn('role', ['employee', 'semi_admin']));
            });
            return;
        }

        $query->where(function (Builder $q) use ($user) {
            $q->where('user_id', $user->id)
              ->orWhere('assignee_id', $user->id)
              ->orWhereHas('collaborators', fn(Builder $subQ) => $subQ->where('users.id', $user->id))
              ->orWhereHas('project.members', fn(Builder $subQ) => $subQ->where('users.id', $user->id));
        });
    }

    private function assertProjectAccess($user, ?int $projectId): void
    {
        if (!$projectId || $user->isAdmin()) {
            return;
        }

        $hasAccess = Project::where('id', $projectId)
            ->where(function ($q) use ($user) {
                $q->where('owner_id', $user->id)
                  ->orWhereHas('members', fn($m) => $m->where('users.id', $user->id));
            })
            ->exists();

        if (!$hasAccess) {
            abort(403, 'Anda bukan anggota proyek yang dipilih.');
        }
    }

    private function assertCanComplete(Task $task, $user): void
    {
        // 1. Cek wajib approval: PIC non-approver harus mengajukan review terlebih dahulu
        if ($task->requires_approval && !$user->can('approve', $task)) {
            throw ValidationException::withMessages([
                'status' => ['Tugas ini memerlukan persetujuan. Gunakan tombol "Ajukan Review" untuk mengumpulkan hasil kerja.'],
            ]);
        }

        // 2. Cek subtasks yang belum selesai
        if ($task->hasSubtasks()) {
            $hasIncompleteSubtasks = $task->children()
                ->whereNotIn('status', ['completed', 'cancelled'])
                ->exists();
            if ($hasIncompleteSubtasks) {
                throw ValidationException::withMessages([
                    'status' => ['Selesaikan semua subtask terlebih dahulu sebelum menandai tugas induk selesai.'],
                ]);
            }
        }

        // 3. Cek dependensi (Blocked by) yang belum selesai
        $openBlockers = $task->dependencies()
            ->whereNotIn('tasks.status', ['completed', 'cancelled'])
            ->pluck('tasks.title');

        if ($openBlockers->isNotEmpty()) {
            $titles = $openBlockers->take(2)->implode(', ');
            throw ValidationException::withMessages([
                'status' => ["Tugas ini masih menunggu tugas prasyarat selesai: {$titles}."],
            ]);
        }
    }

    private function applyCommonFilters(Builder $query, Request $request, $user): void
    {
        if ($request->boolean('archived')) {
            $query->whereNotNull('archived_at');
        } else {
            $query->whereNull('archived_at');
        }

        if ($request->filled('project_id') && $request->project_id !== 'all') {
            if ($request->project_id === 'none') {
                $query->whereNull('project_id');
            } else {
                $query->where('project_id', $request->project_id);
            }
        }

        if ($request->filled('priority') && $request->priority !== 'all') {
            $query->where('priority', $request->priority);
        }

        if ($request->filled('label_id') && $request->label_id !== 'all') {
            $query->whereHas('labels', fn(Builder $q) => $q->where('labels.id', $request->label_id));
        }

        if ($request->filled('division') && $request->division !== 'all') {
            $div = $request->division;
            $query->where(function (Builder $q) use ($div) {
                $q->whereHas('assignee', fn(Builder $u) => $u->where('division', $div))
                  ->orWhereHas('user', fn(Builder $u) => $u->where('division', $div));
            });
        }

        if ($request->filled('review_status') && $request->review_status !== 'all') {
            $query->where('review_status', $request->review_status);
        }

        if ($request->boolean('my_tasks')) {
            $query->where(function (Builder $q) use ($user) {
                $q->where('assignee_id', $user->id)
                  ->orWhere(function (Builder $sub) use ($user) {
                      $sub->whereNull('assignee_id')->where('user_id', $user->id);
                  });
            });
        }

        if ($request->boolean('overdue')) {
            $query->whereNotIn('status', ['completed', 'cancelled'])
                  ->whereNotNull('due_date')
                  ->where('due_date', '<', now());
        }

        $selectedUserId = $request->input('user_id');
        if (($user->hasPermission('tasks.view_all') || $user->hasAdminPrivileges()) && $selectedUserId && $selectedUserId !== 'all') {
            $query->where(function (Builder $q) use ($selectedUserId) {
                $q->where('assignee_id', $selectedUserId)
                  ->orWhere('user_id', $selectedUserId)
                  ->orWhereHas('collaborators', fn(Builder $subQ) => $subQ->where('users.id', $selectedUserId));
            });
        }
    }

    private function resolveProjectColumn(?int $projectId, ?int $columnId, string $status): array
    {
        if ($columnId) {
            $column = ProjectColumn::find($columnId);
            if ($column) {
                return [
                    'project_id' => $column->project_id,
                    'column_id' => $column->id,
                    'status' => $column->status_mapping,
                ];
            }
        }

        if ($projectId) {
            $column = ProjectColumn::where('project_id', $projectId)
                ->where('status_mapping', $status)
                ->orderBy('position')
                ->first();
            if (!$column) {
                $column = ProjectColumn::where('project_id', $projectId)->orderBy('position')->first();
            }
            return [
                'project_id' => $projectId,
                'column_id' => $column?->id,
                'status' => $status,
            ];
        }

        return [
            'project_id' => null,
            'column_id' => null,
            'status' => $status,
        ];
    }

    private function notifyUsers(Task $task, $actor, array $recipientIds, string $type, string $title, string $message): void
    {
        $now = now();
        $rows = [];
        foreach (array_unique($recipientIds) as $recipientId) {
            if (!$recipientId || (int) $recipientId === (int) $actor->id) {
                continue;
            }
            $rows[] = [
                'user_id' => (int) $recipientId,
                'actor_id' => (int) $actor->id,
                'type' => $type,
                'title' => $title,
                'message' => $message,
                'task_id' => $task->id,
                'project_id' => $task->project_id,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        if (!empty($rows)) {
            AppNotification::insert($rows);
        }
    }

    private function normalizeAppDateTime(?string $raw): ?Carbon
    {
        if (!$raw) {
            return null;
        }
        return Carbon::parse($raw)->timezone(config('app.timezone'));
    }

    private function detailRelations(): array
    {
        return [
            'user',
            'assignee',
            'submitter',
            'reviewer',
            'collaborators',
            'labels',
            'project',
            'column',
            'attachments.user:id,name',
            'parent',
            'dependencies:id,title,status,due_date',
            'dependents:id,title,status',
            'customFieldValues.customField',
            'children' => fn($q) => $q->with(['user', 'assignee', 'collaborators', 'labels']),
        ];
    }

    private function syncCustomFieldValues(Task $task, array $items): void
    {
        foreach ($items as $item) {
            if (empty($item['custom_field_id'])) {
                continue;
            }
            $fieldId = (int) $item['custom_field_id'];
            $val = isset($item['value']) ? trim((string) $item['value']) : '';
            if ($val === '') {
                $task->customFieldValues()->where('custom_field_id', $fieldId)->delete();
            } else {
                $task->customFieldValues()->updateOrCreate(
                    ['custom_field_id' => $fieldId],
                    ['value' => $val]
                );
            }
        }
    }

    /**
     * Jika tugas berulang selesai, otomatis buat jadwal tugas berikutnya secara idempoten.
     */
    private function spawnNextRecurrence(Task $task): ?Task
    {
        if (
            !$task->recurrence_type ||
            $task->recurrence_type === 'none' ||
            $task->recurrence_spawned_at !== null ||
            $task->parent_task_id !== null
        ) {
            return null;
        }

        $interval = max(1, (int) ($task->recurrence_interval ?? 1));
        $shift = function (?Carbon $date) use ($task, $interval): ?Carbon {
            if (!$date) return null;
            $copy = $date->copy();
            return match ($task->recurrence_type) {
                'daily' => $copy->addDays($interval),
                'weekly' => $copy->addWeeks($interval),
                'monthly' => $copy->addMonthsNoOverflow($interval),
                default => $copy,
            };
        };

        $baseDue = $task->due_date ?? now();
        $nextDue = $shift($baseDue);
        $nextStart = $task->start_date ? $shift($task->start_date) : null;

        return DB::transaction(function () use ($task, $interval, $shift, $nextDue, $nextStart) {
            // Kunci atomik agar klik ganda / request paralel tidak melahirkan 2 tugas berulang sekaligus
            $claimed = Task::where('id', $task->id)
                ->whereNull('recurrence_spawned_at')
                ->update(['recurrence_spawned_at' => now()]);

            if ($claimed === 0) {
                return null;
            }

            if ($task->recurrence_end_date && $nextDue && $nextDue->gt($task->recurrence_end_date->copy()->endOfDay())) {
                return null;
            }

            $task->loadMissing(['labels', 'collaborators', 'customFieldValues', 'children']);
            $resolved = $this->resolveProjectColumn($task->project_id, null, 'not_started');

            $nextTask = Task::create([
                'user_id' => $task->user_id,
                'project_id' => $resolved['project_id'],
                'column_id' => $resolved['column_id'],
                'assignee_id' => $task->assignee_id,
                'title' => $task->title,
                'description' => $task->description,
                'status' => 'not_started',
                'requires_approval' => $task->requires_approval,
                'review_status' => 'none',
                'priority' => $task->priority,
                'is_milestone' => $task->is_milestone,
                'recurrence_type' => $task->recurrence_type,
                'recurrence_interval' => $interval,
                'recurrence_end_date' => $task->recurrence_end_date,
                'recurrence_parent_id' => $task->recurrence_parent_id ?? $task->id,
                'start_date' => $nextStart,
                'due_date' => $nextDue,
                'story_points' => $task->story_points,
                'position' => 0,
            ]);

            if ($task->labels->isNotEmpty()) {
                $nextTask->labels()->sync($task->labels->pluck('id')->all());
            }
            $collabSync = $task->collaborators->mapWithKeys(fn($u) => [$u->id => ['permission' => $u->pivot->permission]])->all();
            if (!empty($collabSync)) {
                $nextTask->collaborators()->sync($collabSync);
            }
            foreach ($task->customFieldValues as $cfv) {
                $nextTask->customFieldValues()->create([
                    'custom_field_id' => $cfv->custom_field_id,
                    'value' => $cfv->value,
                ]);
            }
            foreach ($task->children as $idx => $child) {
                $clonedChild = Task::create([
                    'user_id' => $child->user_id,
                    'project_id' => $nextTask->project_id,
                    'parent_task_id' => $nextTask->id,
                    'assignee_id' => $child->assignee_id,
                    'title' => $child->title,
                    'description' => $child->description,
                    'status' => 'not_started',
                    'priority' => $child->priority,
                    'start_date' => $child->start_date ? $shift($child->start_date) : null,
                    'due_date' => $child->due_date ? $shift($child->due_date) : null,
                    'story_points' => $child->story_points,
                    'position' => $idx,
                ]);
                if (!empty($collabSync)) {
                    $clonedChild->collaborators()->sync($collabSync);
                }
            }

            TaskActivity::create([
                'task_id' => $nextTask->id,
                'user_id' => Auth::id() ?? $task->user_id,
                'description' => 'dibuat otomatis dari jadwal tugas berulang',
            ]);

            return $nextTask;
        });
    }

    public function index(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        // Jalur super-ringan khusus dropdown "Induk Tugas" di TaskForm (tanpa 9 relasi eager-load)
        if ($request->boolean('is_parent_candidate') && !$request->has('page')) {
            $candidateQuery = Task::select(['id', 'title', 'project_id', 'status'])
                ->whereNull('parent_task_id');
            $this->applyVisibilityScope($candidateQuery, $user);
            $this->applyCommonFilters($candidateQuery, $request, $user);

            return response()->json([
                'data' => $candidateQuery->orderBy('title')->limit(150)->get(),
            ]);
        }

        $query = Task::with([
            'user',
            'assignee',
            'collaborators',
            'labels',
            'project',
            'column',
            'parent',
            'dependencies:id,title,status,due_date',
            'children' => fn($q) => $q->with(['user', 'assignee', 'collaborators', 'labels']),
        ]);

        $this->applyVisibilityScope($query, $user);
        $this->applyCommonFilters($query, $request, $user);

        $selectedUserId = $request->input('user_id');
        $isFilteringByUser = ($user->hasPermission('tasks.view_all') || $user->hasAdminPrivileges()) && $selectedUserId && $selectedUserId !== 'all';

        if (!$isFilteringByUser) {
            $query->whereNull('parent_task_id');
        }

        if ($request->boolean('is_parent_candidate')) {
            $query->whereNull('parent_task_id');
            if (!$request->has('page')) {
                return TaskResource::collection($query->orderBy('title')->limit(100)->get());
            }
        }

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        if ($request->filled('search')) {
            $searchTerm = $request->search;
            $query->where(function (Builder $q) use ($searchTerm, $isFilteringByUser) {
                $q->where('title', 'like', '%' . $searchTerm . '%')
                  ->orWhere('description', 'like', '%' . $searchTerm . '%');

                if (!$isFilteringByUser) {
                    $q->orWhereHas('children', fn(Builder $subQ) => $subQ->where('title', 'like', '%' . $searchTerm . '%'));
                }
            });
        }

        $sortBy = $request->input('sort_by', 'newest');
        match ($sortBy) {
            'oldest' => $query->orderBy('created_at', 'asc'),
            'due_date_asc' => $query->orderByRaw('due_date IS NULL, due_date ASC'),
            'due_date_desc' => $query->orderByRaw('due_date IS NULL, due_date DESC'),
            'priority_desc' => $query->orderByRaw("FIELD(priority, 'high', 'medium', 'low')"),
            default => $query->orderBy('created_at', 'desc'),
        };

        $perPage = (int) $request->input('per_page', 15);
        return TaskResource::collection($query->paginate($perPage));
    }

    public function summary(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $tasksQuery = Task::query()->whereNull('parent_task_id')->whereNull('archived_at');
        $this->applyVisibilityScope($tasksQuery, $user);

        $now = Carbon::now();
        $createdThisMonth = (clone $tasksQuery)->whereYear('created_at', $now->year)->whereMonth('created_at', $now->month)->count();
        $completedThisMonth = (clone $tasksQuery)->where('status', 'completed')
            ->whereYear(DB::raw('COALESCE(completed_at, updated_at)'), $now->year)
            ->whereMonth(DB::raw('COALESCE(completed_at, updated_at)'), $now->month)
            ->count();
        $inProgress = (clone $tasksQuery)->where('status', 'in_progress')->count();
        $cancelled = (clone $tasksQuery)->where('status', 'cancelled')->count();

        $overdueQuery = Task::query()->whereNull('archived_at');
        $this->applyVisibilityScope($overdueQuery, $user);
        $overdue = $overdueQuery->whereNotIn('status', ['completed', 'cancelled'])
            ->whereNotNull('due_date')
            ->where('due_date', '<', $now)
            ->count();

        return response()->json([
            'created_this_month' => $createdThisMonth,
            'completed_this_month' => $completedThisMonth,
            'in_progress' => $inProgress,
            'cancelled' => $cancelled,
            'overdue' => $overdue,
        ]);
    }

    public function store(Request $request)
    {
        $this->authorize('create', Task::class);

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string|max:20000',
            'status' => ['sometimes', 'required', Rule::in(['not_started', 'in_progress', 'completed', 'cancelled'])],
            'requires_approval' => 'sometimes|boolean',
            'start_date' => 'nullable|date',
            'due_date' => 'nullable|date|after_or_equal:start_date',
            'priority' => ['sometimes', 'required', Rule::in(['low', 'medium', 'high'])],
            'is_milestone' => 'sometimes|boolean',
            'recurrence_type' => ['sometimes', Rule::in(['none', 'daily', 'weekly', 'monthly'])],
            'recurrence_interval' => 'sometimes|integer|min:1|max:365',
            'recurrence_end_date' => 'nullable|date',
            'project_id' => 'nullable|integer|exists:projects,id',
            'column_id' => 'nullable|integer|exists:project_columns,id',
            'assignee_id' => 'nullable|integer|exists:users,id',
            'parent_task_id' => [
                'nullable', 'integer', 'exists:tasks,id',
                function ($attribute, $value, $fail) {
                    if ($value) {
                        $parentTask = Task::find($value);
                        if ($parentTask && $parentTask->parent_task_id) {
                            $fail('Subtask tidak dapat dijadikan induk tugas.');
                        }
                    }
                },
            ],
            'story_points' => 'nullable|numeric|min:0|max:100',
            'label_ids' => 'sometimes|array',
            'label_ids.*' => 'integer|exists:labels,id',
            'custom_field_values' => 'sometimes|array',
            'custom_field_values.*.custom_field_id' => 'required|integer|exists:project_custom_fields,id',
            'custom_field_values.*.value' => 'nullable|string|max:500',
            'collaborators' => 'sometimes|array',
            'collaborators.*.user_id' => 'required|exists:users,id',
            'collaborators.*.permission' => ['required', Rule::in(['edit', 'view', 'comment'])],
            'initial_subtasks' => 'sometimes|array|max:30',
            'initial_subtasks.*.title' => 'required|string|max:255',
            'initial_subtasks.*.assignee_id' => 'nullable|integer|exists:users,id',
            'initial_subtasks.*.due_date' => 'nullable|date',
            'dependency_ids' => 'sometimes|array|max:20',
            'dependency_ids.*' => 'integer|exists:tasks,id',
        ]);

        /** @var \App\Models\User $user */
        $user = Auth::user();

        if (!empty($validated['parent_task_id'])) {
            $parentTask = Task::findOrFail($validated['parent_task_id']);
            $this->authorize('update', $parentTask);
            if (empty($validated['project_id'])) {
                $validated['project_id'] = $parentTask->project_id;
            }
        }

        $status = $validated['status'] ?? 'not_started';
        // Selesaikan column_id dulu agar validasi akses proyek memeriksa project_id final (cegah bypass lintas proyek)
        $resolved = $this->resolveProjectColumn(
            $validated['project_id'] ?? null,
            $validated['column_id'] ?? null,
            $status
        );
        $this->assertProjectAccess($user, $resolved['project_id']);

        $requiresApproval = (bool) ($validated['requires_approval'] ?? false);
        if ($requiresApproval && $resolved['status'] === 'completed') {
            throw ValidationException::withMessages([
                'status' => ['Tugas dengan wajib persetujuan tidak dapat langsung dibuat dalam status Selesai.'],
            ]);
        }

        $normalizedStart = $this->normalizeAppDateTime($validated['start_date'] ?? null);
        $normalizedDue = $this->normalizeAppDateTime($validated['due_date'] ?? null);

        $task = DB::transaction(function () use ($user, $validated, $resolved, $requiresApproval, $normalizedStart, $normalizedDue) {
            $maxPosition = Task::where('status', $resolved['status'])
                ->when($resolved['column_id'], fn($q) => $q->where('column_id', $resolved['column_id']))
                ->when(!$resolved['column_id'] && $resolved['project_id'], fn($q) => $q->where('project_id', $resolved['project_id']))
                ->max('position') ?? -1;

            $task = $user->createdTasks()->create([
                'title' => $validated['title'],
                'description' => $validated['description'] ?? null,
                'status' => $resolved['status'],
                'requires_approval' => $requiresApproval,
                'review_status' => 'none',
                'priority' => $validated['priority'] ?? 'medium',
                'is_milestone' => (bool) ($validated['is_milestone'] ?? false),
                'recurrence_type' => $validated['recurrence_type'] ?? 'none',
                'recurrence_interval' => (int) ($validated['recurrence_interval'] ?? 1),
                'recurrence_end_date' => $validated['recurrence_end_date'] ?? null,
                'start_date' => $normalizedStart,
                'due_date' => $normalizedDue,
                'parent_task_id' => $validated['parent_task_id'] ?? null,
                'story_points' => $validated['story_points'] ?? null,
                'project_id' => $resolved['project_id'],
                'column_id' => $resolved['column_id'],
                'assignee_id' => $validated['assignee_id'] ?? null,
                'position' => $maxPosition + 1,
            ]);

            if (isset($validated['label_ids'])) {
                $task->labels()->sync($validated['label_ids']);
            }
            if (isset($validated['custom_field_values'])) {
                $this->syncCustomFieldValues($task, $validated['custom_field_values']);
            }

            $collaboratorsData = collect($validated['collaborators'] ?? [])->keyBy('user_id');
            $collaboratorsData[$user->id] = ['user_id' => $user->id, 'permission' => 'edit'];
            if ($task->assignee_id) {
                $collaboratorsData[$task->assignee_id] = ['user_id' => $task->assignee_id, 'permission' => 'edit'];
            }
            $syncData = $collaboratorsData->mapWithKeys(fn($item) => [$item['user_id'] => ['permission' => $item['permission']]])->all();
            $task->collaborators()->sync($syncData);

            // Buat Subtask / Checklist awal secara atomik dalam 1 transaksi (jika bukan subtask)
            if (!$task->parent_task_id && !empty($validated['initial_subtasks'])) {
                foreach ($validated['initial_subtasks'] as $idx => $subItem) {
                    $subTitle = trim((string) ($subItem['title'] ?? ''));
                    if ($subTitle === '') {
                        continue;
                    }
                    $subAssigneeId = !empty($subItem['assignee_id']) ? (int) $subItem['assignee_id'] : $task->assignee_id;
                    $subTask = $user->createdTasks()->create([
                        'title' => $subTitle,
                        'status' => 'not_started',
                        'priority' => $task->priority,
                        'project_id' => $task->project_id,
                        'parent_task_id' => $task->id,
                        'assignee_id' => $subAssigneeId,
                        'due_date' => $this->normalizeAppDateTime($subItem['due_date'] ?? null),
                        'position' => $idx,
                    ]);
                    $subCollab = [$user->id => ['permission' => 'edit']];
                    if ($subAssigneeId) {
                        $subCollab[$subAssigneeId] = ['permission' => 'edit'];
                    }
                    $subTask->collaborators()->sync($subCollab);
                }
            }

            // Hubungkan Tugas Prasyarat (Dependencies) langsung saat pembuatan dengan validasi hak view
            if (!empty($validated['dependency_ids'])) {
                $depIds = array_values(array_unique(array_map('intval', $validated['dependency_ids'])));
                $depTasks = Task::whereIn('id', $depIds)->get();
                $allowedDepIds = [];
                foreach ($depTasks as $depTask) {
                    if ($depTask->id === $task->id) {
                        continue;
                    }
                    $this->authorize('view', $depTask);
                    $allowedDepIds[] = $depTask->id;
                }
                if (!empty($allowedDepIds)) {
                    $task->dependencies()->syncWithoutDetaching($allowedDepIds);
                }
            }

            if ($task->assignee_id) {
                $this->notifyUsers(
                    $task,
                    $user,
                    [$task->assignee_id],
                    'task_assigned',
                    'Ditunjuk Sebagai PIC Tugas',
                    "{$user->name} menunjuk Anda sebagai PIC untuk tugas \"{$task->title}\"."
                );
            }

            $otherIds = $collaboratorsData->keys()->reject(fn($id) => $id == $user->id || $id == $task->assignee_id)->all();
            $this->notifyUsers(
                $task,
                $user,
                $otherIds,
                'task_assigned',
                'Ditambahkan ke Tugas',
                "{$user->name} menambahkan Anda pada tugas \"{$task->title}\"."
            );

            DB::afterCommit(fn() => SendTaskAssignedNotification::dispatch($task->id));

            return $task;
        });

        return new TaskResource($task->load($this->detailRelations()));
    }

    public function show(Task $task)
    {
        $this->authorize('view', $task);
        return new TaskResource($task->load($this->detailRelations()));
    }

    public function update(Request $request, Task $task)
    {
        $this->authorize('update', $task);

        /** @var \App\Models\User $actor */
        $actor = Auth::user();

        // Optimistic Locking: deteksi konflik edit bersamaan
        if ($request->filled('expected_updated_at')) {
            $expected = Carbon::parse($request->input('expected_updated_at'));
            if ($task->updated_at && $task->updated_at->gt($expected->addSeconds(1))) {
                return response()->json([
                    'message' => 'Tugas ini baru saja diperbarui oleh anggota tim lain. Muat ulang panel untuk melihat versi terbaru.',
                    'conflict' => true,
                    'latest_task' => new TaskResource($task->fresh()->load($this->detailRelations())),
                ], 409);
            }
        }

        $validated = $request->validate([
            'title' => 'sometimes|required|string|max:255',
            'description' => 'nullable|string',
            'status' => ['sometimes', 'required', Rule::in(['not_started', 'in_progress', 'completed', 'cancelled'])],
            'requires_approval' => 'sometimes|boolean',
            'start_date' => 'nullable|date',
            'due_date' => 'nullable|date',
            'priority' => ['sometimes', 'required', Rule::in(['low', 'medium', 'high'])],
            'is_milestone' => 'sometimes|boolean',
            'recurrence_type' => ['sometimes', Rule::in(['none', 'daily', 'weekly', 'monthly'])],
            'recurrence_interval' => 'sometimes|integer|min:1|max:365',
            'recurrence_end_date' => 'nullable|date',
            'project_id' => 'nullable|integer|exists:projects,id',
            'column_id' => 'nullable|integer|exists:project_columns,id',
            'assignee_id' => 'nullable|integer|exists:users,id',
            'position' => 'sometimes|integer|min:0',
            'parent_task_id' => [
                'nullable', 'integer', 'exists:tasks,id', Rule::notIn([$task->id]),
                function ($attribute, $value, $fail) use ($task) {
                    if ($value) {
                        $parentTask = Task::find($value);
                        if ($parentTask && $parentTask->parent_task_id) {
                            $fail('Subtask tidak dapat dijadikan induk tugas.');
                        }
                        $current = $parentTask;
                        while ($current) {
                            if ($current->parent_task_id === $task->id) {
                                $fail('Tidak dapat menetapkan anak tugas sebagai induk.');
                                break;
                            }
                            $current = $current->parent;
                        }
                    }
                },
            ],
            'story_points' => 'nullable|numeric|min:0|max:100',
            'label_ids' => 'sometimes|array',
            'label_ids.*' => 'integer|exists:labels,id',
            'custom_field_values' => 'sometimes|array',
            'custom_field_values.*.custom_field_id' => 'required|integer|exists:project_custom_fields,id',
            'custom_field_values.*.value' => 'nullable|string|max:500',
            'collaborators' => 'sometimes|array',
            'collaborators.*.user_id' => 'required|exists:users,id',
            'collaborators.*.permission' => ['required', Rule::in(['edit', 'view', 'comment'])],
            'update_message' => 'nullable|string|max:1000',
        ]);

        // Validasi konsistensi tanggal mulai <= tenggat (mendukung partial update)
        $effectiveStart = array_key_exists('start_date', $validated)
            ? $this->normalizeAppDateTime($validated['start_date'])
            : $task->start_date;
        $effectiveDue = array_key_exists('due_date', $validated)
            ? $this->normalizeAppDateTime($validated['due_date'])
            : $task->due_date;

        if ($effectiveStart && $effectiveDue && $effectiveDue->lt($effectiveStart)) {
            throw ValidationException::withMessages([
                'due_date' => ['Tanggal tenggat tidak boleh lebih awal dari tanggal mulai.'],
            ]);
        }

        // Guard anti-manipulasi KPI: hanya Creator / Admin / Project Admin / Semi-Admin yang boleh mengubah jadwal & bobot tugas
        $scheduleFields = ['due_date', 'start_date', 'story_points', 'requires_approval'];
        $attemptedScheduleChange = false;
        foreach ($scheduleFields as $field) {
            if (!array_key_exists($field, $validated)) {
                continue;
            }
            $currentVal = $task->$field;
            $incomingVal = $validated[$field];
            if ($field === 'due_date' || $field === 'start_date') {
                $curStr = $currentVal ? $currentVal->copy()->timezone(config('app.timezone'))->format('Y-m-d H:i') : null;
                $incStr = $incomingVal ? $this->normalizeAppDateTime($incomingVal)?->format('Y-m-d H:i') : null;
                if ($curStr !== $incStr) $attemptedScheduleChange = true;
            } elseif ($field === 'story_points') {
                if ((float) ($currentVal ?? -1) !== (float) ($incomingVal ?? -1)) $attemptedScheduleChange = true;
            } elseif ((bool) $currentVal !== (bool) $incomingVal) {
                $attemptedScheduleChange = true;
            }
        }

        if ($attemptedScheduleChange && !$actor->can('manageSchedule', $task)) {
            abort(403, 'Hanya pembuat tugas, admin proyek, atau atasan yang diperbolehkan mengubah tenggat dan bobot tugas.');
        }

        $targetProjectId = array_key_exists('project_id', $validated) ? $validated['project_id'] : $task->project_id;
        $targetColumnId = array_key_exists('column_id', $validated) ? $validated['column_id'] : $task->column_id;
        $targetStatus = $validated['status'] ?? $task->status;

        if (array_key_exists('column_id', $validated) && $validated['column_id']) {
            $col = ProjectColumn::find($validated['column_id']);
            if ($col) {
                $targetProjectId = $col->project_id;
                $targetStatus = $col->status_mapping;
            }
        } elseif (array_key_exists('status', $validated) || array_key_exists('project_id', $validated)) {
            $resolved = $this->resolveProjectColumn($targetProjectId, null, $targetStatus);
            $targetProjectId = $resolved['project_id'];
            $targetColumnId = $resolved['column_id'];
            $targetStatus = $resolved['status'];
        }

        // Validasi akses proyek pada targetProjectId FINAL (setelah resolusi column_id)
        if ((int) ($targetProjectId ?? 0) !== (int) ($task->project_id ?? 0)) {
            $this->assertProjectAccess($actor, $targetProjectId ? (int) $targetProjectId : null);
        }

        if ($targetStatus === 'completed' && $task->status !== 'completed') {
            $this->assertCanComplete($task, $actor);
        }

        $wasCompleted = $task->status === 'completed';
        $oldAssigneeId = $task->assignee_id;

        $updatePayload = collect($validated)->except(['collaborators', 'label_ids', 'custom_field_values', 'update_message'])->toArray();
        if (array_key_exists('start_date', $validated)) {
            $updatePayload['start_date'] = $effectiveStart;
        }
        if (array_key_exists('due_date', $validated)) {
            $updatePayload['due_date'] = $effectiveDue;
        }
        $updatePayload['project_id'] = $targetProjectId;
        $updatePayload['column_id'] = $targetColumnId;
        $updatePayload['status'] = $targetStatus;

        DB::transaction(function () use ($request, $task, $actor, $validated, $updatePayload, $oldAssigneeId) {
            $task->update($updatePayload);

            if (array_key_exists('label_ids', $validated)) {
                $task->labels()->sync($validated['label_ids']);
            }
            if (array_key_exists('custom_field_values', $validated)) {
                $this->syncCustomFieldValues($task, $validated['custom_field_values']);
            }

            if ($task->assignee_id && $task->assignee_id !== $oldAssigneeId) {
                $this->notifyUsers(
                    $task,
                    $actor,
                    [$task->assignee_id],
                    'task_assigned',
                    'Ditunjuk Sebagai PIC Tugas',
                    "{$actor->name} menunjuk Anda sebagai PIC untuk tugas \"{$task->title}\"."
                );
                $task->collaborators()->syncWithoutDetaching([$task->assignee_id => ['permission' => 'edit']]);
            }

            if ($request->has('collaborators')) {
                $owner = $task->user;
                $collaboratorsData = collect($validated['collaborators'])->keyBy('user_id');
                if ($owner) {
                    $collaboratorsData[$owner->id] = ['user_id' => $owner->id, 'permission' => 'edit'];
                }
                if ($task->assignee_id) {
                    $collaboratorsData[$task->assignee_id] = ['user_id' => $task->assignee_id, 'permission' => 'edit'];
                }
                $syncData = $collaboratorsData->mapWithKeys(fn($item) => [$item['user_id'] => ['permission' => $item['permission']]])->all();

                $syncResult = $task->collaborators()->sync($syncData);
                $newlyAddedIds = $syncResult['attached'];
                if (!empty($newlyAddedIds)) {
                    $this->notifyUsers(
                        $task,
                        $actor,
                        $newlyAddedIds,
                        'task_assigned',
                        'Ditambahkan ke Tugas',
                        "{$actor->name} menambahkan Anda pada tugas \"{$task->title}\"."
                    );
                    DB::afterCommit(fn() => SendTaskAssignedNotification::dispatch($task->id, $newlyAddedIds));
                }
            }

            if ($request->filled('update_message')) {
                TaskActivity::create([
                    'task_id' => $task->id,
                    'user_id' => $actor->id,
                    'description' => "memberikan pembaruan: \"{$request->update_message}\"",
                ]);
            }
        });

        if (!$wasCompleted && $targetStatus === 'completed') {
            $this->spawnNextRecurrence($task->fresh());
        }

        return new TaskResource($task->fresh()->load($this->detailRelations()));
    }

    /**
     * Alur Pengumpulan Kerja: PIC mengajukan hasil kerja untuk di-review.
     */
    public function submitReview(Request $request, Task $task)
    {
        $this->authorize('update', $task);

        $validated = $request->validate([
            'note' => 'nullable|string|max:1000',
        ]);

        // Pastikan subtask & prasyarat sudah selesai sebelum mengajukan review
        if ($task->hasSubtasks()) {
            $hasIncomplete = $task->children()->whereNotIn('status', ['completed', 'cancelled'])->exists();
            if ($hasIncomplete) {
                throw ValidationException::withMessages([
                    'status' => ['Selesaikan semua subtask sebelum mengajukan review.'],
                ]);
            }
        }

        $openBlockers = $task->dependencies()->whereNotIn('tasks.status', ['completed', 'cancelled'])->pluck('tasks.title');
        if ($openBlockers->isNotEmpty()) {
            throw ValidationException::withMessages([
                'status' => ['Selesaikan tugas prasyarat terlebih dahulu sebelum mengajukan review: ' . $openBlockers->take(2)->implode(', ')],
            ]);
        }

        /** @var \App\Models\User $actor */
        $actor = Auth::user();

        $task->update([
            'status' => 'in_progress',
            'review_status' => 'pending_review',
            'submitted_at' => now(),
            'submitted_by' => $actor->id,
            'review_note' => $validated['note'] ?? null,
        ]);

        $noteSuffix = !empty($validated['note']) ? " dengan catatan: \"{$validated['note']}\"" : '';
        TaskActivity::create([
            'task_id' => $task->id,
            'user_id' => $actor->id,
            'description' => "mengumpulkan hasil kerja untuk ditinjau{$noteSuffix}",
        ]);

        // Notifikasi pembuat tugas & owner proyek
        $approverIds = array_filter([$task->user_id, $task->project?->owner_id]);
        $this->notifyUsers(
            $task,
            $actor,
            $approverIds,
            'review_requested',
            'Pengajuan Review Tugas',
            "{$actor->name} mengumpulkan tugas \"{$task->title}\" untuk ditinjau."
        );

        return new TaskResource($task->fresh()->load($this->detailRelations()));
    }

    /**
     * Alur Persetujuan / Revisi: Pembuat tugas, Admin, atau Admin Proyek menyetujui atau meminta revisi.
     */
    public function review(Request $request, Task $task)
    {
        $this->authorize('approve', $task);

        $validated = $request->validate([
            'action' => ['required', Rule::in(['approve', 'request_changes'])],
            'note' => 'nullable|string|max:1000',
        ]);

        /** @var \App\Models\User $actor */
        $actor = Auth::user();

        if ($validated['action'] === 'approve') {
            $resolved = $this->resolveProjectColumn($task->project_id, null, 'completed');
            $task->update([
                'status' => 'completed',
                'column_id' => $resolved['column_id'],
                'review_status' => 'approved',
                'reviewed_by' => $actor->id,
                'reviewed_at' => now(),
                'review_note' => $validated['note'] ?? null,
                // Pertahankan waktu pengumpulan aktual jika PIC sudah submit tepat waktu
                'completed_at' => $task->submitted_at ?? now(),
            ]);

            TaskActivity::create([
                'task_id' => $task->id,
                'user_id' => $actor->id,
                'description' => 'menyetujui hasil kerja dan menandai tugas selesai',
            ]);

            $recipientIds = array_filter([$task->assignee_id, $task->submitted_by]);
            $this->notifyUsers(
                $task,
                $actor,
                $recipientIds,
                'task_completed',
                'Tugas Disetujui',
                "{$actor->name} menyetujui hasil kerja Anda pada tugas \"{$task->title}\"."
            );

            $this->spawnNextRecurrence($task->fresh());
        } else {
            if (empty(trim((string) ($validated['note'] ?? '')))) {
                throw ValidationException::withMessages([
                    'note' => ['Tuliskan catatan revisi agar PIC mengetahui bagian yang perlu diperbaiki.'],
                ]);
            }

            $resolved = $this->resolveProjectColumn($task->project_id, null, 'in_progress');
            $task->update([
                'status' => 'in_progress',
                'column_id' => $resolved['column_id'],
                'review_status' => 'changes_requested',
                'reviewed_by' => $actor->id,
                'reviewed_at' => now(),
                'review_note' => $validated['note'],
                'revision_count' => ($task->revision_count ?? 0) + 1,
                'completed_at' => null,
            ]);

            TaskActivity::create([
                'task_id' => $task->id,
                'user_id' => $actor->id,
                'description' => "meminta revisi: \"{$validated['note']}\"",
            ]);

            $recipientIds = array_filter([$task->assignee_id, $task->submitted_by]);
            $this->notifyUsers(
                $task,
                $actor,
                $recipientIds,
                'revision_requested',
                'Permintaan Revisi Tugas',
                "{$actor->name} meminta revisi pada tugas \"{$task->title}\": {$validated['note']}"
            );
        }

        return new TaskResource($task->fresh()->load($this->detailRelations()));
    }

    /**
     * Tambah dependensi tugas (Blocked by / Prasyarat).
     */
    public function addDependency(Request $request, Task $task)
    {
        $this->authorize('update', $task);

        $validated = $request->validate([
            'depends_on_task_id' => ['required', 'integer', 'exists:tasks,id', Rule::notIn([$task->id])],
        ]);

        $blockerId = (int) $validated['depends_on_task_id'];
        $blocker = Task::findOrFail($blockerId);
        $this->authorize('view', $blocker);

        // Cegah circular dependency (A -> B -> A)
        $visited = [$task->id];
        $queue = [$blockerId];
        while (!empty($queue)) {
            $curr = array_shift($queue);
            $nextIds = DB::table('task_dependencies')->where('task_id', $curr)->pluck('depends_on_task_id')->all();
            foreach ($nextIds as $nid) {
                if ((int) $nid === $task->id) {
                    throw ValidationException::withMessages([
                        'depends_on_task_id' => ['Dependensi melingkar tidak diperbolehkan.'],
                    ]);
                }
                if (!in_array((int) $nid, $visited, true)) {
                    $visited[] = (int) $nid;
                    $queue[] = (int) $nid;
                }
            }
        }

        $task->dependencies()->syncWithoutDetaching([$blockerId]);
        TaskActivity::create([
            'task_id' => $task->id,
            'user_id' => Auth::id(),
            'description' => "menambahkan prasyarat tugas: '{$blocker->title}'",
        ]);

        return new TaskResource($task->fresh()->load($this->detailRelations()));
    }

    public function removeDependency(Task $task, Task $dependency)
    {
        $this->authorize('update', $task);
        $task->dependencies()->detach($dependency->id);
        return new TaskResource($task->fresh()->load($this->detailRelations()));
    }

    public function toggleStatus(Task $task)
    {
        $this->authorize('update', $task);
        $actor = Auth::user();

        $newStatus = $task->status === 'completed' ? 'not_started' : 'completed';

        if ($newStatus === 'completed') {
            $this->assertCanComplete($task, $actor);
        }

        $resolved = $this->resolveProjectColumn($task->project_id, null, $newStatus);
        $task->update([
            'status' => $newStatus,
            'column_id' => $resolved['column_id'],
            'review_status' => $newStatus === 'completed' ? ($task->review_status === 'pending_review' ? 'approved' : $task->review_status) : 'none',
        ]);

        if ($newStatus === 'completed') {
            $this->spawnNextRecurrence($task->fresh());
        }

        return new TaskResource($task->fresh()->load($this->detailRelations()));
    }

    /**
     * Duplikat tugas beserta subtask, label, kolaborator, dan custom field values.
     */
    public function duplicate(Task $task)
    {
        $this->authorize('view', $task);
        $this->authorize('create', Task::class);

        /** @var \App\Models\User $actor */
        $actor = Auth::user();
        $this->assertProjectAccess($actor, $task->project_id);

        $task->load(['labels', 'collaborators', 'customFieldValues', 'children']);
        $resolved = $this->resolveProjectColumn($task->project_id, null, 'not_started');

        $cloned = DB::transaction(function () use ($task, $actor, $resolved) {
            $copy = Task::create([
                'user_id' => $actor->id,
                'project_id' => $resolved['project_id'],
                'column_id' => $resolved['column_id'],
                'assignee_id' => $task->assignee_id,
                'parent_task_id' => $task->parent_task_id,
                'title' => Str::limit('Salinan - ' . $task->title, 255, ''),
                'description' => $task->description,
                'status' => 'not_started',
                'requires_approval' => $task->requires_approval,
                'review_status' => 'none',
                'priority' => $task->priority,
                'is_milestone' => $task->is_milestone,
                'recurrence_type' => $task->recurrence_type ?? 'none',
                'recurrence_interval' => $task->recurrence_interval ?? 1,
                'recurrence_end_date' => $task->recurrence_end_date,
                'start_date' => $task->start_date,
                'due_date' => $task->due_date,
                'story_points' => $task->story_points,
                'position' => 0,
            ]);

            if ($task->labels->isNotEmpty()) {
                $copy->labels()->sync($task->labels->pluck('id')->all());
            }

            $collabSync = $task->collaborators->mapWithKeys(fn($u) => [$u->id => ['permission' => $u->pivot->permission]])->all();
            $collabSync[$actor->id] = ['permission' => 'edit'];
            $copy->collaborators()->sync($collabSync);

            foreach ($task->customFieldValues as $cfv) {
                $copy->customFieldValues()->create([
                    'custom_field_id' => $cfv->custom_field_id,
                    'value' => $cfv->value,
                ]);
            }

            foreach ($task->children as $idx => $child) {
                $childCopy = Task::create([
                    'user_id' => $actor->id,
                    'project_id' => $copy->project_id,
                    'parent_task_id' => $copy->id,
                    'assignee_id' => $child->assignee_id,
                    'title' => $child->title,
                    'description' => $child->description,
                    'status' => 'not_started',
                    'priority' => $child->priority,
                    'story_points' => $child->story_points,
                    'position' => $idx,
                ]);
                $childCopy->collaborators()->sync($collabSync);
            }

            TaskActivity::create([
                'task_id' => $copy->id,
                'user_id' => $actor->id,
                'description' => "menduplikat tugas dari '{$task->title}'",
            ]);

            return $copy;
        });

        return new TaskResource($cloned->load($this->detailRelations()));
    }

    /**
     * Aksi Massal (Bulk Actions) dari tampilan Daftar.
     */
    public function bulkAction(Request $request)
    {
        $validated = $request->validate([
            'task_ids' => 'required|array|min:1|max:100',
            'task_ids.*' => 'integer|exists:tasks,id',
            'action' => ['required', Rule::in(['update_status', 'update_priority', 'assign', 'move_project', 'archive', 'delete'])],
            'status' => ['nullable', Rule::in(['not_started', 'in_progress', 'completed', 'cancelled'])],
            'priority' => ['nullable', Rule::in(['low', 'medium', 'high'])],
            'assignee_id' => 'nullable|integer|exists:users,id',
            'project_id' => 'nullable|integer|exists:projects,id',
        ]);

        /** @var \App\Models\User $actor */
        $actor = Auth::user();

        if ($validated['action'] === 'move_project' && !empty($validated['project_id'])) {
            $this->assertProjectAccess($actor, (int) $validated['project_id']);
        }

        $tasks = Task::whereIn('id', $validated['task_ids'])->get();
        $updated = 0;
        $skipped = 0;

        foreach ($tasks as $task) {
            $ability = $validated['action'] === 'delete' ? 'delete' : 'update';
            if (!$actor->can($ability, $task)) {
                $skipped++;
                continue;
            }

            try {
                switch ($validated['action']) {
                    case 'update_status':
                        $newStatus = $validated['status'] ?? 'in_progress';
                        if ($newStatus === 'completed' && $task->status !== 'completed') {
                            $this->assertCanComplete($task, $actor);
                        }
                        $resolved = $this->resolveProjectColumn($task->project_id, null, $newStatus);
                        $wasDone = $task->status === 'completed';
                        $task->update([
                            'status' => $newStatus,
                            'column_id' => $resolved['column_id'],
                        ]);
                        if (!$wasDone && $newStatus === 'completed') {
                            $this->spawnNextRecurrence($task->fresh());
                        }
                        break;

                    case 'update_priority':
                        $task->update(['priority' => $validated['priority'] ?? 'medium']);
                        break;

                    case 'assign':
                        $assigneeId = $validated['assignee_id'] ?? null;
                        $task->update(['assignee_id' => $assigneeId]);
                        if ($assigneeId) {
                            $task->collaborators()->syncWithoutDetaching([$assigneeId => ['permission' => 'edit']]);
                        }
                        break;

                    case 'move_project':
                        $targetProjectId = $validated['project_id'] ?? null;
                        $resolved = $this->resolveProjectColumn($targetProjectId, null, $task->status);
                        $task->update([
                            'project_id' => $resolved['project_id'],
                            'column_id' => $resolved['column_id'],
                        ]);
                        break;

                    case 'archive':
                        $task->update(['archived_at' => now()]);
                        break;

                    case 'delete':
                        $task->children()->delete();
                        $task->delete();
                        break;
                }
                $updated++;
            } catch (ValidationException $e) {
                $skipped++;
            }
        }

        return response()->json([
            'message' => "{$updated} tugas berhasil diperbarui" . ($skipped > 0 ? " ({$skipped} dilewati karena syarat/izin)." : '.'),
            'updated_count' => $updated,
            'skipped_count' => $skipped,
        ]);
    }

    public function reorder(Request $request)
    {
        $validated = $request->validate([
            'task_id' => 'required|integer|exists:tasks,id',
            'status' => ['nullable', Rule::in(['not_started', 'in_progress', 'completed', 'cancelled'])],
            'column_id' => 'nullable|integer|exists:project_columns,id',
            'ordered_ids' => 'required|array',
            'ordered_ids.*' => 'integer|exists:tasks,id',
        ]);

        $movedTask = Task::findOrFail($validated['task_id']);
        $this->authorize('update', $movedTask);
        $actor = Auth::user();

        $targetStatus = $validated['status'] ?? $movedTask->status;
        $targetColumnId = $validated['column_id'] ?? $movedTask->column_id;

        if (!empty($validated['column_id'])) {
            $col = ProjectColumn::findOrFail($validated['column_id']);
            if ($movedTask->project_id && (int) $col->project_id !== (int) $movedTask->project_id) {
                abort(403, 'Kolom tujuan bukan bagian dari proyek tugas ini.');
            }
            $this->assertProjectAccess($actor, (int) $col->project_id);
            $targetStatus = $col->status_mapping;
            $targetColumnId = $col->id;
        } elseif (!empty($validated['status']) && $movedTask->project_id) {
            $resolved = $this->resolveProjectColumn($movedTask->project_id, null, $validated['status']);
            $targetColumnId = $resolved['column_id'];
        }

        if ($targetStatus === 'completed' && $movedTask->status !== 'completed') {
            $this->assertCanComplete($movedTask, $actor);
        }

        $wasCompleted = $movedTask->status === 'completed';
        $orderedTasks = Task::whereIn('id', $validated['ordered_ids'])->get()->keyBy('id');

        DB::transaction(function () use ($movedTask, $targetStatus, $targetColumnId, $validated, $orderedTasks, $actor) {
            $movedTask->update([
                'status' => $targetStatus,
                'column_id' => $targetColumnId,
            ]);

            foreach ($validated['ordered_ids'] as $index => $taskId) {
                $targetTask = $orderedTasks->get((int) $taskId);
                if (!$targetTask) {
                    continue;
                }
                // Cegah IDOR reordering lintas proyek atau pada tugas tanpa hak update
                if ((int) ($targetTask->project_id ?? 0) !== (int) ($movedTask->project_id ?? 0)) {
                    continue;
                }
                if (!$actor->can('update', $targetTask)) {
                    continue;
                }
                Task::where('id', $targetTask->id)->update(['position' => $index]);
            }
        });

        if (!$wasCompleted && $targetStatus === 'completed') {
            $this->spawnNextRecurrence($movedTask->fresh());
        }

        return response()->json([
            'message' => 'Urutan papan berhasil disimpan.',
            'task' => new TaskResource($movedTask->fresh()->load($this->detailRelations())),
        ]);
    }

    public function archive(Task $task)
    {
        $this->authorize('update', $task);
        $task->update(['archived_at' => now()]);
        TaskActivity::create([
            'task_id' => $task->id,
            'user_id' => Auth::id(),
            'description' => 'mengarsipkan tugas ini',
        ]);

        return new TaskResource($task->fresh());
    }

    public function unarchive(Task $task)
    {
        $this->authorize('update', $task);
        $task->update(['archived_at' => null]);
        TaskActivity::create([
            'task_id' => $task->id,
            'user_id' => Auth::id(),
            'description' => 'mengeluarkan tugas ini dari arsip',
        ]);

        return new TaskResource($task->fresh());
    }

    public function destroy(Task $task)
    {
        $this->authorize('delete', $task);
        Log::info("[TaskController@destroy] Soft-deleting Task ID: {$task->id}");
        $task->children()->delete();
        $task->delete();
        return response()->noContent();
    }

    public function trashed(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $query = Task::onlyTrashed()->with(['user', 'assignee', 'project']);
        $this->applyVisibilityScope($query, $user);

        return TaskResource::collection($query->orderByDesc('deleted_at')->limit(50)->get());
    }

    public function restore(int $id)
    {
        $task = Task::onlyTrashed()->findOrFail($id);
        $this->authorize('delete', $task);
        $task->restore();
        Task::onlyTrashed()->where('parent_task_id', $task->id)->restore();

        return new TaskResource($task->fresh()->load($this->detailRelations()));
    }

    public function forceDelete(int $id)
    {
        $task = Task::onlyTrashed()->findOrFail($id);
        $this->authorize('delete', $task);
        Task::withTrashed()->where('parent_task_id', $task->id)->forceDelete();
        $task->forceDelete();

        return response()->noContent();
    }

    public function activities(Task $task)
    {
        $this->authorize('view', $task);
        $activities = $task->activities()->with('user')->orderBy('created_at', 'desc')->paginate(20);
        return TaskActivityResource::collection($activities);
    }

    public function postUpdate(Request $request, Task $task)
    {
        $this->authorize('update', $task);
        $validated = $request->validate(['message' => 'required|string|max:1000']);
        $task->activities()->create([
            'user_id' => Auth::id(),
            'description' => "memberikan pembaruan: \"{$validated['message']}\"",
        ]);
        return response()->json(['message' => 'Pembaruan berhasil diposting.'], 201);
    }

    public function board(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        $query = Task::with([
            'user',
            'assignee',
            'collaborators',
            'labels',
            'project',
            'column',
            'attachments' => fn($q) => $q->select(['id', 'task_id', 'type', 'path', 'original_name', 'url', 'created_at'])->orderBy('id'),
            'dependencies:id,title,status,due_date',
            'customFieldValues.customField',
            'children',
        ]);
        $this->applyVisibilityScope($query, $user);
        $this->applyCommonFilters($query, $request, $user);

        // Pada mode "Tugas Saya" atau filter pengguna tertentu, tampilkan juga subtask yang PIC-nya adalah user tersebut
        $filteringSpecificUser = $request->boolean('my_tasks')
            || ($request->filled('user_id') && $request->input('user_id') !== 'all');
        if (!$filteringSpecificUser) {
            $query->whereNull('parent_task_id');
        }

        if ($request->filled('search')) {
            $searchTerm = $request->search;
            $query->where(function (Builder $q) use ($searchTerm) {
                $q->where('title', 'like', '%' . $searchTerm . '%')
                  ->orWhereHas('children', fn(Builder $subQ) => $subQ->where('title', 'like', '%' . $searchTerm . '%'));
            });
        }

        $tasks = $query->orderBy('position', 'asc')
            ->orderByRaw("FIELD(priority, 'high', 'medium', 'low')")
            ->orderBy('due_date', 'asc')
            ->limit(300)
            ->get();

        $projectId = $request->input('project_id');
        if ($projectId && $projectId !== 'all' && $projectId !== 'none') {
            $project = Project::with('columns')->find($projectId);
            if ($project && $project->columns->isNotEmpty()) {
                $columnsPayload = $project->columns->map(function ($col) use ($tasks, $project) {
                    $colTasks = $tasks->filter(function ($t) use ($col, $project) {
                        if ($t->column_id) {
                            return $t->column_id === $col->id;
                        }
                        $firstMatch = $project->columns->firstWhere('status_mapping', $t->status);
                        return $firstMatch && $firstMatch->id === $col->id;
                    })->values();

                    return [
                        'id' => $col->id,
                        'name' => $col->name,
                        'status_mapping' => $col->status_mapping,
                        'color' => $col->color,
                        'position' => $col->position,
                        'tasks' => TaskResource::collection($colTasks),
                    ];
                });

                return response()->json([
                    'mode' => 'project',
                    'project' => [
                        'id' => $project->id,
                        'name' => $project->name,
                        'color' => $project->color,
                    ],
                    'columns' => $columnsPayload,
                ]);
            }
        }

        $groupedTasks = $tasks->groupBy('status');

        return response()->json([
            'mode' => 'status',
            'not_started' => TaskResource::collection($groupedTasks->get('not_started', collect())->values()),
            'in_progress' => TaskResource::collection($groupedTasks->get('in_progress', collect())->values()),
            'completed' => TaskResource::collection($groupedTasks->get('completed', collect())->values()),
            'cancelled' => TaskResource::collection($groupedTasks->get('cancelled', collect())->values()),
        ]);
    }

    public function calendar(Request $request)
    {
        $validated = $request->validate([
            'year' => 'required|integer|min:2000|max:2099',
            'month' => 'required|integer|min:1|max:12',
        ]);

        /** @var \App\Models\User $user */
        $user = Auth::user();
        $year = (int) $validated['year'];
        $month = (int) $validated['month'];
        $startDate = Carbon::create($year, $month, 1)->startOfMonth()->subDays(7);
        $endDate = Carbon::create($year, $month, 1)->endOfMonth()->addDays(7);

        $query = Task::with(['user', 'assignee', 'project', 'labels'])
            ->whereNotNull('due_date')
            ->whereBetween('due_date', [$startDate, $endDate]);

        $this->applyVisibilityScope($query, $user);
        $this->applyCommonFilters($query, $request, $user);

        return TaskResource::collection($query->orderBy('due_date', 'asc')->get());
    }
}
