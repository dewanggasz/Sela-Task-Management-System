<?php

namespace App\Models;

use App\Services\SecureUploadService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Document extends Model
{
    protected $fillable = [
        'folder_id',
        'user_id',
        'title',
        'description',
        'file_path',
        'original_name',
        'file_type',
        'mime_type',
        'file_size',
        'visibility_type',
        'download_count',
    ];

    protected $appends = ['file_url'];

    public function getFileUrlAttribute(): ?string
    {
        return $this->file_path ? SecureUploadService::publicUrl($this->file_path) : null;
    }

    public function folder(): BelongsTo
    {
        return $this->belongsTo(DocumentFolder::class, 'folder_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'document_user', 'document_id', 'user_id')
            ->withPivot('permission')
            ->withTimestamps();
    }
}
