<?php

namespace App\Services;

use App\Models\Region;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Coverage per region (SRS §11.1, FR-25..28):
 *   coverage = households served in the period ÷ registered households × 100
 * "Served" = at least one delivered aid record (of the chosen type / org) in the period.
 */
class CoverageService
{
    public static function band(?float $coverage): ?string
    {
        if ($coverage === null) {
            return null;
        }

        return match (true) {
            $coverage < 30 => 'critical',
            $coverage < 50 => 'weak',
            $coverage < 70 => 'medium',
            default => 'good',
        };
    }

    /**
     * @param  array{from?:string,to?:string,aidType?:string,org?:string}  $f
     */
    public function regions(User $user, array $f = []): array
    {
        // §11.1: refreshed every 15 minutes or immediately after any delivery / registration (version bump).
        $key = 'adl.coverage.'.self::version().'.'.($user->role === 'viewer' ? 'agg' : 'full').'.'
            .md5(json_encode(array_filter($f)).now()->format('Y-m-d'));

        // Plain arrays only: the cache refuses to unserialize objects (cache.serializable_classes = false).
        return Cache::remember($key, now()->addMinutes(config('adl.coverage_cache_minutes')),
            fn () => json_decode(json_encode($this->compute($user, $f)), true));
    }

    public static function version(): int
    {
        return (int) Cache::get('adl.coverage.version', 1);
    }

    /** Called from model events: invalidates every cached coverage figure at once. */
    public static function invalidate(): void
    {
        Cache::forever('adl.coverage.version', self::version() + 1);
    }

    private function compute(User $user, array $f): array
    {
        $to = isset($f['to']) ? CarbonImmutable::parse($f['to'])->endOfDay() : CarbonImmutable::now();
        $from = isset($f['from']) ? CarbonImmutable::parse($f['from'])->startOfDay()
            : $to->subDays(config('adl.coverage.default_period_days'));
        $aidType = $f['aidType'] ?? null;
        $org = $f['org'] ?? null;
        $kMin = config('adl.coverage.k_anonymity');
        $aggregatedOnly = $user->role === 'viewer';

        $registered = DB::table('households')->where('status', 'active')
            ->groupBy('region_id')->selectRaw('region_id, count(*) as c')->pluck('c', 'region_id');

        $servedSub = DB::table('aid_records')->select('household_id')->distinct()
            ->where('status', 'delivered')->whereBetween('delivered_at', [$from, $to])
            ->when($aidType, fn ($q) => $q->where('aid_type_id', $aidType))
            ->when($org, fn ($q) => $q->where('org_id', $org));

        $served = DB::table('households')->where('status', 'active')
            ->whereIn('id', $servedSub)->groupBy('region_id')->selectRaw('region_id, count(*) as c')->pluck('c', 'region_id');

        $criticalUnserved = DB::table('households')->where('status', 'active')
            ->where('priority_score', '>=', 75)->whereNotIn('id', $servedSub)
            ->groupBy('region_id')->selectRaw('region_id, count(*) as c')->pluck('c', 'region_id');

        $lastDistribution = DB::table('aid_records')->join('households', 'households.id', '=', 'aid_records.household_id')
            ->where('aid_records.status', 'delivered')
            ->groupBy('households.region_id')->selectRaw('households.region_id as rid, max(aid_records.delivered_at) as last_at')->pluck('last_at', 'rid');

        $orgsActive = DB::table('aid_records')->join('households', 'households.id', '=', 'aid_records.household_id')
            ->where('aid_records.status', 'delivered')->whereBetween('aid_records.delivered_at', [$from, $to])
            ->select('households.region_id', 'aid_records.org_id')->distinct()->get()
            ->groupBy('region_id')->map(fn ($g) => $g->pluck('org_id')->values());

        return Region::with('organizations:id')->orderBy('name')->get()->map(function (Region $r) use (
            $registered, $served, $criticalUnserved, $lastDistribution, $orgsActive, $aggregatedOnly, $kMin
        ) {
            $total = (int) ($registered[$r->id] ?? 0);
            $srv = (int) ($served[$r->id] ?? 0);
            $coverage = $total > 0 ? round($srv / $total * 100, 1) : null;
            $hidden = $aggregatedOnly && $total < $kMin;   // NFR-06: k-anonymity for viewers

            return [
                'id' => $r->id,
                'name' => $r->name,
                'nameEn' => $r->name_en,
                'governorate' => $r->governorate,
                'center' => [$r->center_lat, $r->center_lng],
                'polygon' => $r->polygon,
                'targetCoverage' => $r->target_coverage,
                'boundary' => ! empty($r->polygon),
                'insufficientData' => $hidden,
                'households' => $hidden ? null : $total,
                'served' => $hidden ? null : $srv,
                'coverage' => $hidden ? null : $coverage,
                'band' => $hidden ? null : self::band($coverage),
                'criticalUnserved' => $hidden ? null : (int) ($criticalUnserved[$r->id] ?? 0),
                'lastDistribution' => isset($lastDistribution[$r->id]) ? substr($lastDistribution[$r->id], 0, 10) : null,
                'orgs' => $orgsActive[$r->id] ?? $r->organizations->pluck('id')->values(),
            ];
        })->all();
    }

    public function period(array $f): array
    {
        $to = isset($f['to']) ? CarbonImmutable::parse($f['to']) : CarbonImmutable::now();
        $from = isset($f['from']) ? CarbonImmutable::parse($f['from']) : $to->subDays(config('adl.coverage.default_period_days'));

        return ['from' => $from->toDateString(), 'to' => $to->toDateString()];
    }
}
