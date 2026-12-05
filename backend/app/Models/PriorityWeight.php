<?php

namespace App\Models;

use App\Services\PriorityService;
use Illuminate\Database\Eloquent\Model;

class PriorityWeight extends Model
{
    protected $fillable = ['version', 'weights', 'active', 'created_by'];

    protected $casts = ['weights' => 'array', 'active' => 'bool'];

    public static function current(): self
    {
        return static::where('active', true)->orderByDesc('version')->first()
            ?? new static(['version' => 0, 'weights' => PriorityService::DEFAULT_WEIGHTS]);
    }
}
