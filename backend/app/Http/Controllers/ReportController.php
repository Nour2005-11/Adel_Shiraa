<?php

namespace App\Http\Controllers;

use App\Models\AidRecord;
use App\Models\DuplicateCandidate;
use App\Models\Household;
use App\Models\Organization;
use App\Models\Region;
use App\Services\CoverageService;
use App\Support\Api;
use App\Support\ApiException;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    public function __construct(private CoverageService $coverage) {}

    /**
     * GET /reports/dashboard?from=&to= — KPIs scoped to the user's role (FR-33, US-24).
     * The period (default: last 30 days) drives "served", coverage, gaps, critical-unserved and the aid mix.
     */
    public function dashboard(Request $request): JsonResponse
    {
        $f = $request->validate(['from' => 'nullable|date', 'to' => 'nullable|date|after_or_equal:from']);
        $user = $request->user();
        $regions = $user->scopeRegionIds();
        // Same freshness rule as coverage (§11.1): cached up to 15 min, dropped on every delivery / registration.
        $key = 'adl.dashboard.'.CoverageService::version().'.'.$user->role.'.'.md5(json_encode([$regions, array_filter($f), now()->toDateString()]));
        [$data, $meta] = Cache::remember($key, now()->addMinutes(config('adl.coverage_cache_minutes')),
            // Plain arrays only: Collections would come back as __PHP_Incomplete_Class (cache.serializable_classes = false).
            fn () => json_decode(json_encode($this->buildDashboard($user, $regions, $f)), true));

        return Api::ok($data, $meta);
    }

    /**
     * GET /public/stats — the three headline totals on the public landing page.
     * No login: aggregate counts only (no names, no per-region figures), cached like the dashboard.
     */
    public function publicStats(): JsonResponse
    {
        $data = Cache::remember('adl.public-stats.'.CoverageService::version(), now()->addMinutes(config('adl.coverage_cache_minutes')),
            fn () => [
                'households' => Household::active()->count(),
                'organizations' => Organization::where('status', 'active')->count(),
                'regions' => Region::count(),
            ]);

        return Api::ok($data);
    }

    private function buildDashboard($user, ?array $regions, array $f): array
    {
        $hh = fn () => Household::active()->when($regions !== null, fn ($q) => $q->whereIn('region_id', $regions));
        $period = $this->coverage->period($f);
        $since = Carbon::parse($period['from'])->startOfDay();
        $until = Carbon::parse($period['to'])->endOfDay();
        $aid = fn () => AidRecord::where('aid_records.status', 'delivered')
            ->when($regions !== null, fn ($q) => $q->whereHas('household', fn ($h) => $h->whereIn('region_id', $regions)));
        $inPeriod = fn () => $aid()->whereBetween('delivered_at', [$since, $until]);

        $registered = $hh()->count();
        $served = $hh()->whereIn('id', $inPeriod()->select('household_id'))->count();
        $coverage = $this->coverage->regions($user, $f);

        $driver = DB::getDriverName();
        $month = match ($driver) {
            'sqlite' => "strftime('%Y-%m', delivered_at)",
            'pgsql' => "to_char(delivered_at, 'YYYY-MM')",
            default => "DATE_FORMAT(delivered_at, '%Y-%m')",
        };
        // Last 12 months: deliveries, distinct households served, and new registrations.
        $since12 = now()->subMonths(11)->startOfMonth();
        $served12 = $aid()->where('delivered_at', '>=', $since12)
            ->selectRaw("$month as month, count(*) as deliveries, count(distinct household_id) as households")
            ->groupBy('month')->get()->keyBy('month');
        $createdMonth = str_replace('delivered_at', 'created_at', $month);
        $registered12 = $hh()->where('created_at', '>=', $since12)
            ->selectRaw("$createdMonth as month, count(*) as c")->groupBy('month')->pluck('c', 'month');
        $monthly = collect(range(11, 0))->map(function ($i) use ($served12, $registered12) {
            $m = now()->subMonths($i)->format('Y-m');

            return [
                'month' => $m,
                'deliveries' => (int) ($served12[$m]->deliveries ?? 0),
                'served' => (int) ($served12[$m]->households ?? 0),
                'registered' => (int) ($registered12[$m] ?? 0),
            ];
        })->values();

        $data = [
            'households' => $registered,
            'served' => $served,
            'coverage' => $registered ? round($served / $registered * 100, 1) : 0,
            'criticalUnserved' => $hh()->where('priority_score', '>=', 75)
                ->whereNotIn('id', $inPeriod()->select('household_id'))->count(),
            'pendingDuplicates' => DuplicateCandidate::where('status', 'pending')->count(),
            'duplicatesDetected' => DuplicateCandidate::count(),
            'gapRegions' => collect($coverage)->filter(fn ($r) => $r['coverage'] !== null && $r['coverage'] < 30)->pluck('id')->values(),
            'priorityBands' => [
                'critical' => $hh()->where('priority_score', '>=', 75)->count(),
                'high' => $hh()->whereBetween('priority_score', [50, 74])->count(),
                'medium' => $hh()->whereBetween('priority_score', [25, 49])->count(),
                'low' => $hh()->where('priority_score', '<', 25)->count(),
            ],
            'monthly' => $monthly,
            'byType' => $inPeriod()->selectRaw('aid_type_id as type, count(*) as c')
                ->groupBy('aid_type_id')->pluck('c', 'type'),
            // Per-region figures for the same period (the dashboard's coverage summary).
            'regions' => $coverage,
        ];

        if ($user->role === 'viewer') {   // aggregated only, small cells hidden (NFR-06)
            $k = config('adl.coverage.k_anonymity');
            array_walk_recursive($data, function (&$v) use ($k) {
                if (is_int($v) && $v > 0 && $v < $k) {
                    $v = null;
                }
            });
        }

        return [$data, ['period' => $period, 'scope' => $regions === null ? 'all' : $regions]];
    }

    /** GET /reports/export?table=households|aid|coverage — CSV (FR-34). Identifiers are never exported. */
    public function export(Request $request): StreamedResponse
    {
        $user = $request->user();
        $table = $request->query('table', 'households');
        $regions = $user->scopeRegionIds();

        [$header, $rows] = match ($table) {
            'households' => [
                ['id', 'head_name', 'region_id', 'members_count', 'housing', 'priority_score', 'last_aid_date', 'created_at'],
                Household::active()->when($regions !== null, fn ($q) => $q->whereIn('region_id', $regions))->orderByDesc('priority_score')
                    ->cursor()->map(fn ($h) => [$h->id, $h->head_name, $h->region_id, $h->members_count, $h->housing,
                        $h->priority_score, $h->last_aid_date?->toDateString(), $h->created_at?->toDateString()]),
            ],
            'aid' => [
                ['id', 'household_id', 'aid_type', 'quantity', 'unit', 'delivered_at', 'org_id', 'status', 'cancel_reason'],
                AidRecord::when($regions !== null, fn ($q) => $q->whereHas('household', fn ($h) => $h->whereIn('region_id', $regions)))
                    ->latest('delivered_at')->cursor()->map(fn ($a) => [$a->id, $a->household_id, $a->aid_type_id, $a->quantity, $a->unit,
                        $a->delivered_at?->toDateTimeString(), $a->org_id, $a->status, $a->cancel_reason]),
            ],
            'coverage' => [
                ['region_id', 'name', 'households', 'served', 'coverage', 'critical_unserved', 'last_distribution'],
                collect($this->coverage->regions($user, $request->only(['from', 'to', 'aidType', 'org'])))->map(fn ($r) => [
                    $r['id'], $r['name'], $r['households'], $r['served'], $r['coverage'], $r['criticalUnserved'], $r['lastDistribution']]),
            ],
            default => throw new ApiException('UNKNOWN_TABLE', 'الجدول غير معروف. القيم المتاحة: households, aid, coverage'),
        };

        return response()->streamDownload(function () use ($header, $rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");   // UTF-8 BOM so Excel shows Arabic correctly
            fputcsv($out, $header);
            foreach ($rows as $r) {
                fputcsv($out, $r);
            }
            fclose($out);
        }, "adl-{$table}-".now()->format('Ymd-His').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
