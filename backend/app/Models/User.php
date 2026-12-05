<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedId;
use App\Notifications\AccountLink;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, HasPrefixedId, Notifiable;

    public const ID_PREFIX = 'u';

    /** Roles (SRS §2.4 + the frontend's "manager" programme-manager role). */
    public const ROLES = ['sys_admin', 'org_admin', 'manager', 'reviewer', 'field', 'distribution', 'viewer'];

    protected $fillable = ['id', 'org_id', 'name', 'email', 'phone', 'password', 'role', 'status'];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'locked_until' => 'datetime',
            'last_login_at' => 'datetime',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class, 'org_id');
    }

    public function regions(): BelongsToMany
    {
        return $this->belongsToMany(Region::class, 'user_regions');
    }

    /** Reset links go to the frontend, not to a Laravel web route. */
    public function sendPasswordResetNotification($token): void
    {
        $this->notify(new AccountLink($token, $this->status === 'invited' ? 'invite' : 'reset'));
    }

    public function hasRole(string ...$roles): bool
    {
        return in_array($this->role, $roles, true);
    }

    public function isSysAdmin(): bool
    {
        return $this->role === 'sys_admin';
    }

    /**
     * Region ids this user may see household-level data for (FR-03).
     * null = unrestricted.
     */
    public function scopeRegionIds(): ?array
    {
        return match ($this->role) {
            // viewers never reach household-level endpoints (route RBAC); their aggregates cover everything
            'sys_admin', 'reviewer', 'viewer' => null,
            'field', 'distribution' => $this->regions()->pluck('regions.id')->all(),
            default => $this->organization
                ? $this->organization->regions()->pluck('regions.id')->all()
                : $this->regions()->pluck('regions.id')->all(),
        };
    }
}
