<?php

namespace App\Support;

/**
 * String similarity helpers used by duplicate detection (SRS §10.1 step 3).
 * All functions work on Unicode code points, not bytes.
 */
final class Similarity
{
    /** Sørensen–Dice coefficient over character bigrams. */
    public static function dice(string $a, string $b): float
    {
        if ($a === '' || $b === '') {
            return 0.0;
        }
        if ($a === $b) {
            return 1.0;
        }
        $grams = function (string $s): array {
            $c = mb_str_split($s);
            $g = [];
            for ($i = 0; $i < count($c) - 1; $i++) {
                $g[$c[$i].$c[$i + 1]] = true;
            }

            return $g;
        };
        $x = $grams($a);
        $y = $grams($b);
        if (! $x || ! $y) {
            return 0.0;
        }

        return 2 * count(array_intersect_key($x, $y)) / (count($x) + count($y));
    }

    public static function jaroWinkler(string $a, string $b): float
    {
        $s1 = mb_str_split($a);
        $s2 = mb_str_split($b);
        $l1 = count($s1);
        $l2 = count($s2);
        if ($l1 === 0 || $l2 === 0) {
            return 0.0;
        }
        if ($a === $b) {
            return 1.0;
        }
        $window = max(0, intdiv(max($l1, $l2), 2) - 1);
        $m1 = array_fill(0, $l1, false);
        $m2 = array_fill(0, $l2, false);
        $matches = 0;
        for ($i = 0; $i < $l1; $i++) {
            for ($j = max(0, $i - $window); $j < min($l2, $i + $window + 1); $j++) {
                if (! $m2[$j] && $s1[$i] === $s2[$j]) {
                    $m1[$i] = $m2[$j] = true;
                    $matches++;
                    break;
                }
            }
        }
        if ($matches === 0) {
            return 0.0;
        }
        $t = 0;
        $k = 0;
        for ($i = 0; $i < $l1; $i++) {
            if ($m1[$i]) {
                while (! $m2[$k]) {
                    $k++;
                }
                if ($s1[$i] !== $s2[$k]) {
                    $t++;
                }
                $k++;
            }
        }
        $jaro = ($matches / $l1 + $matches / $l2 + ($matches - $t / 2) / $matches) / 3;
        $prefix = 0;
        for ($i = 0; $i < min(4, $l1, $l2) && $s1[$i] === $s2[$i]; $i++) {
            $prefix++;
        }

        return $jaro + $prefix * 0.1 * (1 - $jaro);
    }

    /** Name similarity: best of whole-string Jaro-Winkler and bigram Dice. */
    public static function name(string $a, string $b): float
    {
        return max(self::jaroWinkler($a, $b), self::dice($a, $b));
    }

    /**
     * ID similarity: 1 for exact, 0.8 for one/two wrong digits or one swapped pair, else 0.
     */
    public static function nationalId(string $a, string $b): float
    {
        if ($a === '' || $b === '') {
            return 0.0;
        }
        if ($a === $b) {
            return 1.0;
        }
        if (strlen($a) !== strlen($b)) {
            return 0.0;
        }
        $diff = [];
        for ($i = 0; $i < strlen($a); $i++) {
            if ($a[$i] !== $b[$i]) {
                $diff[] = $i;
            }
        }

        // One or two wrong digits, which also covers one swapped pair (SRS: "خطأ رقم أو رقمين متبادلين").
        return count($diff) <= 2 ? 0.8 : 0.0;
    }
}
