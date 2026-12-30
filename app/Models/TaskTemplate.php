<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TaskTemplate extends Model
{
    protected $fillable = [
        'user_id',
        'project_id',
        'name',
        'title_template',
        'description',
        'priority',
        'story_points',
        'requires_approval',
        'is_milestone',
        'recurrence_type',
        'default_subtasks',
        'default_label_ids',
        'is_shared',
    ];

    protected $casts = [
        'story_points' => 'float',
        'requires_approval' => 'boolean',
        'is_milestone' => 'boolean',
        'default_subtasks' => 'array',
        'default_label_ids' => 'array',
        'is_shared' => 'boolean',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }
}
