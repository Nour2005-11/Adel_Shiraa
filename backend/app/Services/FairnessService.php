<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Monthly fairness report (SRS §10.4 "العدالة"): compares priority and coverage across
 * region, head-of-household gender, household size and housing. A group is flagged when its
 * service rate is clearly below the overall rate although its average need (priority) is not lower.
 */
class FairnessService
{
    public const GAP_POINTS = 15;   // percentage points below the overall service rate

    public function build(string $month): array
    {
        $from = CarbonImmutable::createFromFormat('Y-m-d', "$month-01")->startOfDay();
        $to = $from->endOfMonth();

        $served = DB::table('aid_records')->where('status', 'delivered')
            ->whereBetween('delivered_at', [$from, $to])->distinct()->pluck('household_id')->flip();

        $rows = DB::table('households')->where('status', 'active')
            ->get(['id', 'region_id', 'gender', 'female_head', 'members_count', 'housing', 'priority_score']);

        $overall = $this->stats($rows, $served);
        $dimensions = [
            'region' => fn ($h) => $h->region_id,
            'gender' => fn ($h) => $h->female_head ? 'female_head' : ($h->gender ?: 'unknown'),
            'size' => fn ($h) => $h->members_count <= 3 ? '1-3' : ($h->members_count <= 6 ? '4-6' : '7+'),
            'housing' => fn ($h) => $h->housing,
        ];

        $groups = [];
        $flags = [];
        foreach ($dimensions as $dim => $key) {
            foreach ($rows->groupBy($key) as $value => $members) {
                $s = $this->stats($members, $served) + ['dimension' => $dim, 'group' => (string) $value];
                $s['flag'] = $s['households'] >= 5
                    && $s['servedRate'] < $overall['servedRate'] - self::GAP_POINTS
                    && $s['avgPriority'] >= $overall['avgPriority'] - 2;
                if ($s['flag']) {
                    $flags[] = "{$dim}={$value}: خدمة {$s['servedRate']}% مقابل {$overall['servedRate']}% مع متوسط أولوية {$s['avgPriority']}";
                }
                $groups[] = $s;
            }
        }

        return [
            'month' => $month,
            'overall' => $overall,
            'groups' => $groups,
            'flags' => $flags,
            'method' => 'نسبة الأسر المخدومة خلال الشهر ومتوسط مؤشر الأولوية لكل فئة؛ تُعلَّم الفئة إن قلّت خدمتها '.self::GAP_POINTS.' نقطة عن العام مع احتياج غير أقل.',
            'generatedAt' => now()->toIso8601String(),
        ];
    }

    private function stats($rows, $served): array
    {
        $n = $rows->count();
        $s = $rows->filter(fn ($h) => isset($served[$h->id]))->count();
        $critical = $rows->filter(fn ($h) => $h->priority_score >= 75);
        $criticalServed = $critical->filter(fn ($h) => isset($served[$h->id]))->count();

        return [
            'households' => $n,
            'served' => $s,
            'servedRate' => $n ? round($s / $n * 100, 1) : 0,
            'avgPriority' => $n ? round($rows->avg('priority_score'), 1) : 0,
            'critical' => $critical->count(),
            'criticalServedRate' => $critical->count() ? round($criticalServed / $critical->count() * 100, 1) : 0,
        ];
    }
}
