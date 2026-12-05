<?php

namespace App\Models;

use App\Models\Concerns\HasPrefixedId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SmsMessage extends Model
{
    use HasPrefixedId;

    public const ID_PREFIX = 'M';

    protected $fillable = ['household_id', 'distribution_id', 'template_id', 'channel', 'phone', 'body',
        'status', 'provider', 'provider_ref', 'attempts', 'sent_at'];

    protected $casts = ['phone' => 'encrypted', 'sent_at' => 'datetime'];

    public function household(): BelongsTo
    {
        return $this->belongsTo(Household::class);
    }

    public function template(): BelongsTo
    {
        return $this->belongsTo(MessageTemplate::class, 'template_id');
    }
}
