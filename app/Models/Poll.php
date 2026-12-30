<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Poll extends Model
{
    protected $fillable = [
        'user_id',
        'title',
        'description',
        'allow_multiple',
        'is_anonymous',
        'audience_type',
        'status',
        'closes_at',
        'closed_at',
    ];

    protected $casts = [
        'allow_multiple' => 'boolean',
        'is_anonymous' => 'boolean',
        'closes_at' => 'datetime',
        'closed_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function options(): HasMany
    {
        return $this->hasMany(PollOption::class)->orderBy('position');
    }

    public function participants(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'poll_participants', 'poll_id', 'user_id')
            ->withTimestamps();
    }

    public function votes(): HasMany
    {
        return $this->hasMany(PollVote::class);
    }
}
