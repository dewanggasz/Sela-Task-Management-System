<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Task extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'user_id',
        'project_id',
        'column_id',
        'assignee_id',
        'parent_task_id',
        'title',
        'description',
        'status',
        'requires_approval',
        'review_status',
        'priority',
        'is_milestone',
        'recurrence_type',
        'recurrence_interval',
        'recurrence_end_date',
        'recurrence_parent_id',
        'recurrence_spawned_at',
        'start_date',
        'story_points',
        'progress_percent',
        'position',
        'due_date',
        'submitted_at',
        'submitted_by',
        'reviewed_at',
        'reviewed_by',
        'review_note',
        'revision_count',
        'completed_at',
        'archived_at',
    ];

    protected $casts = [
        'start_date' => 'datetime',
        'due_date' => 'datetime',
        'submitted_at' => 'datetime',
        'reviewed_at' => 'datetime',
        'completed_at' => 'datetime',
        'archived_at' => 'datetime',
        'recurrence_end_date' => 'date',
        'recurrence_spawned_at' => 'datetime',
        'requires_approval' => 'boolean',
        'is_milestone' => 'boolean',
        'recurrence_interval' => 'integer',
        'status' => 'string',
        'review_status' => 'string',
        'story_points' => 'decimal:2',
        'progress_percent' => 'integer',
        'position' => 'integer',
        'revision_count' => 'integer',
    ];

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function column(): BelongsTo
    {
        return $this->belongsTo(ProjectColumn::class, 'column_id');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function labels(): BelongsToMany
    {
        return $this->belongsToMany(Label::class, 'label_task');
    }

    /**
     * Tugas-tugas yang harus selesai terlebih dahulu sebelum tugas ini (Blocked by).
     */
    public function dependencies(): BelongsToMany
    {
        return $this->belongsToMany(Task::class, 'task_dependencies', 'task_id', 'depends_on_task_id')
            ->withTimestamps();
    }

    /**
     * Tugas-tugas yang bergantung pada tugas ini (Blocking).
     */
    public function dependents(): BelongsToMany
    {
        return $this->belongsToMany(Task::class, 'task_dependencies', 'depends_on_task_id', 'task_id')
            ->withTimestamps();
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(Task::class, 'parent_task_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(Task::class, 'parent_task_id')->orderBy('position')->orderBy('created_at');
    }

    public function isSubtask(): bool
    {
        return !is_null($this->parent_task_id);
    }

    public function hasSubtasks(): bool
    {
        return $this->children()->exists();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function collaborators(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'task_user')
            ->withPivot('permission');
    }

    public function activities(): HasMany
    {
        return $this->hasMany(TaskActivity::class)->latest();
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(TaskAttachment::class)->latest();
    }

    public function comments(): HasMany
    {
        return $this->hasMany(TaskComment::class)->latest();
    }

    public function customFieldValues(): HasMany
    {
        return $this->hasMany(TaskCustomFieldValue::class);
    }
}
