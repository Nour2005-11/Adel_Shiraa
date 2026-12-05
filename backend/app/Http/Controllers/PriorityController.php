<?php

namespace App\Http\Controllers;

use App\Http\Presenters\Present;
use App\Jobs\RecomputePriorities;
use App\Models\Household;
use App\Models\PriorityWeight;
use App\Services\Audit;
use App\Services\PriorityService;
use App\Support\Api;
use App\Support\ApiException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PriorityController extends Controller
{
    public function __construct(private PriorityService $priority) {}

    /** GET /priority?limit=&regionId=&band= — ranked list with breakdown (US-15). */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $bands = ['critical' => [75, 100], 'high' => [50, 74], 'medium' => [25, 49], 'low' => [0, 24]];
        $list = Household::active()->visibleTo($user)
            ->when($request->query('regionId'), fn ($q, $r) => $q->where('region_id', $r))
            ->when($bands[$request->query('band')] ?? null, fn ($q, $b) => $q->whereBetween('priority_score', $b))
            ->orderByDesc('priority_score')
            ->limit(min(500, $request->integer('limit', 12)))
            ->get();
        $level = Present::householdLevel($user);

        return Api::ok($list->map(fn ($h) => Present::household($h, $level)), [
            'weights' => PriorityWeight::current()->weights,
            'weightsVersion' => PriorityWeight::current()->version,
            'distribution' => collect($bands)->map(fn ($b) => Household::active()->visibleTo($user)->whereBetween('priority_score', $b)->count()),
        ]);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $h = Household::visibleTo($request->user())->findOrFail($id);

        return Api::ok([
            'householdId' => $h->id,
            'score' => $h->priority_score,
            'band' => PriorityService::band($h->priority_score),
            'computedScore' => (int) round(collect($h->factors)->sum('contribution')),
            'factors' => $h->factors,
            'weightsVersion' => $h->weights_version,
            'override' => $h->hasActiveOverride() ? $h->override : null,
        ]);
    }

    /** POST /households/{id}/priority/override {score, reason, expiresAt?} (FR-24). */
    public function override(Request $request, string $id): JsonResponse
    {
        $d = $request->validate([
            'score' => 'required|integer|min:0|max:100',
            'reason' => 'required|string|min:5|max:1000',
            'expiresAt' => 'nullable|date|after:now',
        ]);
        $h = Household::findOrFail($id);
        $before = $h->priority_score;
        $h->override = [
            'score' => $d['score'], 'reason' => $d['reason'], 'by' => $request->user()->name, 'byId' => $request->user()->id,
            'at' => now()->toIso8601String(), 'expiresAt' => $d['expiresAt'] ?? now()->addDays(30)->toIso8601String(),
        ];
        $h->save();
        $this->priority->refresh($h);
        Audit::log('تجاوز مؤشر الأولوية', 'household', $h->id, ['score' => $before], ['score' => $d['score']], $d['reason']);

        return Api::ok(Present::household($h));
    }

    public function clearOverride(Request $request, string $id): JsonResponse
    {
        $h = Household::findOrFail($id);
        $reason = $request->validate(['reason' => 'required|string|min:5'])['reason'];
        $h->override = null;
        $h->save();
        $this->priority->refresh($h);
        Audit::log('إلغاء تجاوز الأولوية', 'household', $h->id, null, ['score' => $h->priority_score], $reason);

        return Api::ok(Present::household($h));
    }

    /** GET /priority/overrides — the override report (US-17). */
    public function overrides(): JsonResponse
    {
        $list = Household::whereNotNull('override')->get()->filter->hasActiveOverride()->values();

        return Api::ok($list->map(fn ($h) => [
            'household' => Present::household($h, 'masked'),
            'computedScore' => (int) round(collect($h->factors)->sum('contribution')),
            'override' => $h->override,
        ]));
    }

    public function weights(): JsonResponse
    {
        $current = PriorityWeight::current();

        return Api::ok([
            'version' => $current->version,
            'weights' => $current->weights,
            'labels' => PriorityService::LABELS,
            'history' => PriorityWeight::orderByDesc('version')->limit(20)->get()->map(fn ($w) => [
                'version' => $w->version, 'weights' => $w->weights, 'active' => $w->active,
                'createdBy' => $w->created_by, 'createdAt' => $w->created_at?->toIso8601String(),
            ]),
        ]);
    }

    /** POST /admin/priority-weights {weights:{days,vulnerable,...}} — sum must be 100; new version; recompute (US-16). */
    public function saveWeights(Request $request): JsonResponse
    {
        $keys = array_keys(PriorityService::DEFAULT_WEIGHTS);
        $rules = ['weights' => 'required|array'];
        foreach ($keys as $k) {
            $rules["weights.$k"] = 'required|integer|min:0|max:100';
        }
        $w = array_map('intval', array_intersect_key($request->validate($rules)['weights'], array_flip($keys)));
        if (array_sum($w) !== 100) {
            throw new ApiException('WEIGHTS_SUM', 'مجموع الأوزان يجب أن يساوي 100% (الحالي '.array_sum($w).'%).', 422, ['sum' => array_sum($w)]);
        }
        $old = PriorityWeight::current();
        $new = DB::transaction(function () use ($w, $request) {
            PriorityWeight::where('active', true)->update(['active' => false]);

            return PriorityWeight::create([
                'version' => (int) PriorityWeight::max('version') + 1, 'weights' => $w, 'active' => true, 'created_by' => $request->user()->id,
            ]);
        });
        // Small installs recompute inline; with a real queue the recompute runs in the background.
        $count = config('queue.default') === 'sync' ? $this->priority->refreshAll() : tap('queued', fn () => RecomputePriorities::dispatch());
        Audit::log('تعديل أوزان العوامل', 'weights', 'v'.$new->version, $old->weights, $w, $request->input('reason'));

        return Api::ok(['version' => $new->version, 'weights' => $w], ['recomputed' => $count]);
    }
}
