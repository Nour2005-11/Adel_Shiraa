<?php

namespace App\Http\Controllers;

use App\Http\Presenters\Present;
use App\Models\Appointment;
use App\Models\Distribution;
use App\Models\User;
use App\Services\SchedulingService;
use App\Support\Api;
use App\Support\ApiException;
use App\Support\ArabicNormalizer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DistributionController extends Controller
{
    public function __construct(private SchedulingService $scheduling) {}

    private function scoped(User $u)
    {
        return Distribution::query()->when(! $u->isSysAdmin(), fn ($q) => $q->where('org_id', $u->org_id));
    }

    private function find(User $u, string $id): Distribution
    {
        return $this->scoped($u)->with('periods')->findOrFail($id);
    }

    public function index(Request $request): JsonResponse
    {
        $list = $this->scoped($request->user())->with('periods')
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->orderByDesc('date')->get();

        return Api::ok($list->map(fn ($d) => Present::distribution($d)));
    }

    public function show(Request $request, string $id): JsonResponse
    {
        return Api::ok(Present::distribution($this->find($request->user(), $id)));
    }

    /**
     * POST /distributions {title, aidType, quantity, location, regionIds[], date, startHour|startTime,
     *                      endHour|endTime, slotMinutes, capacity, perHousehold?, orgId?}
     */
    public function store(Request $request): JsonResponse
    {
        $in = $request->all();
        foreach (['startHour' => 'startTime', 'endHour' => 'endTime'] as $h => $t) {
            if (isset($in[$h]) && ! isset($in[$t])) {
                $in[$t] = sprintf('%02d:00', (int) $in[$h]);
            }
        }
        $d = validator($in, [
            'title' => 'required|string|max:160',
            'aidType' => 'required|string|exists:aid_types,id',
            'quantity' => 'required|integer|min:1',
            'location' => 'required|string|max:200',
            'regionIds' => 'required|array|min:1',
            'regionIds.*' => 'string|exists:regions,id',
            'date' => 'required|date|after_or_equal:today',
            'startTime' => ['required', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'endTime' => ['required', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/', 'after:startTime'],
            'slotMinutes' => 'required|integer|min:5|max:240',
            'capacity' => 'required|integer|min:1|max:1000',
            'perHousehold' => 'nullable|integer|min:1',
            'orgId' => 'nullable|string|exists:organizations,id',
        ])->validate();
        $user = $request->user();

        $dist = $this->scheduling->create([
            'title' => $d['title'], 'aid_type_id' => $d['aidType'], 'quantity' => $d['quantity'], 'location' => $d['location'],
            'region_ids' => $d['regionIds'], 'date' => $d['date'], 'start_time' => $d['startTime'], 'end_time' => $d['endTime'],
            'slot_minutes' => $d['slotMinutes'], 'slot_capacity' => $d['capacity'], 'per_household' => $d['perHousehold'] ?? 1,
            'org_id' => $user->isSysAdmin() ? ($d['orgId'] ?? $user->org_id) : $user->org_id,
        ], $user);

        return Api::created(Present::distribution($dist->load('periods')));
    }

    /** PATCH /distributions/{id} {title?, quantity?, location?, regionIds?, date?, startTime?, endTime?, slotMinutes?, capacity?, status?} */
    public function update(Request $request, string $id): JsonResponse
    {
        $dist = $this->find($request->user(), $id);
        $time = ['regex:/^([01]\d|2[0-3]):[0-5]\d$/'];
        $d = $request->validate([
            'title' => 'sometimes|string|max:160', 'quantity' => 'sometimes|integer|min:1',
            'location' => 'sometimes|string|max:200', 'regionIds' => 'sometimes|array|min:1', 'regionIds.*' => 'string|exists:regions,id',
            'date' => 'sometimes|date', 'startTime' => ['sometimes', ...$time], 'endTime' => ['sometimes', ...$time],
            'slotMinutes' => 'sometimes|integer|min:5|max:240', 'capacity' => 'sometimes|integer|min:1|max:1000',
            'status' => 'sometimes|in:draft,scheduled,running,done,cancelled',
        ]);
        $map = ['title' => 'title', 'quantity' => 'quantity', 'location' => 'location', 'regionIds' => 'region_ids', 'date' => 'date',
            'startTime' => 'start_time', 'endTime' => 'end_time', 'slotMinutes' => 'slot_minutes', 'capacity' => 'slot_capacity', 'status' => 'status'];
        $data = [];
        foreach ($d as $k => $v) {
            $data[$map[$k]] = $v;
        }
        if (($data['start_time'] ?? $dist->start_time) >= ($data['end_time'] ?? $dist->end_time)) {
            throw new ApiException('INVALID_WINDOW', 'وقت النهاية يجب أن يكون بعد وقت البداية.');
        }
        $dist = $this->scheduling->update($dist, $data, $request->user());

        return Api::ok(Present::distribution($dist->load('periods')));
    }

    /** POST /appointments/{id}/missed — household did not show up. */
    public function missed(Request $request, string $appointmentId): JsonResponse
    {
        $a = Appointment::with(['distribution', 'household', 'period'])->findOrFail($appointmentId);
        $this->find($request->user(), $a->distribution_id);

        return Api::ok(Present::appointment($this->scheduling->markMissed($a, $request->user())->refresh()));
    }

    /** GET /distributions/{id}/suggested — ranked eligible households within the quantity (FR-14). */
    public function suggested(Request $request, string $id): JsonResponse
    {
        $d = $this->find($request->user(), $id);
        $list = $this->scheduling->suggested($d, $request->integer('limit') ?: null);

        return Api::ok($list->map(fn ($h) => Present::household($h, 'masked')), [
            'capacity' => $d->periods->sum('capacity'),
            'maxByQuantity' => intdiv($d->quantity, max(1, $d->per_household)),
        ]);
    }

    /** POST /distributions/{id}/schedule {householdIds?[]} — greedy slot assignment (FR-30). */
    public function schedule(Request $request, string $id): JsonResponse
    {
        $d = $this->find($request->user(), $id);
        $ids = $request->validate(['householdIds' => 'nullable|array', 'householdIds.*' => 'string'])['householdIds'] ?? null;
        $result = $this->scheduling->schedule($d, $ids);

        return Api::ok(Present::distribution($d->refresh()->load('periods')), $result);
    }

    /** POST /distributions/{id}/approve {notify?=true} — approve the schedule, then send messages. */
    public function approve(Request $request, string $id): JsonResponse
    {
        $d = $this->find($request->user(), $id);
        $r = $this->scheduling->approve($d, $request->user(), $request->boolean('notify', true));

        return Api::ok(Present::distribution($d->refresh()->load('periods')), $r);
    }

    /** GET /distributions/{id}/today?q=&periodId=&status= — the distribution-day list (US-23). */
    public function today(Request $request, string $id): JsonResponse
    {
        $d = $this->find($request->user(), $id);
        $q = trim((string) $request->query('q', ''));
        $list = Appointment::with(['household', 'period'])->where('distribution_id', $d->id)
            ->when($request->query('periodId'), fn ($b, $p) => $b->where('period_id', $p))
            ->when($request->query('status'), fn ($b, $s) => $b->where('status', $s))
            ->when($q !== '', fn ($b) => $b->where(fn ($w) => $w->where('code', strtoupper($q))
                ->orWhereHas('household', fn ($h) => $h->where('head_name_norm', 'like', '%'.ArabicNormalizer::normalize($q).'%'))))
            ->get()
            ->sortBy(fn ($a) => ($a->period?->from ?? '99:99').$a->id)->values();

        return Api::ok($list->map(fn ($a) => Present::appointment($a)), ['distribution' => Present::distribution($d)]);
    }

    /** POST /appointments/{id}/attend — confirm pickup; creates the aid record (FR-32). */
    public function attend(Request $request, string $appointmentId): JsonResponse
    {
        $a = Appointment::with(['distribution', 'household', 'period'])->findOrFail($appointmentId);
        $this->find($request->user(), $a->distribution_id);   // org scope

        return Api::ok(Present::appointment($this->scheduling->attend($a, $request->user())->refresh()));
    }

    /** POST /distributions/{id}/attend {code} — confirm by pickup code. */
    public function attendByCode(Request $request, string $id): JsonResponse
    {
        $d = $this->find($request->user(), $id);
        $code = strtoupper($request->validate(['code' => 'required|string|max:12'])['code']);
        $a = Appointment::where('distribution_id', $d->id)->where('code', $code)->first()
            ?? throw new ApiException('CODE_NOT_FOUND', 'رمز الاستلام غير موجود في هذا البرنامج.', 404);

        return Api::ok(Present::appointment($this->scheduling->attend($a, $request->user())->refresh()->load(['household', 'period'])));
    }

    /** POST /distributions/{id}/close — end of day; no-shows become "missed". */
    public function close(Request $request, string $id): JsonResponse
    {
        $d = $this->find($request->user(), $id);
        $r = $this->scheduling->close($d, $request->user());

        return Api::ok(Present::distribution($d->refresh()->load('periods')), $r);
    }
}
