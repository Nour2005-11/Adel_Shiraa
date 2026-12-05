<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Organization extends Model
{
    use HasPrefixedId;

    public const ID_PREFIX = 'org';

    protected $fillable = ['id', 'name', 'name_en', 'type', 'status', 'since'];

    protected $casts = ['since' => 'date'];

    public function regions(): BelongsToMany
    {
        return $this->belongsToMany(Region::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'org_id');
    }
}
