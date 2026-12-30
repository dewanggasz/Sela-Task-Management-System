<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Label;
use App\Models\Project;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class LabelController extends Controller
{
    private function assertCanManageLabel(User $user, ?int $projectId): void
    {
        if ($user->isAdmin()) {
            return;
        }

        if ($projectId === null) {
            if (!$user->hasPermission('projects.manage')) {
                abort(403, 'Hanya Admin atau pengelola proyek yang dapat mengelola label global.');
            }
            return;
        }

        $hasProjectAccess = Project::where('id', $projectId)
            ->where(function ($q) use ($user) {
                $q->where('owner_id', $user->id)
                  ->orWhereHas('members', fn($m) => $m->where('users.id', $user->id)->whereIn('project_user.role', ['owner', 'admin', 'member']));
            })
            ->exists();

        if (!$hasProjectAccess) {
            abort(403, 'Anda tidak memiliki akses untuk mengelola label pada proyek ini.');
        }
    }

    public function index(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $query = Label::query();

        if ($request->filled('project_id') && $request->project_id !== 'all') {
            $projectId = (int) $request->project_id;
            $query->where(function ($q) use ($projectId) {
                $q->whereNull('project_id')->orWhere('project_id', $projectId);
            });
        } elseif (!$user->isAdmin()) {
            $query->where(function ($q) use ($user) {
                $q->whereNull('project_id')
                  ->orWhereHas('project', function ($pq) use ($user) {
                      $pq->where('owner_id', $user->id)
                         ->orWhereHas('members', fn($m) => $m->where('users.id', $user->id));
                  });
            });
        }

        return response()->json(['data' => $query->orderBy('name')->get()]);
    }

    public function store(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        $validated = $request->validate([
            'name' => 'required|string|max:50',
            'color' => 'nullable|string|max:20',
            'project_id' => 'nullable|integer|exists:projects,id',
        ]);

        $projectId = isset($validated['project_id']) ? (int) $validated['project_id'] : null;
        $this->assertCanManageLabel($user, $projectId);

        $label = Label::create([
            'name' => trim($validated['name']),
            'color' => $validated['color'] ?? '#1F4D3A',
            'project_id' => $projectId,
        ]);

        return response()->json(['data' => $label], 201);
    }

    public function update(Request $request, Label $label)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $this->assertCanManageLabel($user, $label->project_id ? (int) $label->project_id : null);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:50',
            'color' => 'nullable|string|max:20',
        ]);

        $label->update($validated);
        return response()->json(['data' => $label->fresh()]);
    }

    public function destroy(Label $label)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $this->assertCanManageLabel($user, $label->project_id ? (int) $label->project_id : null);

        $label->delete();
        return response()->noContent();
    }
}
