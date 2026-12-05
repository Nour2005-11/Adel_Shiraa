<?php

namespace App\Support;

/**
 * Helpers for personal identifiers (NFR-02): values are stored encrypted, and a
 * keyed HMAC is stored next to them so exact lookups never need decryption.
 */
final class Pii
{
    public static function hash(?string $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        $key = config('adl.pii_hmac_key') ?: config('app.key');

        return hash_hmac('sha256', $value, $key);
    }

    public static function normalizeId(?string $id): string
    {
        return ArabicNormalizer::digits($id);
    }

    /** 059-911 2340 / +970599112340 / ٠٥٩٩١١٢٣٤٠ -> 0599112340 */
    public static function normalizePhone(?string $phone): string
    {
        $d = ArabicNormalizer::digits($phone);
        foreach (['00970', '00972', '970', '972'] as $cc) {
            if (str_starts_with($d, $cc) && strlen($d) > 9) {
                return '0'.substr($d, strlen($cc));
            }
        }

        return $d;
    }

    /** 0599112340 -> 059•••2340 (for lists and SMS logs). */
    public static function maskPhone(?string $phone): ?string
    {
        $d = self::normalizePhone($phone);
        if (strlen($d) < 7) {
            return $phone ? '•••' : null;
        }

        return substr($d, 0, 3).'•••'.substr($d, -4);
    }

    public static function maskId(?string $id): ?string
    {
        $d = self::normalizeId($id);

        return strlen($d) < 4 ? ($id ? '•••' : null) : str_repeat('•', strlen($d) - 3).substr($d, -3);
    }
}
