<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Task;
use App\Models\TaskAttachment;
use App\Services\SecureUploadService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;

class TaskAttachmentController extends Controller
{
    use AuthorizesRequests;
    /**
     * Simpan lampiran baru untuk sebuah tugas.
     */
    public function store(Request $request, Task $task, SecureUploadService $uploadService)
    {
        $this->authorize('update', $task);

        $validated = $request->validate([
            'attachment_type' => ['required', Rule::in(['file', 'image', 'link'])],
            'file' => [
                'required_if:attachment_type,file,image',
                'file',
                'max:5120', // 5MB
                'mimes:jpg,jpeg,png,webp,gif,pdf,doc,docx,xls,xlsx,csv,txt,zip',
            ],
            'url' => ['required_if:attachment_type,link', 'url', 'max:2048'],
        ]);

        $user = Auth::user();
        $attachmentData = [
            'task_id' => $task->id,
            'user_id' => $user->id,
            'type' => $validated['attachment_type'],
        ];

        $originalName = 'link';

        if ($request->hasFile('file')) {
            $stored = $uploadService->storeSafeAttachment($request->file('file'), "attachments/{$task->id}");
            $attachmentData['path'] = $stored['path'];
            $attachmentData['original_name'] = $stored['original_name'];
            $attachmentData['type'] = $stored['resolved_type'];
            $originalName = $stored['original_name'];
        } elseif ($validated['attachment_type'] === 'link') {
            $safeUrl = $uploadService->validateSafeUrl($validated['url']);
            $attachmentData['url'] = $safeUrl;
            $attachmentData['original_name'] = $safeUrl;
            $originalName = $safeUrl;
        }

        $attachment = TaskAttachment::create($attachmentData);

        $task->activities()->create([
            'user_id' => $user->id,
            'description' => "menambahkan lampiran: '{$originalName}'"
        ]);

        return response()->json($attachment->load('user'), 201);
    }

    /**
     * Hapus lampiran.
     */
    public function destroy(TaskAttachment $attachment)
    {
        $task = $attachment->task;
        $this->authorize('update', $task);

        $task->activities()->create([
            'user_id' => Auth::id(),
            'description' => "menghapus lampiran: '{$attachment->original_name}'"
        ]);

        if ($attachment->path) {
            Storage::disk('public')->delete($attachment->path);
        }

        $attachment->delete();

        return response()->noContent();
    }
}
