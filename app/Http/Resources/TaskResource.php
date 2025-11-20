<?php

namespace App\Http\Resources;

// Impor resource lain yang dibutuhkan
use App\Http\Resources\Api\V1\UserResource;
use App\Http\Resources\Api\V1\TaskAttachmentResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TaskResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'description' => $this->description,
            'status' => $this->status,
            'priority' => $this->priority,
            'due_date' => $this->due_date?->format('c'), // Format ISO 8601 UTC
            'created_at' => $this->created_at->toISOString(), // Kirim ISO 8601
            'updated_at' => $this->updated_at->toISOString(), // Kirim ISO 8601
            'story_points' => $this->story_points, // Tambahkan story_points
            'progress_percent' => $this->progress_percent, // Tambahkan progress_percent

            // --- Data Relasi ---
            'user' => UserResource::make($this->whenLoaded('user')),
            'collaborators' => $this->whenLoaded('collaborators', function () {
                return $this->collaborators->map(function ($user) {
                    return [
                        'id' => $user->id,
                        'name' => $user->name,
                        'email' => $user->email,
                        'permission' => $user->pivot->permission,
                        'profile_photo_url' => $user->profile_photo_url,
                    ];
                });
            }),
            'attachments' => TaskAttachmentResource::collection($this->whenLoaded('attachments')),

            // --- TAMBAHKAN BAGIAN INI ---
            'parent_task_id' => $this->parent_task_id,
            'parent' => $this->whenLoaded('parent', function () {
                // Hanya sertakan info dasar parent
                return [
                    'id' => $this->parent->id,
                    'title' => $this->parent->title,
                ];
            }),
             // Format children (jika di-load)
             'children' => $this->whenLoaded('children', function () {
                 // Gunakan TaskResource rekursif agar format konsisten, TAPI hati-hati infinite loop
                 // Opsi lebih aman: format manual info dasar
                 return $this->children->map(fn($child) => [
                     'id' => $child->id,
                     'title' => $child->title,
                     'status' => $child->status,
                     'story_points' => $child->story_points,
                     'progress_percent' => $child->progress_percent,
                     // Tambahkan field lain jika perlu, tapi hindari relasi balik ke parent di sini
                 ]);
                 // ATAU Gunakan TaskResource rekursif JIKA Anda yakin tidak ada infinite loop
                 // return TaskResource::collection($this->children);
             }),
            // --- AKHIR BAGIAN TAMBAHAN ---
        ];
    }
}

