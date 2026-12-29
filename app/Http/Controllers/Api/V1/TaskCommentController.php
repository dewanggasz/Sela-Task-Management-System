<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\TaskCommentResource;
use App\Jobs\SendNewCommentNotification;
use App\Models\AppNotification;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;

class TaskCommentController extends Controller
{
    use AuthorizesRequests;

    public function index(Task $task)
    {
        $this->authorize('view', $task);

        $comments = $task->comments()
            ->whereNull('parent_id')
            ->with(['user', 'replies' => function ($query) {
                $query->with(['user', 'replies.user']);
            }])
            ->get();

        return TaskCommentResource::collection($comments);
    }

    public function store(Request $request, Task $task)
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        $this->authorize('comment', $task);

        $validated = $request->validate([
            'body' => 'required|string|max:5000',
            'parent_id' => [
                'nullable',
                Rule::exists('task_comments', 'id')->where(fn($q) => $q->where('task_id', $task->id)),
            ],
            'mentioned_user_ids' => 'sometimes|array',
            'mentioned_user_ids.*' => 'integer|exists:users,id',
        ]);

        $comment = $task->comments()->create([
            'user_id' => $user->id,
            'body' => $validated['body'],
            'parent_id' => $validated['parent_id'] ?? null,
        ]);

        $task->activities()->create([
            'user_id' => $user->id,
            'description' => !empty($validated['parent_id']) ? "membalas sebuah komentar" : "menambahkan komentar",
        ]);

        // Deteksi @mention baik dari array mentioned_user_ids maupun pola @Nama di teks
        $mentionedIds = collect($validated['mentioned_user_ids'] ?? []);
        if (preg_match_all('/@([A-Za-z0-9._-]+)/', $validated['body'], $matches)) {
            foreach ($matches[1] as $token) {
                $foundUser = User::where('name', 'like', $token . '%')
                    ->orWhere('email', 'like', $token . '%')
                    ->first();
                if ($foundUser) {
                    $mentionedIds->push($foundUser->id);
                }
            }
        }
        $mentionedIds = $mentionedIds->unique()->reject(fn($id) => (int) $id === (int) $user->id)->values();

        // Buat In-App Notification untuk @mention
        foreach ($mentionedIds as $mentionedId) {
            AppNotification::create([
                'user_id' => $mentionedId,
                'actor_id' => $user->id,
                'type' => 'mention',
                'title' => 'Anda Disebut dalam Komentar',
                'message' => "{$user->name} menyebut Anda di tugas \"{$task->title}\": " . mb_strimwidth($validated['body'], 0, 80, '...'),
                'task_id' => $task->id,
                'project_id' => $task->project_id,
            ]);
        }

        // Buat In-App Notification untuk pembuat, PIC, dan kolaborator (selain pengirim & yang sudah di-mention)
        $task->loadMissing(['user', 'assignee', 'collaborators']);
        $participantIds = $task->collaborators->pluck('id');
        if ($task->user_id) $participantIds->push($task->user_id);
        if ($task->assignee_id) $participantIds->push($task->assignee_id);

        $notifyOthers = $participantIds
            ->unique()
            ->reject(fn($id) => (int) $id === (int) $user->id || $mentionedIds->contains($id));

        foreach ($notifyOthers as $recipientId) {
            AppNotification::create([
                'user_id' => $recipientId,
                'actor_id' => $user->id,
                'type' => 'comment_added',
                'title' => 'Komentar Baru',
                'message' => "{$user->name} berkomentar di tugas \"{$task->title}\": " . mb_strimwidth($validated['body'], 0, 80, '...'),
                'task_id' => $task->id,
                'project_id' => $task->project_id,
            ]);
        }

        SendNewCommentNotification::dispatch($comment);

        return new TaskCommentResource($comment->load('user'));
    }
}
