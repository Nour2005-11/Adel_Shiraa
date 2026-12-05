<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Region extends Model
{
    use HasPrefixedId;

    public const ID_PREFIX = 'reg';

    protected $fillable = ['id', 'parent_id', 'name', 'name_en', 'governorate', 'level',
        'center_lat', 'center_lng', 'polygon', 'target_coverage'];

    protected $casts = ['polygon' => 'array', 'center_lat' => 'float', 'center_lng' => 'float'];

    public function organizations(): BelongsToMany
    {
        return $this->belongsToMany(Organization::class);
    }

    public function households(): HasMany
    {
        return $this->hasMany(Household::class);
    }
}
