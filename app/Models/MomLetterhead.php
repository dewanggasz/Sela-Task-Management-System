<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class MomLetterhead extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'name',
        'mode',
        'full_page_path',
        'header_path',
        'footer_path',
        'margin_top_mm',
        'margin_bottom_mm',
        'margin_x_mm',
        'is_default',
    ];

    protected $casts = [
        'margin_top_mm' => 'integer',
        'margin_bottom_mm' => 'integer',
        'margin_x_mm' => 'integer',
        'is_default' => 'boolean',
    ];

    protected $appends = [
        'full_page_url',
        'header_url',
        'footer_url',
    ];

    public function getFullPageUrlAttribute(): ?string
    {
        return $this->full_page_path ? Storage::disk('public')->url($this->full_page_path) : null;
    }

    public function getHeaderUrlAttribute(): ?string
    {
        return $this->header_path ? Storage::disk('public')->url($this->header_path) : null;
    }

    public function getFooterUrlAttribute(): ?string
    {
        return $this->footer_path ? Storage::disk('public')->url($this->footer_path) : null;
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
