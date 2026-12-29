<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Label;
use Illuminate\Http\Request;

class LabelController extends Controller
{
    public function index(Request $request)
    {
        $query = Label::query();

        if ($request->filled('project_id') && $request->project_id !== 'all') {
            $projectId = $request->project_id;
            $query->where(function ($q) use ($projectId) {
                $q->whereNull('project_id')->orWhere('project_id', $projectId);
            });
        }

        return response()->json(['data' => $query->orderBy('name')->get()]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:50',
            'color' => 'nullable|string|max:20',
            'project_id' => 'nullable|integer|exists:projects,id',
        ]);

        $label = Label::create([
            'name' => $validated['name'],
            'color' => $validated['color'] ?? '#2563eb',
            'project_id' => $validated['project_id'] ?? null,
        ]);

        return response()->json(['data' => $label], 201);
    }

    public function update(Request $request, Label $label)
    {
        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:50',
            'color' => 'nullable|string|max:20',
        ]);

        $label->update($validated);
        return response()->json(['data' => $label->fresh()]);
    }

    public function destroy(Label $label)
    {
        $label->delete();
        return response()->noContent();
    }
}
