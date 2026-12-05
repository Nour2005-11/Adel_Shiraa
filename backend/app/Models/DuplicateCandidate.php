<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DuplicateCandidate extends Model
{
    use HasPrefixedId;

    public const ID_PREFIX = 'D';

    protected $fillable = ['household_a', 'household_b', 'score', 'reasons', 'status',
        'reviewed_by', 'reviewed_at', 'decision_note'];

    protected $casts = ['reasons' => 'array', 'reviewed_at' => 'datetime'];

    public function left(): BelongsTo
    {
        return $this->belongsTo(Household::class, 'household_a');
    }

    public function right(): BelongsTo
    {
        return $this->belongsTo(Household::class, 'household_b');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
