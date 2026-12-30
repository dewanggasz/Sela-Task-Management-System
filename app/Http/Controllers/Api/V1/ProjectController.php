<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Models\Project;
use App\Models\ProjectColumn;
use App\Models\ProjectCustomField;
use App\Models\Task;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ProjectController extends Controller
{
    private function canViewProject($user, Project $project): bool
    {
        if ($user->isAdmin()) {
            return true;
        }
        return $project->owner_id === $user->id
            || $project->members()->where('users.id', $user->id)->exists();
    }

    private function canManageProject($user, Project $project): bool
    {
        if ($user->isAdmin() || $project->owner_id === $user->id) {
            return true;
        }
        return $project->members()
            ->where('users.id', $user->id)
            ->whereIn('project_user.role', ['owner', 'admin'])
            ->exists();
    }

    public function index(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        $query = Project::with([
            'owner:id,name,email,profile_photo_path',
            'members:id,name,email,role,jabatan,profile_photo_path',
            'columns',
            'customFields',
            'labels',
        ])->withCount([
            'tasks' => fn($q) => $q->whereNull('parent_task_id')->whereNull('archived_at'),
            'tasks as active_tasks_count' => fn($q) => $q->whereNull('parent_task_id')->whereNull('archived_at')->whereNotIn('status', ['completed', 'cancelled']),
            'tasks as completed_tasks_count' => fn($q) => $q->whereNull('parent_task_id')->whereNull('archived_at')->where('status', 'completed'),
        ]);

        if (!$request->boolean('include_archived')) {
            $query->where('is_archived', false);
        }

        if ($request->boolean('templates_only')) {
            $query->where('is_template', true);
        }

        if (!$user->isAdmin()) {
            $query->where(function ($q) use ($user) {
                $q->where('owner_id', $user->id)
                  ->orWhere('is_template', true)
                  ->orWhereHas('members', fn($m) => $m->where('users.id', $user->id));
            });
        }

        $projects = $query->orderBy('name')->get()->map(function ($project) use ($user) {
            $member = $project->members->firstWhere('id', $user->id);
            $project->is_favorite = (bool) ($member?->pivot?->is_favorite ?? false);
            return $project;
        });

        return response()->json(['data' => $projects]);
    }

    public function store(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$user->hasPermission('projects.manage')) {
            abort(403, 'Anda tidak memiliki izin untuk membuat proyek baru.');
        }

        $validated = $request->validate([
            'name' => 'required|string|max:120',
            'description' => 'nullable|string|max:2000',
            'color' => 'nullable|string|max:20',
            'is_template' => 'sometimes|boolean',
            'member_ids' => 'sometimes|array',
            'member_ids.*' => 'integer|exists:users,id',
            'columns' => 'sometimes|array|min:1',
            'columns.*.name' => 'required|string|max:80',
            'columns.*.status_mapping' => ['required', Rule::in(['not_started', 'in_progress', 'completed', 'cancelled'])],
            'columns.*.color' => 'nullable|string|max:20',
            'custom_fields' => 'sometimes|array',
            'custom_fields.*.name' => 'required|string|max:80',
            'custom_fields.*.field_type' => ['required', Rule::in(['text', 'number', 'select', 'date'])],
            'custom_fields.*.options' => 'nullable|array',
            'starter_tasks' => 'sometimes|array',
            'starter_tasks.*.title' => 'required|string|max:255',
            'starter_tasks.*.priority' => ['nullable', Rule::in(['low', 'medium', 'high'])],
            'starter_tasks.*.is_milestone' => 'sometimes|boolean',
            'starter_tasks.*.subtasks' => 'sometimes|array',
            'starter_tasks.*.subtasks.*' => 'string|max:255',
        ]);

        $project = DB::transaction(function () use ($user, $validated) {
            $project = Project::create([
                'name' => $validated['name'],
                'description' => $validated['description'] ?? null,
                'color' => $validated['color'] ?? '#1F4D3A',
                'owner_id' => $user->id,
                'is_template' => (bool) ($validated['is_template'] ?? false),
            ]);

            $syncMembers = [$user->id => ['role' => 'owner']];
            foreach ($validated['member_ids'] ?? [] as $memberId) {
                if ((int) $memberId !== (int) $user->id) {
                    $syncMembers[$memberId] = ['role' => 'member'];
                }
            }
            $project->members()->sync($syncMembers);

            $defaultColumns = $validated['columns'] ?? [
                ['name' => 'Daftar Rencana', 'status_mapping' => 'not_started', 'color' => '#8b8c8e'],
                ['name' => 'Sedang Dikerjakan', 'status_mapping' => 'in_progress', 'color' => '#7DA6F7'],
                ['name' => 'Review / QA', 'status_mapping' => 'in_progress', 'color' => '#F7B896'],
                ['name' => 'Selesai', 'status_mapping' => 'completed', 'color' => '#1F4D3A'],
            ];

            $firstColumn = null;
            foreach ($defaultColumns as $idx => $col) {
                $createdCol = $project->columns()->create([
                    'name' => $col['name'],
                    'status_mapping' => $col['status_mapping'],
                    'color' => $col['color'] ?? '#8b8c8e',
                    'position' => $idx,
                ]);
                if ($idx === 0) {
                    $firstColumn = $createdCol;
                }
            }

            foreach ($validated['custom_fields'] ?? [] as $idx => $cf) {
                $project->customFields()->create([
                    'name' => $cf['name'],
                    'field_type' => $cf['field_type'],
                    'options' => $cf['field_type'] === 'select' ? array_values(array_filter($cf['options'] ?? [])) : null,
                    'position' => $idx,
                ]);
            }

            foreach ($validated['starter_tasks'] ?? [] as $tIdx => $st) {
                $parentTask = Task::create([
                    'user_id' => $user->id,
                    'project_id' => $project->id,
                    'column_id' => $firstColumn?->id,
                    'title' => $st['title'],
                    'status' => $firstColumn?->status_mapping ?? 'not_started',
                    'priority' => $st['priority'] ?? 'medium',
                    'is_milestone' => (bool) ($st['is_milestone'] ?? false),
                    'position' => $tIdx,
                ]);
                $parentTask->collaborators()->sync([$user->id => ['permission' => 'edit']]);

                foreach ($st['subtasks'] ?? [] as $sIdx => $subTitle) {
                    $sub = Task::create([
                        'user_id' => $user->id,
                        'project_id' => $project->id,
                        'parent_task_id' => $parentTask->id,
                        'title' => $subTitle,
                        'status' => 'not_started',
                        'priority' => 'medium',
                        'position' => $sIdx,
                    ]);
                    $sub->collaborators()->sync([$user->id => ['permission' => 'edit']]);
                }
            }

            foreach (array_keys($syncMembers) as $memberId) {
                if ((int) $memberId !== (int) $user->id) {
                    AppNotification::create([
                        'user_id' => $memberId,
                        'actor_id' => $user->id,
                        'type' => 'project_added',
                        'title' => 'Ditambahkan ke Proyek',
                        'message' => "{$user->name} menambahkan Anda ke proyek \"{$project->name}\".",
                        'project_id' => $project->id,
                    ]);
                }
            }

            return $project;
        });

        return response()->json([
            'data' => $project->load(['owner:id,name,email,profile_photo_path', 'members:id,name,email,role,jabatan,profile_photo_path', 'columns', 'customFields', 'labels']),
        ], 201);
    }

    public function show(Project $project)
    {
        if (!$this->canViewProject(Auth::user(), $project)) {
            abort(403, 'Anda tidak memiliki akses ke project ini.');
        }

        return response()->json([
            'data' => $project->load(['owner:id,name,email,profile_photo_path', 'members:id,name,email,role,jabatan,profile_photo_path', 'columns', 'customFields', 'labels']),
        ]);
    }

    public function update(Request $request, Project $project)
    {
        if (!$this->canManageProject(Auth::user(), $project)) {
            abort(403, 'Anda tidak memiliki izin mengubah project ini.');
        }

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:120',
            'description' => 'nullable|string|max:2000',
            'color' => 'nullable|string|max:20',
            'is_archived' => 'sometimes|boolean',
            'is_template' => 'sometimes|boolean',
            'member_ids' => 'sometimes|array',
            'member_ids.*' => 'integer|exists:users,id',
        ]);

        $project->update(collect($validated)->except(['member_ids'])->toArray());

        if (array_key_exists('member_ids', $validated)) {
            $syncMembers = [$project->owner_id => ['role' => 'owner']];
            foreach ($validated['member_ids'] as $memberId) {
                if ((int) $memberId !== (int) $project->owner_id) {
                    $syncMembers[$memberId] = ['role' => 'member'];
                }
            }
            $result = $project->members()->sync($syncMembers);
            $actor = Auth::user();
            foreach ($result['attached'] as $newMemberId) {
                if ((int) $newMemberId !== (int) $actor->id) {
                    AppNotification::create([
                        'user_id' => $newMemberId,
                        'actor_id' => $actor->id,
                        'type' => 'project_added',
                        'title' => 'Ditambahkan ke Project',
                        'message' => "{$actor->name} menambahkan Anda ke project \"{$project->name}\".",
                        'project_id' => $project->id,
                    ]);
                }
            }
        }

        return response()->json([
            'data' => $project->fresh()->load(['owner:id,name,email,profile_photo_path', 'members:id,name,email,role,jabatan,profile_photo_path', 'columns', 'customFields', 'labels']),
        ]);
    }

    public function toggleFavorite(Project $project)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$this->canViewProject($user, $project)) {
            abort(403, 'Akses ditolak.');
        }

        $existing = $project->members()->where('users.id', $user->id)->first();
        if ($existing) {
            $nextFav = !((bool) $existing->pivot->is_favorite);
            $project->members()->updateExistingPivot($user->id, ['is_favorite' => $nextFav]);
        } else {
            $nextFav = true;
            $project->members()->attach($user->id, [
                'role' => $user->isAdmin() ? 'admin' : 'member',
                'is_favorite' => true,
            ]);
        }

        return response()->json(['is_favorite' => $nextFav]);
    }

    public function storeCustomField(Request $request, Project $project)
    {
        if (!$this->canManageProject(Auth::user(), $project)) {
            abort(403, 'Anda tidak memiliki izin menambah kolom data khusus.');
        }

        $validated = $request->validate([
            'name' => 'required|string|max:80',
            'field_type' => ['required', Rule::in(['text', 'number', 'select', 'date'])],
            'options' => 'nullable|array',
            'options.*' => 'string|max:80',
        ]);

        $maxPos = $project->customFields()->max('position') ?? -1;

        $field = $project->customFields()->create([
            'name' => $validated['name'],
            'field_type' => $validated['field_type'],
            'options' => $validated['field_type'] === 'select'
                ? array_values(array_filter(array_map('trim', $validated['options'] ?? [])))
                : null,
            'position' => $maxPos + 1,
        ]);

        return response()->json(['data' => $field], 201);
    }

    public function destroyCustomField(Project $project, ProjectCustomField $field)
    {
        if ($field->project_id !== $project->id || !$this->canManageProject(Auth::user(), $project)) {
            abort(403, 'Akses ditolak.');
        }

        $field->delete();
        return response()->noContent();
    }

    public function cloneProject(Request $request, Project $project)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        if (!$project->is_template && !$this->canViewProject($user, $project)) {
            abort(403, 'Anda tidak memiliki akses ke proyek/template ini.');
        }

        $validated = $request->validate([
            'name' => 'required|string|max:120',
            'description' => 'nullable|string|max:2000',
            'color' => 'nullable|string|max:20',
            'member_ids' => 'sometimes|array',
            'member_ids.*' => 'integer|exists:users,id',
            'include_tasks' => 'sometimes|boolean',
        ]);

        $newProject = DB::transaction(function () use ($user, $project, $validated) {
            $source = $project->load(['columns', 'customFields', 'members', 'tasks' => fn($q) => $q->whereNull('parent_task_id')->whereNull('archived_at')->with(['children', 'labels', 'customFieldValues'])]);

            $cloned = Project::create([
                'name' => $validated['name'],
                'description' => $validated['description'] ?? $source->description,
                'color' => $validated['color'] ?? $source->color ?? '#1F4D3A',
                'owner_id' => $user->id,
                'is_template' => false,
            ]);

            $memberIds = $validated['member_ids'] ?? $source->members->pluck('id')->all();
            $syncMembers = [$user->id => ['role' => 'owner']];
            foreach ($memberIds as $mId) {
                if ((int) $mId !== (int) $user->id) {
                    $syncMembers[$mId] = ['role' => 'member'];
                }
            }
            $cloned->members()->sync($syncMembers);

            $colMap = [];
            foreach ($source->columns as $idx => $col) {
                $newCol = $cloned->columns()->create([
                    'name' => $col->name,
                    'status_mapping' => $col->status_mapping,
                    'color' => $col->color,
                    'position' => $idx,
                ]);
                $colMap[$col->id] = $newCol->id;
            }

            $fieldMap = [];
            foreach ($source->customFields as $idx => $cf) {
                $newField = $cloned->customFields()->create([
                    'name' => $cf->name,
                    'field_type' => $cf->field_type,
                    'options' => $cf->options,
                    'position' => $idx,
                ]);
                $fieldMap[$cf->id] = $newField->id;
            }

            if ($validated['include_tasks'] ?? true) {
                $firstColId = $cloned->columns()->orderBy('position')->value('id');
                foreach ($source->tasks as $tIdx => $srcTask) {
                    $mappedColId = $srcTask->column_id && isset($colMap[$srcTask->column_id])
                        ? $colMap[$srcTask->column_id]
                        : $firstColId;

                    $newTask = Task::create([
                        'user_id' => $user->id,
                        'project_id' => $cloned->id,
                        'column_id' => $mappedColId,
                        'assignee_id' => $srcTask->assignee_id,
                        'title' => $srcTask->title,
                        'description' => $srcTask->description,
                        'status' => 'not_started',
                        'requires_approval' => $srcTask->requires_approval,
                        'review_status' => 'none',
                        'priority' => $srcTask->priority,
                        'is_milestone' => $srcTask->is_milestone,
                        'recurrence_type' => $srcTask->recurrence_type ?? 'none',
                        'recurrence_interval' => $srcTask->recurrence_interval ?? 1,
                        'story_points' => $srcTask->story_points,
                        'position' => $tIdx,
                    ]);

                    $newTask->collaborators()->sync([$user->id => ['permission' => 'edit']]);
                    if ($srcTask->labels->isNotEmpty()) {
                        $newTask->labels()->sync($srcTask->labels->pluck('id')->all());
                    }
                    foreach ($srcTask->customFieldValues as $cfv) {
                        if (isset($fieldMap[$cfv->custom_field_id])) {
                            $newTask->customFieldValues()->create([
                                'custom_field_id' => $fieldMap[$cfv->custom_field_id],
                                'value' => $cfv->value,
                            ]);
                        }
                    }

                    foreach ($srcTask->children as $cIdx => $srcChild) {
                        $newChild = Task::create([
                            'user_id' => $user->id,
                            'project_id' => $cloned->id,
                            'parent_task_id' => $newTask->id,
                            'assignee_id' => $srcChild->assignee_id,
                            'title' => $srcChild->title,
                            'description' => $srcChild->description,
                            'status' => 'not_started',
                            'priority' => $srcChild->priority,
                            'story_points' => $srcChild->story_points,
                            'position' => $cIdx,
                        ]);
                        $newChild->collaborators()->sync([$user->id => ['permission' => 'edit']]);
                    }
                }
            }

            return $cloned;
        });

        return response()->json([
            'data' => $newProject->load(['owner:id,name,email,profile_photo_path', 'members:id,name,email,role,jabatan,profile_photo_path', 'columns', 'customFields', 'labels']),
        ], 201);
    }

    public function destroy(Project $project)
    {
        if (!$this->canManageProject(Auth::user(), $project)) {
            abort(403, 'Anda tidak memiliki izin menghapus project ini.');
        }

        $project->delete();
        return response()->noContent();
    }

    public function storeColumn(Request $request, Project $project)
    {
        if (!$this->canManageProject(Auth::user(), $project)) {
            abort(403, 'Anda tidak memiliki izin menambah kolom pada project ini.');
        }

        $validated = $request->validate([
            'name' => 'required|string|max:80',
            'status_mapping' => ['required', Rule::in(['not_started', 'in_progress', 'completed', 'cancelled'])],
            'color' => 'nullable|string|max:20',
        ]);

        $maxPos = $project->columns()->max('position') ?? -1;

        $column = $project->columns()->create([
            'name' => $validated['name'],
            'status_mapping' => $validated['status_mapping'],
            'color' => $validated['color'] ?? '#64748b',
            'position' => $maxPos + 1,
        ]);

        return response()->json(['data' => $column], 201);
    }

    public function updateColumn(Request $request, Project $project, ProjectColumn $column)
    {
        if ($column->project_id !== $project->id || !$this->canManageProject(Auth::user(), $project)) {
            abort(403, 'Akses ditolak.');
        }

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:80',
            'status_mapping' => ['sometimes', 'required', Rule::in(['not_started', 'in_progress', 'completed', 'cancelled'])],
            'color' => 'nullable|string|max:20',
            'position' => 'sometimes|integer|min:0',
        ]);

        $column->update($validated);
        return response()->json(['data' => $column->fresh()]);
    }

    public function destroyColumn(Project $project, ProjectColumn $column)
    {
        if ($column->project_id !== $project->id || !$this->canManageProject(Auth::user(), $project)) {
            abort(403, 'Akses ditolak.');
        }

        if ($project->columns()->count() <= 1) {
            return response()->json(['message' => 'Project harus memiliki minimal 1 kolom.'], 422);
        }

        // Pindahkan task dari kolom yang dihapus ke kolom lain pertama di project
        $fallbackColumn = $project->columns()->where('id', '!=', $column->id)->orderBy('position')->first();
        if ($fallbackColumn) {
            $column->tasks()->update([
                'column_id' => $fallbackColumn->id,
                'status' => $fallbackColumn->status_mapping,
            ]);
        }

        $column->delete();
        return response()->noContent();
    }

    public function reorderColumns(Request $request, Project $project)
    {
        if (!$this->canManageProject(Auth::user(), $project)) {
            abort(403, 'Akses ditolak.');
        }

        $validated = $request->validate([
            'column_ids' => 'required|array',
            'column_ids.*' => 'integer|exists:project_columns,id',
        ]);

        DB::transaction(function () use ($project, $validated) {
            foreach ($validated['column_ids'] as $pos => $colId) {
                ProjectColumn::where('project_id', $project->id)
                    ->where('id', $colId)
                    ->update(['position' => $pos]);
            }
        });

        return response()->json(['data' => $project->columns()->get()]);
    }
}
