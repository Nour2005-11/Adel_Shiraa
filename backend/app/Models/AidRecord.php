<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedId;
use App\Services\CoverageService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AidRecord extends Model
{
    use HasPrefixedId;

    public const ID_PREFIX = 'A';

    protected static function booted(): void
    {
        // Coverage figures change with every delivery / cancellation (§11.1).
        static::saved(fn () => CoverageService::invalidate());
    }

    protected $fillable = ['household_id', 'org_id', 'aid_type_id', 'distribution_id', 'quantity', 'unit',
        'delivered_at', 'delivered_by', 'status', 'cancel_reason', 'cancelled_by'];

    protected $casts = ['delivered_at' => 'datetime', 'quantity' => 'float'];

    public function household(): BelongsTo
    {
        return $this->belongsTo(Household::class);
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class, 'org_id');
    }

    public function deliveredBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'delivered_by');
    }
}
