<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedId;
use Illuminate\Database\Eloquent\Model;

class MessageTemplate extends Model
{
    use HasPrefixedId;

    public const ID_PREFIX = 'T';

    protected $fillable = ['id', 'name', 'channel', 'body', 'variables', 'active'];

    protected $casts = ['variables' => 'array', 'active' => 'bool'];
}
