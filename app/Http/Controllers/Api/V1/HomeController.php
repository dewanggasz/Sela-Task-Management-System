<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\TaskResource;
use App\Models\Project;
use App\Models\Task;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class HomeController extends Controller
{
    public function index(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $now = now();
        $weekAhead = $now->copy()->addDays(7)->endOfDay();
        $weekAgo = $now->copy()->subDays(7)->startOfDay();

        $relations = [
            'user',
            'assignee',
            'submitter',
            'project',
            'column',
            'labels',
            'dependencies:id,title,status,due_date',
        ];

        // 1. Base query tanpa eager load untuk count akurat (tidak terpotong LIMIT)
        $myRawBase = Task::query()
            ->whereNull('archived_at')
            ->where(function ($q) use ($user) {
                $q->where('assignee_id', $user->id)
                  ->orWhere(function ($sub) use ($user) {
                      $sub->whereNull('assignee_id')->where('user_id', $user->id);
                  });
            });

        $overdueFilter = function ($q) use ($now) {
            $q->whereNotIn('status', ['completed', 'cancelled'])
              ->whereNotNull('due_date')
              ->where('due_date', '<', $now)
              ->where(function ($sub) {
                  $sub->where('review_status', '!=', 'pending_review')
                      ->orWhereNull('submitted_at')
                      ->orWhereColumn('submitted_at', '>', 'due_date');
              });
        };

        // Hitung statistik akurat dalam query teragregasi (tanpa LIMIT)
        $overdueCount = (clone $myRawBase)->where($overdueFilter)->count();

        $dueSoonCount = (clone $myRawBase)
            ->whereNotIn('status', ['completed', 'cancelled'])
            ->whereNotNull('due_date')
            ->whereBetween('due_date', [$now, $weekAhead])
            ->count();

        $completedThisWeekCount = Task::query()
            ->where('status', 'completed')
            ->where(function ($q) use ($user) {
                $q->where('assignee_id', $user->id)
                  ->orWhere(function ($sub) use ($user) {
                      $sub->whereNull('assignee_id')->where('user_id', $user->id);
                  });
            })
            ->whereRaw('COALESCE(submitted_at, completed_at, updated_at) >= ?', [$weekAgo])
            ->count();

        // Daftar kartu tugas untuk tab Beranda
        $myOverdue = (clone $myRawBase)
            ->with($relations)
            ->where($overdueFilter)
            ->orderBy('due_date', 'asc')
            ->limit(25)
            ->get();

        $myUpcoming = (clone $myRawBase)
            ->with($relations)
            ->whereNotIn('status', ['completed', 'cancelled'])
            ->where(function ($q) use ($now) {
                $q->whereNull('due_date')
                  ->orWhere('due_date', '>=', $now);
            })
            ->orderByRaw('due_date IS NULL, due_date ASC')
            ->limit(25)
            ->get();

        $myCompletedRecent = (clone $myRawBase)
            ->with($relations)
            ->where('status', 'completed')
            ->orderByRaw('COALESCE(completed_at, updated_at) DESC')
            ->limit(15)
            ->get();

        // 2. Daftar Menunggu Persetujuan Saya (sinkron dengan TaskPolicy::approve)
        $pendingApprovalBase = Task::query()
            ->whereNull('archived_at')
            ->where('review_status', 'pending_review')
            ->whereNotIn('status', ['completed', 'cancelled']);

        if (!$user->isAdmin()) {
            $pendingApprovalBase->where(function ($q) use ($user) {
                $q->whereNull('assignee_id')->orWhere('assignee_id', '!=', $user->id);
            });
            $pendingApprovalBase->where(function ($q) use ($user) {
                $q->where('user_id', $user->id)
                  ->orWhereHas('project', fn($p) => $p->where('owner_id', $user->id))
                  ->orWhereHas('project.members', fn($m) => $m->where('users.id', $user->id)->whereIn('project_user.role', ['owner', 'admin']));
                if ($user->hasPermission('tasks.approve_review') || $user->role === 'semi_admin') {
                    $q->orWhereHas('user', fn($u) => $u->where('role', '!=', 'admin'));
                }
            });
        }

        $pendingApprovalsCount = (clone $pendingApprovalBase)->count();
        $pendingApprovals = (clone $pendingApprovalBase)
            ->with($relations)
            ->orderByRaw('COALESCE(submitted_at, updated_at) ASC')
            ->limit(20)
            ->get();

        // 3. Proyek Favorit & Daftar Proyek Aktif (ringan tanpa eager load columns penuh)
        $projectsQuery = Project::with([
            'owner:id,name,email,profile_photo_path',
            'members:id,name,email,profile_photo_path',
        ])
            ->where('is_archived', false)
            ->where('is_template', false)
            ->withCount([
                'tasks' => fn($q) => $q->whereNull('parent_task_id')->whereNull('archived_at'),
                'tasks as active_tasks_count' => fn($q) => $q->whereNull('parent_task_id')->whereNull('archived_at')->whereNotIn('status', ['completed', 'cancelled']),
                'tasks as completed_tasks_count' => fn($q) => $q->whereNull('parent_task_id')->whereNull('archived_at')->where('status', 'completed'),
            ]);

        if (!$user->isAdmin()) {
            $projectsQuery->where(function ($q) use ($user) {
                $q->where('owner_id', $user->id)
                  ->orWhereHas('members', fn($m) => $m->where('users.id', $user->id));
            });
        }

        $projects = $projectsQuery->orderBy('name')->get()->map(function ($project) use ($user) {
            $member = $project->members->firstWhere('id', $user->id);
            $project->is_favorite = (bool) ($member?->pivot?->is_favorite ?? false);
            return $project;
        })->sortByDesc('is_favorite')->values();

        return response()->json([
            'stats' => [
                'due_soon_count' => $dueSoonCount,
                'overdue_count' => $overdueCount,
                'pending_approvals_count' => $pendingApprovalsCount,
                'completed_this_week_count' => $completedThisWeekCount,
            ],
            'my_tasks' => [
                'upcoming' => TaskResource::collection($myUpcoming),
                'overdue' => TaskResource::collection($myOverdue),
                'completed' => TaskResource::collection($myCompletedRecent),
            ],
            'pending_approvals' => TaskResource::collection($pendingApprovals),
            'projects' => $projects,
        ]);
    }
}
