<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class DistributionPeriod extends Model
{
    use HasPrefixedId;

    public const ID_PREFIX = 'S';

    public $timestamps = false;

    protected $fillable = ['distribution_id', 'from', 'to', 'capacity'];

    public function appointments(): HasMany
    {
        return $this->hasMany(Appointment::class, 'period_id');
    }
}
