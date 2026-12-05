<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedId;
use App\Services\CoverageService;
use App\Support\ArabicNormalizer;
use App\Support\Pii;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Household extends Model
{
    use HasPrefixedId;

    public const ID_PREFIX = 'H';

    public const HOUSING = ['tent', 'displaced_host', 'rented_damaged', 'owned_safe'];

    protected $fillable = [
        'id', 'head_name', 'national_id', 'phone', 'gender', 'birth_date', 'region_id', 'address', 'lat', 'lng',
        'members_count', 'children', 'elderly', 'disabled', 'pregnant', 'chronic', 'housing', 'income',
        'female_head', 'father_orphaned', 'needs', 'severity', 'last_aid_date', 'consent_at', 'status', 'created_by', 'org_id',
    ];

    protected $hidden = ['national_id_hash', 'phone_hash', 'head_name_norm'];

    protected function casts(): array
    {
        return [
            'national_id' => 'encrypted',   // NFR-02: AES-256 at rest
            'phone' => 'encrypted',
            'needs' => 'array',
            'factors' => 'array',
            'override' => 'array',
            'female_head' => 'bool',
            'father_orphaned' => 'bool',
            'birth_date' => 'date',
            'last_aid_date' => 'datetime',
            'consent_at' => 'datetime',
            'lat' => 'float',
            'lng' => 'float',
        ];
    }

    protected static function booted(): void
    {
        static::saved(fn () => CoverageService::invalidate());
        // Keep the search helper columns in sync with the encrypted / free-text values.
        static::saving(function (Household $h) {
            $h->head_name_norm = ArabicNormalizer::normalize($h->head_name);
            if ($h->isDirty('national_id')) {
                $h->national_id_hash = Pii::hash(Pii::normalizeId($h->national_id));
            }
            if ($h->isDirty('phone')) {
                $h->phone_hash = Pii::hash(Pii::normalizePhone($h->phone));
            }
        });
    }

    public function region(): BelongsTo
    {
        return $this->belongsTo(Region::class);
    }

    public function members(): HasMany
    {
        return $this->hasMany(HouseholdMember::class);
    }

    public function needAssessments(): HasMany
    {
        return $this->hasMany(Need::class);
    }

    public function aidRecords(): HasMany
    {
        return $this->hasMany(AidRecord::class);
    }

    public function scopeActive(Builder $q): Builder
    {
        return $q->where('status', 'active');
    }

    /** Restrict to the regions the user is allowed to see (FR-03). */
    public function scopeVisibleTo(Builder $q, User $user): Builder
    {
        $regions = $user->scopeRegionIds();

        return $regions === null ? $q : $q->whereIn('region_id', $regions);
    }

    public function hasActiveOverride(): bool
    {
        $o = $this->override;

        return $o && (empty($o['expiresAt']) || now()->lt($o['expiresAt']));
    }
}
