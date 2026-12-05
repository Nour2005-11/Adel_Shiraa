<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedId;
use Illuminate\Database\Eloquent\Model;

class HouseholdMember extends Model
{
    use HasPrefixedId;

    public const ID_PREFIX = 'MB';

    protected $fillable = ['household_id', 'name', 'age', 'gender', 'relation',
        'disability', 'chronic_illness', 'pregnant_or_nursing'];

    protected $casts = ['disability' => 'bool', 'chronic_illness' => 'bool', 'pregnant_or_nursing' => 'bool'];
}
