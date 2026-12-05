<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedId;
use Illuminate\Database\Eloquent\Model;

class Need extends Model
{
    use HasPrefixedId;

    public const ID_PREFIX = 'N';

    protected $fillable = ['household_id', 'category', 'severity', 'notes', 'assessed_at'];

    protected $casts = ['assessed_at' => 'datetime'];
}
