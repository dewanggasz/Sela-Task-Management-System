<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'username' => $this->username,
            'email' => $this->email,
            'profile_photo_url' => $this->profile_photo_url,
            'role' => $this->role,
            'jabatan' => $this->jabatan,
            'division' => $this->division,
            'permissions' => $this->resolvedPermissions(),
            'has_custom_permissions' => is_array($this->permissions) && count($this->permissions) > 0,
            'preferences' => $this->resolvedPreferences(),
        ];
    }
}
