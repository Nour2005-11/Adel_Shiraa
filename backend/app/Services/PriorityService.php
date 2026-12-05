<?php

namespace App\Services;

use App\Models\Household;
use App\Models\PriorityWeight;

/**
 * Transparent priority score (SRS §10.2, FR-21..24):
 *   Priority = 100 × Σ (wᵢ × fᵢ),  Σ wᵢ = 1,  fᵢ ∈ [0,1]
 * The score ranks households; it never excludes anyone from aid.
 */
class PriorityService
{
    /** Weights in percent; must sum to 100 (US-16). */
    public const DEFAULT_WEIGHTS = [
        'days' => 25, 'vulnerable' => 20, 'size' => 15, 'housing' => 15,
        'femaleHead' => 10, 'severity' => 10, 'income' => 5,
    ];

    public const LABELS = [
        'days' => 'الأيام منذ آخر مساعدة', 'vulnerable' => 'الفئات الهشة', 'size' => 'حجم الأسرة',
        'housing' => 'حالة السكن', 'femaleHead' => 'ربة أسرة / يتيم الأب', 'severity' => 'شدة الاحتياج', 'income' => 'الدخل',
    ];

    public const HOUSING_VALUE = ['tent' => 1.0, 'displaced_host' => 0.6, 'rented_damaged' => 0.4, 'owned_safe' => 0.0];

    public const HOUSING_LABEL = ['tent' => 'خيمة / نزوح', 'displaced_host' => 'مستضاف', 'rented_damaged' => 'مستأجر متضرر', 'owned_safe' => 'ملك سليم'];

    /** Income at or above this (ILS / month) counts as a stable income (factor = 0). */
    public const STABLE_INCOME = 2000;

    public static function band(int $score): string
    {
        return match (true) {
            $score >= 75 => 'critical',
            $score >= 50 => 'high',
            $score >= 25 => 'medium',
            default => 'low',
        };
    }

    /**
     * @return array{score:int, factors:array<int,array>}
     */
    public function compute(Household $h, ?array $weights = null): array
    {
        $w = $weights ?? PriorityWeight::current()->weights;
        $clamp = fn (float $v) => max(0.0, min(1.0, $v));
        $days = $h->last_aid_date ? (int) $h->last_aid_date->diffInDays(now(), true) : null;
        $vulnerable = $h->children + $h->elderly + $h->disabled + $h->pregnant + $h->chronic;
        $housing = self::HOUSING_VALUE[$h->housing] ?? 0.0;

        $rows = [
            ['days', $days, $days === null ? 1.0 : $clamp($days / 90),
                $days === null ? 'لم تستلم أي مساعدة' : "{$days} يومًا منذ آخر مساعدة"],
            ['vulnerable', $vulnerable, $clamp($vulnerable / 4), "{$vulnerable} من الفئات الهشة"],
            ['size', $h->members_count, $clamp($h->members_count / 10), "{$h->members_count} فردًا"],
            ['housing', $housing, $housing, self::HOUSING_LABEL[$h->housing] ?? $h->housing],
            ['femaleHead', ($h->female_head || $h->father_orphaned) ? 1 : 0, ($h->female_head || $h->father_orphaned) ? 1.0 : 0.0,
                $h->female_head ? 'ربة أسرة' : ($h->father_orphaned ? 'يتيم الأب' : 'لا')],
            ['severity', $h->severity, $clamp($h->severity / 5), "شدة الاحتياج {$h->severity}/5"],
            ['income', $h->income, $h->income <= 0 ? 1.0 : $clamp(1 - $h->income / self::STABLE_INCOME),
                $h->income <= 0 ? 'بلا دخل' : "{$h->income} شيكل شهريًا"],
        ];

        $factors = array_map(fn ($r) => [
            'key' => $r[0],
            'label' => self::LABELS[$r[0]],
            'weight' => (int) ($w[$r[0]] ?? 0),
            'raw' => $r[1],
            'value' => round($r[2], 3),
            'note' => $r[3],
            'contribution' => round(($w[$r[0]] ?? 0) / 100 * $r[2] * 100, 2),
        ], $rows);

        return ['score' => (int) round(array_sum(array_column($factors, 'contribution'))), 'factors' => $factors];
    }

    /** Recompute and persist the score (an active manual override wins, FR-24). */
    public function refresh(Household $h, ?PriorityWeight $weights = null): Household
    {
        if (! Automation::enabled('priority')) {
            return $h;   // emergency stop: scores frozen, reviewers prioritise manually
        }
        $weights ??= PriorityWeight::current();
        ['score' => $score, 'factors' => $factors] = $this->compute($h, $weights->weights);
        $h->factors = $factors;
        $h->weights_version = $weights->version;
        $h->priority_score = $h->hasActiveOverride() ? (int) $h->override['score'] : $score;
        $h->saveQuietly();

        return $h;
    }

    /** Recompute every active household (after a weights change or nightly, as "days" moves). */
    public function refreshAll(): int
    {
        if (! Automation::enabled('priority')) {
            return 0;
        }
        $weights = PriorityWeight::current();
        $n = 0;
        Household::active()->chunkById(500, function ($chunk) use ($weights, &$n) {
            foreach ($chunk as $h) {
                $this->refresh($h, $weights);
                $n++;
            }
        });

        return $n;
    }
}
