<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\TaskResource;
use App\Http\Resources\Api\V1\TaskActivityResource;
use App\Models\Task;
use App\Models\TaskActivity;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log; // Pastikan Log Facade diimpor
use App\Jobs\SendTaskAssignedNotification;
use Illuminate\Validation\Rule;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Support\Carbon;
use Illuminate\Database\Eloquent\Builder;

class TaskController extends Controller
{
    use AuthorizesRequests;

    /**
     * Display a listing of the resource.
     */
    public function index(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        // --- Perbaikan Bug: Hapus 'attachments' dari load awal, ganti dengan 'children' ---
        // 'attachments' akan di-load oleh children jika perlu
        $query = Task::with(['user', 'collaborators', 'children']); // Pastikan 'children' di-load

        $selectedUserId = $request->input('user_id');

        // Filter berdasarkan peran pengguna yang login
        if ($user->role === 'semi_admin') {
            $query->where(function (Builder $q) use ($user) {
                $q->where('user_id', $user->id)
                  ->orWhereHas('collaborators', fn(Builder $subQ) => $subQ->where('users.id', $user->id))
                  ->orWhereHas('user', fn(Builder $subQ) => $subQ->whereIn('role', ['employee', 'semi_admin']));
            });
        } elseif ($user->role === 'employee') {
            $query->where(function (Builder $q) use ($user) {
                $q->where('user_id', $user->id)
                  ->orWhereHas('collaborators', fn(Builder $subQ) => $subQ->where('users.id', $user->id));
            });
        }

        // --- PERBAIKAN LOGIKA QUERY (dari bug sebelumnya) ---
        
        // Filter berdasarkan pengguna yang dipilih (Admin/Semi-Admin)
        if ($user->hasAdminPrivileges() && $selectedUserId && $selectedUserId !== 'all') {
            // Skenario 1: Filter Pengguna Aktif
            $query->where(function (Builder $q) use ($selectedUserId) {
                $q->where('user_id', $selectedUserId)
                  ->orWhereHas('collaborators', fn(Builder $subQ) => $subQ->where('users.id', $selectedUserId));
            });
        } else {
            // Skenario 2: "Semua Pengguna" (Tidak ada filter user)
            $query->whereNull('parent_task_id');
        }
        // --- AKHIR PERBAIKAN ---


        // Filter untuk kandidat parent task (untuk dropdown di form)
        if ($request->boolean('is_parent_candidate')) {
            $query->whereNull('parent_task_id');
            if (!$request->has('page')) {
                return TaskResource::collection($query->orderBy('title')->limit(100)->get()); 
            }
        }

        // Filter Status
        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        // --- PERBAIKAN LOGIKA PENCARIAN (dari bug sebelumnya) ---
        if ($request->filled('search')) {
            $searchTerm = $request->search;
            
            $query->where(function (Builder $q) use ($searchTerm, $selectedUserId, $user) {
                $q->where('title', 'like', '%' . $searchTerm . '%');

                if (!$user->hasAdminPrivileges() || !$selectedUserId || $selectedUserId === 'all') {
                    $q->orWhereHas('children', function (Builder $subQ) use ($searchTerm) {
                        $subQ->where('title', 'like', '%' . $searchTerm . '%');
                    });
                }
            });
        }
        // --- AKHIR PERBAIKAN ---

        // Sorting
        $sortBy = $request->input('sort_by', 'newest');
        match ($sortBy) {
            'oldest' => $query->orderBy('created_at', 'asc'),
            'due_date_asc' => $query->orderBy('due_date', 'asc'),
            'due_date_desc' => $query->orderBy('due_date', 'desc'),
            default => $query->orderBy('created_at', 'desc'), // Default: newest
        };

        // Paginasi
        $perPage = $request->input('per_page', 15);
        $paginatedTasks = $query->paginate($perPage);
        
        // Load relasi 'children' HANYA jika kita mengambil root tasks
        if (!$selectedUserId || $selectedUserId === 'all') {
             $paginatedTasks->load(['children' => function ($query) {
                 $query->with(['user', 'collaborators', 'attachments']);
            }]);
        }


        return TaskResource::collection($paginatedTasks);
    }


    /**
     * Get a summary of tasks.
     * (Tetap sama, hanya menghitung root tasks)
     */
    public function summary(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        $tasksQuery = Task::query()->whereNull('parent_task_id'); // Hanya root tasks

        if (!$user->isAdmin()) {
            $tasksQuery->where(function ($q) use ($user) {
                $q->where('user_id', $user->id)
                  ->orWhereHas('collaborators', fn($subQ) => $subQ->where('users.id', $user->id));
            });
        }

        $now = Carbon::now();
        $createdThisMonth = (clone $tasksQuery)->whereYear('created_at', $now->year)->whereMonth('created_at', $now->month)->count();
        $completedThisMonth = (clone $tasksQuery)->where('status', 'completed')->whereYear('updated_at', $now->year)->whereMonth('updated_at', $now->month)->count();
        $inProgress = (clone $tasksQuery)->where('status', 'in_progress')->count();
        $cancelled = (clone $tasksQuery)->where('status', 'cancelled')->count();

        // Overdue dihitung dari semua task (termasuk subtask) yang relevan
        $overdueQuery = Task::query();
         if (!$user->isAdmin()) {
             $overdueQuery->where(function ($q) use ($user) {
                 $q->where('user_id', $user->id)
                   ->orWhereHas('collaborators', fn($subQ) => $subQ->where('users.id', $user->id));
             });
         }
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

    /**
     * Store a newly created resource in storage.
     */
    public function store(Request $request)
    {
        $this->authorize('create', Task::class);

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'status' => ['required', Rule::in(['not_started', 'in_progress', 'completed', 'cancelled'])],
            'due_date' => 'nullable|date',
            'priority' => ['sometimes', 'required', Rule::in(['low', 'medium', 'high'])],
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
            'story_points' => 'nullable|numeric|min:0',
            'collaborators' => 'present|array',
            'collaborators.*.user_id' => 'required|exists:users,id',
            'collaborators.*.permission' => ['required', Rule::in(['edit', 'view', 'comment'])],
        ]);

        /** @var \App\Models\User $user */
        $user = Auth::user();

        // --- Logging Data SEBELUM Create ---
        Log::info('[TaskController@store] Data siap disimpan:', $validated);
        // --- End Logging ---

        // Buat task BARU menggunakan $validated
        // Eloquent create() otomatis menggunakan semua key dari $validated JIKA ada di $fillable
        $task = $user->createdTasks()->create($validated);

        // --- Logging Task SETELAH Create ---
        Log::info("[TaskController@store] Task berhasil dibuat ID: {$task->id}, Parent ID tersimpan:", ['parent_task_id' => $task->parent_task_id]);
         // --- End Logging ---

        // Logika Kolaborator
        $collaboratorsData = collect($validated['collaborators'])->keyBy('user_id');
        $collaboratorsData[$user->id] = ['user_id' => $user->id, 'permission' => 'edit'];
        $syncData = $collaboratorsData->mapWithKeys(fn($item) => [$item['user_id'] => ['permission' => $item['permission']]])->all();
        $task->collaborators()->sync($syncData);

        // Kirim Notifikasi
        SendTaskAssignedNotification::dispatch($task->id);

        // Load relasi SEBELUM dikembalikan
        return new TaskResource($task->load(['user', 'collaborators', 'attachments', 'parent', 'children']));
    }


    /**
     * Display the specified resource.
     */
    public function show(Task $task)
    {
        $this->authorize('view', $task);
        // Pastikan 'children' selalu diload untuk detail
        return new TaskResource($task->load(['user', 'collaborators', 'attachments', 'parent', 'children']));
    }


    /**
     * Update the specified resource in storage.
     */
    public function update(Request $request, Task $task)
    {
        $this->authorize('update', $task);

        $validated = $request->validate([
            'title' => 'sometimes|required|string|max:255',
            'description' => 'nullable|string',
            'status' => ['sometimes', 'required', Rule::in(['not_started', 'in_progress', 'completed', 'cancelled'])],
            'due_date' => 'nullable|date',
            'priority' => ['sometimes', 'required', Rule::in(['low', 'medium', 'high'])],
            'parent_task_id' => [
                'nullable', 'integer', 'exists:tasks,id', Rule::notIn([$task->id]),
                 function ($attribute, $value, $fail) use ($task) {
                     if ($value) {
                         $parentTask = Task::find($value);
                         if ($parentTask && $parentTask->parent_task_id) { $fail('Subtask tidak dapat dijadikan induk tugas.'); }
                         $current = $parentTask;
                         while ($current) { if ($current->parent_task_id === $task->id) { $fail('Tidak dapat menetapkan anak tugas sebagai induk.'); break; } $current = $current->parent; }
                     }
                 },
            ],
            'story_points' => 'nullable|numeric|min:0',
            'collaborators' => 'sometimes|present|array',
            'collaborators.*.user_id' => 'required|exists:users,id',
            'collaborators.*.permission' => ['required', Rule::in(['edit', 'view', 'comment'])],
            'update_message' => 'nullable|string|max:1000',
        ]);

        // --- Logging Data SEBELUM Update ---
        Log::info("[TaskController@update] Data siap diupdate untuk Task ID {$task->id}:", $validated);
        // --- End Logging ---

        // Update task menggunakan $validated
        $task->update($validated);

         // --- Logging Task SETELAH Update ---
         Log::info("[TaskController@update] Task ID {$task->id} berhasil diupdate. Parent ID sekarang:", ['parent_task_id' => $task->refresh()->parent_task_id]);
         // --- End Logging ---


        // Logika Kolaborator
        if ($request->has('collaborators')) {
            $user = $task->user;
            $collaboratorsData = collect($validated['collaborators'])->keyBy('user_id');
            $collaboratorsData[$user->id] = ['user_id' => $user->id, 'permission' => 'edit'];
            $syncData = $collaboratorsData->mapWithKeys(fn($item) => [$item['user_id'] => ['permission' => $item['permission']]])->all();

            $syncResult = $task->collaborators()->sync($syncData);
            $newlyAddedIds = $syncResult['attached'];
            if (!empty($newlyAddedIds)) {
                SendTaskAssignedNotification::dispatch($task->id, $newlyAddedIds);
            }
        }

        // Catat update message
        if ($request->filled('update_message')) {
            TaskActivity::create([ 'task_id' => $task->id, 'user_id' => Auth::id(), 'description' => "memberikan pembaruan: \"{$request->update_message}\"", ]);
        }

        // Load relasi SEBELUM dikembalikan
        return new TaskResource($task->load(['user', 'collaborators', 'attachments', 'parent', 'children']));
    }


    /**
     * Remove the specified resource from storage.
     */
    public function destroy(Task $task)
    {
        $this->authorize('delete', $task);
        Log::info("[TaskController@destroy] Menghapus Task ID: {$task->id}");
        $task->delete();
        return response()->noContent();
    }

    /**
     * Display a listing of the task's activities.
     */
    public function activities(Task $task)
    {
        $this->authorize('view', $task);
        $activities = $task->activities()->with('user')->orderBy('created_at', 'desc')->paginate(15);
        return TaskActivityResource::collection($activities);
    }

    /**
     * Handle posting a text update to a task.
     */
    public function postUpdate(Request $request, Task $task)
    {
        $this->authorize('update', $task);
        $validated = $request->validate(['message' => 'required|string|max:1000',]);
        $task->activities()->create(['user_id' => Auth::id(), 'description' => "memberikan pembaruan: \"{$validated['message']}\"",]);
        return response()->json(['message' => 'Pembaruan berhasil diposting.'], 201);
    }

    /**
     * Display a listing of tasks grouped by status for the board view.
     */
    public function board(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();
        
        // Mulai query dengan relasi yang dibutuhkan untuk 'Task Card'
        // Kita butuh 'children' untuk menampilkan progress subtask (misal: 3/5)
        $query = Task::with(['user', 'collaborators', 'children']); 

        $selectedUserId = $request->input('user_id');

        // 1. Terapkan Filter Izin Pengguna (Sama seperti method index)
        if ($user->role === 'semi_admin') {
            $query->where(function (Builder $q) use ($user) {
                $q->where('user_id', $user->id)
                  ->orWhereHas('collaborators', fn(Builder $subQ) => $subQ->where('users.id', $user->id))
                  ->orWhereHas('user', fn(Builder $subQ) => $subQ->whereIn('role', ['employee', 'semi_admin']));
            });
        } elseif ($user->role === 'employee') {
            $query->where(function (Builder $q) use ($user) {
                $q->where('user_id', $user->id)
                  ->orWhereHas('collaborators', fn(Builder $subQ) => $subQ->where('users.id', $user->id));
            });
        }

        // Terapkan filter user pilihan (jika admin memilih)
        if ($user->hasAdminPrivileges() && $selectedUserId && $selectedUserId !== 'all') {
            $query->where(function (Builder $q) use ($selectedUserId) {
                $q->where('user_id', $selectedUserId)
                  ->orWhereHas('collaborators', fn(Builder $subQ) => $subQ->where('users.id', $selectedUserId));
            });
        }

        // 2. Board HANYA menampilkan Root Tasks
        $query->whereNull('parent_task_id');

        // 3. Terapkan filter search (Sama seperti method index)
        if ($request->filled('search')) {
            $searchTerm = $request->search;
            $query->where(function (Builder $q) use ($searchTerm) {
                $q->where('title', 'like', '%' . $searchTerm . '%')
                  ->orWhereHas('children', function (Builder $subQ) use ($searchTerm) {
                      $subQ->where('title', 'like', '%' . $searchTerm . '%');
                  });
            });
        }
        
        // 4. Ambil SEMUA task (tanpa paginasi), urutkan agar prioritas tinggi di atas
        $tasks = $query->orderBy('priority', 'desc')
                       ->orderBy('due_date', 'asc')
                       ->get();

        // 5. Kelompokkan hasil berdasarkan status
        $groupedTasks = $tasks->groupBy('status');

        // 6. Format output JSON agar frontend pasti mendapatkan semua kolom
        // Kita gunakan TaskResource agar datanya konsisten dengan tampilan tabel
        $boardData = [
            'not_started' => TaskResource::collection($groupedTasks->get('not_started', [])),
            'in_progress' => TaskResource::collection($groupedTasks->get('in_progress', [])),
            'completed'   => TaskResource::collection($groupedTasks->get('completed', [])),
            'cancelled'   => TaskResource::collection($groupedTasks->get('cancelled', [])),
        ];

        return response()->json($boardData);
    }
}

