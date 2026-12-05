<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Distribution extends Model
{
    use HasPrefixedId;

    public const ID_PREFIX = 'P';

    protected $fillable = ['id', 'title', 'org_id', 'aid_type_id', 'quantity', 'unit', 'location', 'region_ids', 'date',
        'start_time', 'end_time', 'slot_minutes', 'slot_capacity', 'per_household', 'status',
        'schedule_approved_at', 'created_by'];

    protected $casts = ['region_ids' => 'array', 'date' => 'date', 'schedule_approved_at' => 'datetime'];

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class, 'org_id');
    }

    public function aidType(): BelongsTo
    {
        return $this->belongsTo(AidType::class);
    }

    public function periods(): HasMany
    {
        return $this->hasMany(DistributionPeriod::class)->orderBy('from');
    }

    public function appointments(): HasMany
    {
        return $this->hasMany(Appointment::class);
    }
}
