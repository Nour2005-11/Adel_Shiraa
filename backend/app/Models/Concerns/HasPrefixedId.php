<?php

namespace App\Models\Concerns;

/**
 * Readable string primary keys in the frontend's style: H-482913, A-103455, P-220871...
 * (PREFIX-######, unique-checked). Seeded reference data may set its own ids.
 */
trait HasPrefixedId
{
    public function initializeHasPrefixedId(): void
    {
        $this->incrementing = false;
        $this->keyType = 'string';
    }

    protected static function bootHasPrefixedId(): void
    {
        static::creating(function ($model) {
            if (! $model->getKey()) {
                do {
                    $id = static::ID_PREFIX.'-'.random_int(100000, 999999);
                } while (static::query()->whereKey($id)->exists());
                $model->{$model->getKeyName()} = $id;
            }
        });
    }
}
