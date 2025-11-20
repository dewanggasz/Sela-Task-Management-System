<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Task extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'parent_task_id', // <-- Tambahkan parent_task_id
        'title',
        'description',
        'status',
        'priority',
        'story_points',   // <-- Tambahkan story_points
        'progress_percent', // <-- Tambahkan progress_percent
        'due_date',
    ];

    protected $casts = [
        'due_date' => 'datetime',
        'status' => 'string',
        'story_points' => 'decimal:2', // <-- Tambahkan cast untuk story_points
        'progress_percent' => 'integer', // <-- Tambahkan cast untuk progress_percent
    ];

    /**
     * Relasi ke parent task.
     */
    public function parent(): BelongsTo
    {
        return $this->belongsTo(Task::class, 'parent_task_id');
    }

    /**
     * Relasi ke child tasks (subtasks).
     */
    public function children(): HasMany
    {
        return $this->hasMany(Task::class, 'parent_task_id');
    }

    /**
     * Cek apakah task ini adalah subtask.
     */
    public function isSubtask(): bool
    {
        return !is_null($this->parent_task_id);
    }

    /**
     * Cek apakah task ini memiliki subtasks.
     */
    public function hasSubtasks(): bool
    {
        // Cek relasi tanpa load semua data anak jika tidak perlu
        return $this->children()->exists();
    }


    // --- Relasi yang sudah ada ---

    /**
     * Relasi untuk mendapatkan user yang MEMBUAT tugas.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /**
     * Relasi Many-to-Many untuk mendapatkan semua kolaborator.
     */
    public function collaborators(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'task_user')
                    ->withPivot('permission');
    }

    /**
     * Relasi untuk mendapatkan semua aktivitas tugas.
     */
    public function activities(): HasMany
    {
        return $this->hasMany(TaskActivity::class)->latest();
    }

    /**
     * Relasi untuk mendapatkan semua lampiran tugas.
     */
    public function attachments(): HasMany
    {
        return $this->hasMany(TaskAttachment::class)->latest();
    }

    /**
     * Relasi baru untuk mendapatkan semua komentar tugas.
     */
    public function comments(): HasMany
    {
        return $this->hasMany(TaskComment::class)->latest();
    }
}


