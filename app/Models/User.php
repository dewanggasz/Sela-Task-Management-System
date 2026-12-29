<?php

namespace App\Models;

use App\Support\Permissions;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\HasApiTokens;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = [
        'name',
        'username',
        'email',
        'password',
        'role',
        'permissions',
        'preferences',
        'jabatan',
        'division',
        'profile_photo_path',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected $appends = [
        'profile_photo_url',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'permissions' => 'array',
            'preferences' => 'array',
        ];
    }

    public function getProfilePhotoUrlAttribute(): string
    {
        if ($this->profile_photo_path) {
            if (str_starts_with($this->profile_photo_path, 'preset:')) {
                $presetId = preg_replace('/[^a-z0-9_-]/', '', substr($this->profile_photo_path, 7));
                return "/avatars/{$presetId}.svg";
            }
            return Storage::disk('public')->url($this->profile_photo_path);
        }

        return 'https://ui-avatars.com/api/?name=' . urlencode($this->name ?? 'User') . '&color=1F4D3A&background=E6F0EA';
    }

    public function createdTasks(): HasMany
    {
        return $this->hasMany(Task::class, 'user_id');
    }

    public function assignedTasks(): HasMany
    {
        return $this->hasMany(Task::class, 'assignee_id');
    }

    public function projects(): BelongsToMany
    {
        return $this->belongsToMany(Project::class, 'project_user')
            ->withPivot('role')
            ->withTimestamps();
    }

    public function appNotifications(): HasMany
    {
        return $this->hasMany(AppNotification::class, 'user_id')->latest();
    }

    public function journals(): HasMany
    {
        return $this->hasMany(Journal::class);
    }

    public function announcements(): HasMany
    {
        return $this->hasMany(Announcement::class, 'user_id');
    }

    public function hasAdminPrivileges(): bool
    {
        return in_array($this->role, ['admin', 'semi_admin']);
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function resolvedPermissions(): array
    {
        $defaults = Permissions::defaultsForRole($this->role ?? 'employee');
        if ($this->isAdmin()) {
            return $defaults;
        }
        $custom = is_array($this->permissions) ? $this->permissions : [];
        $resolved = [];
        foreach ($defaults as $key => $defaultVal) {
            $resolved[$key] = array_key_exists($key, $custom) ? (bool) $custom[$key] : $defaultVal;
        }
        return $resolved;
    }

    public function hasPermission(string $permission): bool
    {
        if ($this->isAdmin()) {
            return true;
        }
        $resolved = $this->resolvedPermissions();
        return (bool) ($resolved[$permission] ?? false);
    }

    public function resolvedPreferences(): array
    {
        $defaults = Permissions::defaultPreferences();
        $custom = is_array($this->preferences) ? $this->preferences : [];
        return array_merge($defaults, array_intersect_key($custom, $defaults));
    }
}
