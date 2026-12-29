<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class MeetingNote extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'project_id',
        'title',
        'meeting_date',
        'meeting_time',
        'location',
        'info_header_label',
        'attendees',
        'summary',
        'topics',
        'action_items',
        'evidence_images',
        'theme',
        'font_family',
        'letterhead_id',
        'show_action_items_in_pdf',
        'is_shared',
    ];

    protected $casts = [
        'meeting_date' => 'date:Y-m-d',
        'attendees' => 'array',
        'topics' => 'array',
        'action_items' => 'array',
        'evidence_images' => 'array',
        'show_action_items_in_pdf' => 'boolean',
        'is_shared' => 'boolean',
    ];

    /**
     * Selalu kembalikan URL storage publik yang valid (baik untuk data baru maupun data lama).
     */
    public function getEvidenceImagesAttribute($value): array
    {
        $items = is_string($value) ? json_decode($value, true) : $value;
        if (!is_array($items)) {
            return [];
        }

        /** @var \Illuminate\Filesystem\FilesystemAdapter $disk */
        $disk = Storage::disk('public');

        return array_map(function ($img) use ($disk) {
            if (is_array($img) && !empty($img['path'])) {
                $img['url'] = $disk->url($img['path']);
            }
            return $img;
        }, $items);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function letterhead(): BelongsTo
    {
        return $this->belongsTo(MomLetterhead::class, 'letterhead_id');
    }
}
