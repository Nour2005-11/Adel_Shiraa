<?php

namespace App\Http\Controllers;

use App\Http\Presenters\Present;
use App\Models\AidRecord;
use App\Models\Household;
use App\Services\AidService;
use App\Support\Api;
use App\Support\ArabicNormalizer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AidController extends Controller
{
    public function __construct(private AidService $aid) {}

    /** GET /aid-records?q=&type=&regionId=&orgId=&status=&from=&to=&page=&pageSize= */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $regions = $user->scopeRegionIds();
        $q = trim((string) $request->query('q', ''));
        $query = AidRecord::with('household:id,head_name,region_id')
            ->when($regions !== null, fn ($b) => $b->whereHas('household', fn ($h) => $h->whereIn('region_id', $regions)))
            ->when($request->query('type'), fn ($b, $t) => $b->where('aid_type_id', $t))
            ->when($request->query('orgId'), fn ($b, $o) => $b->where('org_id', $o))
            ->when($request->query('status'), fn ($b, $s) => $b->where('status', $s))
            ->when($request->query('regionId'), fn ($b, $r) => $b->whereHas('household', fn ($h) => $h->where('region_id', $r)))
            ->when($request->query('from'), fn ($b, $f) => $b->where('delivered_at', '>=', $f))
            ->when($request->query('to'), fn ($b, $t) => $b->where('delivered_at', '<=', $t.' 23:59:59'))
            ->when($q !== '', fn ($b) => $b->where(fn ($w) => $w->where('id', $q)
                ->orWhereHas('household', fn ($h) => $h->where('head_name_norm', 'like', '%'.ArabicNormalizer::normalize($q).'%'))))
            ->latest('delivered_at');

        return Api::page($query->paginate(min(1000, $request->integer('pageSize', 12))), fn ($a) => Present::aid($a));
    }

    /**
     * POST /aid-records {householdId, type, quantity, unit?, date?, orgId?, distributionId?, confirm?}
     * 409 RECENT_SAME_AID when the same type was received within its minimum interval (FR-13);
     * resend with confirm=true to record anyway.
     */
    public function store(Request $request): JsonResponse
    {
        $d = $request->validate([
            'householdId' => 'required|string|exists:households,id',
            'type' => 'required|string|exists:aid_types,id',
            'quantity' => 'required|numeric|min:0.01',
            'unit' => 'nullable|string|max:20',
            'date' => 'nullable|date|before_or_equal:now',
            'orgId' => 'nullable|string|exists:organizations,id',
            'distributionId' => 'nullable|string|exists:distributions,id',
        ]);
        $user = $request->user();
        Household::visibleTo($user)->findOrFail($d['householdId']);
        $orgId = $user->isSysAdmin() ? ($d['orgId'] ?? $user->org_id) : $user->org_id;

        $aid = $this->aid->record([
            'household_id' => $d['householdId'], 'aid_type_id' => $d['type'], 'quantity' => $d['quantity'],
            'unit' => $d['unit'] ?? null, 'delivered_at' => $d['date'] ?? null, 'org_id' => $orgId,
            'distribution_id' => $d['distributionId'] ?? null,
        ], $user, $request->boolean('confirm'));

        return Api::created(Present::aid($aid->load('household')));
    }

    /** POST /aid-records/{id}/cancel {reason} — soft cancel (FR-15). */
    public function cancel(Request $request, string $id): JsonResponse
    {
        $reason = $request->validate(['reason' => 'required|string|min:5|max:500'])['reason'];
        $aid = AidRecord::findOrFail($id);

        return Api::ok(Present::aid($this->aid->cancel($aid, $reason, $request->user())->load('household')));
    }
}
