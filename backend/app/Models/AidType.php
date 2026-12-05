<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AidType extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['id', 'name', 'name_en', 'unit', 'color', 'min_interval_days'];
}
