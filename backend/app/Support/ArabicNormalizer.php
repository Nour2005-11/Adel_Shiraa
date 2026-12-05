<?php

namespace App\Support;

/**
 * Arabic text normalization for search and matching (FR-08, SRS §10.1 step 1).
 * Same rules as the frontend's normalizer so client and server agree.
 */
final class ArabicNormalizer
{
    public static function normalize(?string $text): string
    {
        if ($text === null || $text === '') {
            return '';
        }
        $t = mb_strtolower($text, 'UTF-8');
        $t = preg_replace('/[\x{064B}-\x{065F}\x{0670}\x{0640}]/u', '', $t);   // tashkeel + tatweel
        $t = preg_replace('/[أإآٱ]/u', 'ا', $t);
        $t = str_replace(['ى', 'ة', 'ؤ', 'ئ'], ['ي', 'ه', 'و', 'ي'], $t);
        $t = strtr($t, [
            '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
            '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
        ]);
        // "عبد الله" and "عبدالله" are the same name.
        $t = preg_replace('/\bعبد\s+ال/u', 'عبدال', $t);
        $t = preg_replace('/\s+/u', ' ', $t);

        return trim($t);
    }

    public static function digits(?string $text): string
    {
        return preg_replace('/\D/', '', self::normalize($text ?? ''));
    }
}
