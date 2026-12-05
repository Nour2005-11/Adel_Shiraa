<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Appointment extends Model
{
    use HasPrefixedId;

    public const ID_PREFIX = 'AP';

    protected $fillable = ['distribution_id', 'period_id', 'household_id', 'code', 'status', 'attended_at'];

    protected $casts = ['attended_at' => 'datetime'];

    public function household(): BelongsTo
    {
        return $this->belongsTo(Household::class);
    }

    public function distribution(): BelongsTo
    {
        return $this->belongsTo(Distribution::class);
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(DistributionPeriod::class, 'period_id');
    }
}
