<?php

namespace App\Http\Resources;

use App\Http\Resources\Api\V1\UserResource;
use App\Http\Resources\Api\V1\TaskAttachmentResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TaskResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $authUser = $request->user();
        $canManageSchedule = $authUser ? $authUser->can('manageSchedule', $this->resource) : false;
        $canApprove = $authUser ? $authUser->can('approve', $this->resource) : false;

        return [
            'id' => $this->id,
            'title' => $this->title,
            'description' => $this->description,
            'status' => $this->status,
            'requires_approval' => (bool) $this->requires_approval,
            'review_status' => $this->review_status ?? 'none',
            'review_note' => $this->review_note,
            'revision_count' => (int) ($this->revision_count ?? 0),
            'priority' => $this->priority,
            'is_milestone' => (bool) $this->is_milestone,
            'recurrence_type' => $this->recurrence_type ?? 'none',
            'recurrence_interval' => (int) ($this->recurrence_interval ?? 1),
            'recurrence_end_date' => $this->recurrence_end_date?->format('Y-m-d'),
            'recurrence_parent_id' => $this->recurrence_parent_id,
            'start_date' => $this->start_date?->format('c'),
            'due_date' => $this->due_date?->format('c'),
            'submitted_at' => $this->submitted_at?->toISOString(),
            'reviewed_at' => $this->reviewed_at?->toISOString(),
            'completed_at' => $this->completed_at?->toISOString(),
            'archived_at' => $this->archived_at?->toISOString(),
            'deleted_at' => $this->deleted_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'story_points' => $this->story_points,
            'task_weight' => $this->story_points,
            'progress_percent' => $this->progress_percent,
            'position' => $this->position ?? 0,
            'project_id' => $this->project_id,
            'column_id' => $this->column_id,
            'assignee_id' => $this->assignee_id,
            'parent_task_id' => $this->parent_task_id,

            // Flags izin agar UI langsung sinkron dengan Policy backend
            'can_manage_schedule' => $canManageSchedule,
            'can_approve' => $canApprove,
            'is_blocked' => $this->relationLoaded('dependencies')
                ? $this->dependencies->contains(fn($dep) => !in_array($dep->status, ['completed', 'cancelled'], true))
                : false,

            'project' => $this->whenLoaded('project', function () {
                return $this->project ? [
                    'id' => $this->project->id,
                    'name' => $this->project->name,
                    'color' => $this->project->color,
                ] : null;
            }),

            'column' => $this->whenLoaded('column', function () {
                return $this->column ? [
                    'id' => $this->column->id,
                    'name' => $this->column->name,
                    'status_mapping' => $this->column->status_mapping,
                    'color' => $this->column->color,
                ] : null;
            }),

            'user' => UserResource::make($this->whenLoaded('user')),
            'assignee' => UserResource::make($this->whenLoaded('assignee')),
            'submitter' => UserResource::make($this->whenLoaded('submitter')),
            'reviewer' => UserResource::make($this->whenLoaded('reviewer')),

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

            'labels' => $this->whenLoaded('labels', function () {
                return $this->labels->map(fn($label) => [
                    'id' => $label->id,
                    'name' => $label->name,
                    'color' => $label->color,
                ]);
            }),

            'custom_field_values' => $this->whenLoaded('customFieldValues', function () {
                return $this->customFieldValues->map(fn($v) => [
                    'custom_field_id' => $v->custom_field_id,
                    'field_name' => $v->relationLoaded('customField') ? $v->customField?->name : null,
                    'field_type' => $v->relationLoaded('customField') ? $v->customField?->field_type : null,
                    'value' => $v->value,
                ]);
            }),

            'dependencies' => $this->whenLoaded('dependencies', function () {
                return $this->dependencies->map(fn($dep) => [
                    'id' => $dep->id,
                    'title' => $dep->title,
                    'status' => $dep->status,
                    'due_date' => $dep->due_date?->format('c'),
                ]);
            }),

            'dependents' => $this->whenLoaded('dependents', function () {
                return $this->dependents->map(fn($dep) => [
                    'id' => $dep->id,
                    'title' => $dep->title,
                    'status' => $dep->status,
                ]);
            }),

            'attachments' => TaskAttachmentResource::collection($this->whenLoaded('attachments')),
            'cover_image_url' => $this->whenLoaded('attachments', function () {
                $firstImg = $this->attachments->first(fn($att) => $att->type === 'image');
                return $firstImg ? $firstImg->file_url : null;
            }),
            'attachment_count' => $this->whenLoaded('attachments', fn() => $this->attachments->count()),

            'parent' => $this->whenLoaded('parent', function () {
                return $this->parent ? [
                    'id' => $this->parent->id,
                    'title' => $this->parent->title,
                ] : null;
            }),

            'children' => $this->whenLoaded('children', function () {
                return $this->children->map(fn($child) => [
                    'id' => $child->id,
                    'title' => $child->title,
                    'description' => $child->description,
                    'status' => $child->status,
                    'review_status' => $child->review_status ?? 'none',
                    'priority' => $child->priority,
                    'start_date' => $child->start_date?->format('c'),
                    'due_date' => $child->due_date?->format('c'),
                    'created_at' => $child->created_at?->toISOString(),
                    'completed_at' => $child->completed_at?->toISOString(),
                    'story_points' => $child->story_points,
                    'task_weight' => $child->story_points,
                    'progress_percent' => $child->progress_percent,
                    'position' => $child->position ?? 0,
                    'parent_task_id' => $child->parent_task_id,
                    'project_id' => $child->project_id,
                    'assignee_id' => $child->assignee_id,
                    'user' => $child->relationLoaded('user') && $child->user ? [
                        'id' => $child->user->id,
                        'name' => $child->user->name,
                        'email' => $child->user->email,
                        'profile_photo_url' => $child->user->profile_photo_url,
                    ] : null,
                    'assignee' => $child->relationLoaded('assignee') && $child->assignee ? [
                        'id' => $child->assignee->id,
                        'name' => $child->assignee->name,
                        'email' => $child->assignee->email,
                        'profile_photo_url' => $child->assignee->profile_photo_url,
                    ] : null,
                    'collaborators' => $child->relationLoaded('collaborators') ? $child->collaborators->map(fn($u) => [
                        'id' => $u->id,
                        'name' => $u->name,
                        'email' => $u->email,
                        'permission' => $u->pivot->permission,
                        'profile_photo_url' => $u->profile_photo_url,
                    ]) : [],
                    'labels' => $child->relationLoaded('labels') ? $child->labels->map(fn($l) => [
                        'id' => $l->id,
                        'name' => $l->name,
                        'color' => $l->color,
                    ]) : [],
                ]);
            }),
        ];
    }
}
