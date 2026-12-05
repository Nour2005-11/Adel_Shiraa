<?php

namespace App\Services;

use App\Models\AidType;
use App\Models\Appointment;
use App\Models\Distribution;
use App\Models\DistributionPeriod;
use App\Models\Household;
use App\Models\User;
use App\Support\ApiException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Distribution programmes, pickup slots and the distribution day (SRS §11.3, §11.5, FR-14, FR-29..32).
 */
class SchedulingService
{
    public function __construct(private AidService $aid, private NotificationService $notifications) {}

    public function create(array $data, User $by): Distribution
    {
        $type = AidType::findOrFail($data['aid_type_id']);

        return DB::transaction(function () use ($data, $by, $type) {
            $d = Distribution::create($data + [
                'org_id' => $data['org_id'] ?? $by->org_id,
                'unit' => $data['unit'] ?? $type->unit,
                'status' => 'draft',
                'created_by' => $by->id,
            ]);
            $this->generatePeriods($d);
            Audit::log('إنشاء برنامج توزيع', 'distribution', $d->id, null, ['title' => $d->title, 'date' => $d->date->toDateString()], null, $by);

            return $d;
        });
    }

    /** FR-29: slots from working hours, slot length and capacity. */
    public function generatePeriods(Distribution $d): void
    {
        $d->periods()->delete();
        $toMin = fn (string $t) => (int) substr($t, 0, 2) * 60 + (int) substr($t, 3, 2);
        $fmt = fn (int $m) => sprintf('%02d:%02d', intdiv($m, 60), $m % 60);
        for ($m = $toMin($d->start_time); $m + $d->slot_minutes <= $toMin($d->end_time); $m += $d->slot_minutes) {
            DistributionPeriod::create([
                'distribution_id' => $d->id, 'from' => $fmt($m), 'to' => $fmt($m + $d->slot_minutes), 'capacity' => $d->slot_capacity,
            ]);
        }
    }

    /**
     * FR-14 / §11.3 step 2: eligible households in the target regions, highest priority first,
     * excluding anyone who received this aid type within its minimum interval, limited by the quantity.
     */
    public function suggested(Distribution $d, ?int $limit = null): Collection
    {
        $type = $d->aidType;
        $max = $limit ?? intdiv($d->quantity, max(1, $d->per_household));

        return Household::active()
            ->whereIn('region_id', $d->region_ids)
            ->whereNotExists(fn ($q) => $q->from('aid_records')->whereColumn('aid_records.household_id', 'households.id')
                ->where('aid_records.aid_type_id', $type->id)->where('aid_records.status', 'delivered')
                ->where('aid_records.delivered_at', '>=', now()->subDays($type->min_interval_days)))
            ->whereNotExists(fn ($q) => $q->from('appointments')->whereColumn('appointments.household_id', 'households.id')
                ->where('appointments.distribution_id', $d->id)->where('appointments.status', 'attended'))
            ->when(Automation::enabled('scheduling'), fn ($q) => $q->orderByDesc('priority_score'), fn ($q) => $q->orderBy('head_name'))
            ->limit($max)
            ->get();
    }

    /**
     * Greedy slot assignment (§11.3 steps 3–5): elderly / disabled first in the earliest slots,
     * then by priority band, grouping the same region (neighbourhood) together; overflow → waitlist.
     * The schedule stays unapproved until a manager approves it (step 6) — no message goes out before that.
     *
     * @param  string[]|null  $householdIds  an approved list; defaults to the suggested list
     */
    public function schedule(Distribution $d, ?array $householdIds = null): array
    {
        if (in_array($d->status, ['done', 'cancelled'])) {
            throw new ApiException('DISTRIBUTION_CLOSED', 'لا يمكن جدولة برنامج منتهٍ أو ملغى.', 409);
        }

        $households = $householdIds
            ? Household::active()->whereIn('id', $householdIds)->get()
            : $this->suggested($d);

        $ordered = $households->sortBy([
            fn ($a, $b) => (int) ($b->elderly + $b->disabled > 0) <=> (int) ($a->elderly + $a->disabled > 0),
            fn ($a, $b) => self::bandRank($b->priority_score) <=> self::bandRank($a->priority_score),
            fn ($a, $b) => strcmp($a->region_id, $b->region_id),
            fn ($a, $b) => $b->priority_score <=> $a->priority_score,
        ])->values();

        return DB::transaction(function () use ($d, $ordered) {
            $d->appointments()->where('status', '!=', 'attended')->delete();
            $periods = $d->periods()->get();
            $slot = 0;
            $used = 0;
            $scheduled = $waitlisted = 0;
            foreach ($ordered as $h) {
                while ($slot < $periods->count() && $used >= $periods[$slot]->capacity) {
                    $slot++;
                    $used = 0;
                }
                $inSlot = $slot < $periods->count();
                Appointment::create([
                    'distribution_id' => $d->id,
                    'period_id' => $inSlot ? $periods[$slot]->id : null,
                    'household_id' => $h->id,
                    'code' => strtoupper(Str::random(6)),
                    'status' => $inSlot ? 'scheduled' : 'waitlisted',
                ]);
                $inSlot ? $scheduled++ : $waitlisted++;
                $used += $inSlot ? 1 : 0;
            }
            $d->update(['status' => 'scheduled', 'schedule_approved_at' => null]);
            Audit::log('توليد جدول المواعيد', 'distribution', $d->id, null, ['scheduled' => $scheduled, 'waitlisted' => $waitlisted]);

            return ['scheduled' => $scheduled, 'waitlisted' => $waitlisted];
        });
    }

    private static function bandRank(int $score): int
    {
        return ['low' => 0, 'medium' => 1, 'high' => 2, 'critical' => 3][PriorityService::band($score)];
    }

    /** §11.3 step 6: a manager approves the schedule, then confirmations / waitlist notices go out. */
    public function approve(Distribution $d, User $by, bool $notify = true): array
    {
        if ($d->appointments()->count() === 0) {
            throw new ApiException('NOT_SCHEDULED', 'لا يوجد جدول لاعتماده. ولّد المواعيد أولًا.', 409);
        }
        $d->update(['schedule_approved_at' => now()]);
        Audit::log('اعتماد جدول المواعيد', 'distribution', $d->id, null, ['approvedAt' => now()->toIso8601String()], null, $by);
        $sent = $notify ? $this->notifications->notifyDistribution($d, $by) : 0;

        return ['messagesQueued' => $sent];
    }

    /** §11.5: confirm pickup → aid record created, priority & coverage update automatically (FR-32). */
    public function attend(Appointment $a, User $by): Appointment
    {
        if ($a->status === 'attended') {
            throw new ApiException('ALREADY_ATTENDED', 'تم تأكيد استلام هذه الأسرة مسبقًا.', 409);
        }
        if ($a->status === 'waitlisted') {
            throw new ApiException('WAITLISTED', 'هذه الأسرة في قائمة الانتظار وليس لها موعد في هذا البرنامج.', 409);
        }
        $d = $a->distribution;
        // A past programme being recorded afterwards keeps its own date (used when back-filling).
        $at = $d->date->isBefore(today()) ? $d->date->copy()->setTimeFromTimeString($a->period?->from ?? $d->start_time) : now();

        return DB::transaction(function () use ($a, $d, $by, $at) {
            $this->aid->record([
                'household_id' => $a->household_id,
                'aid_type_id' => $d->aid_type_id,
                'org_id' => $d->org_id,
                'distribution_id' => $d->id,
                'quantity' => $d->per_household,
                'unit' => $d->unit,
                'delivered_at' => $at,
            ], $by, confirmed: true);
            $a->update(['status' => 'attended', 'attended_at' => $at]);
            if ($d->status === 'scheduled') {
                $d->update(['status' => 'running']);
            }

            return $a;
        });
    }

    /** §11.5: a household that did not come is marked missed and is suggested again next programme. */
    public function markMissed(Appointment $a, User $by): Appointment
    {
        if ($a->status !== 'scheduled') {
            throw new ApiException('NOT_SCHEDULED', 'لا يمكن تعليم هذا الموعد كغياب في حالته الحالية.', 409);
        }
        $a->update(['status' => 'missed']);
        Audit::log('تسجيل عدم حضور', 'appointment', $a->id, null, ['household' => $a->household_id], null, $by);

        return $a;
    }

    /** Edit a programme; slots are regenerated only while nobody is scheduled yet. */
    public function update(Distribution $d, array $data, User $by): Distribution
    {
        $before = $d->only(array_keys($data));
        $d->fill($data)->save();
        $slotFields = ['start_time', 'end_time', 'slot_minutes', 'slot_capacity'];
        if (array_intersect(array_keys($data), $slotFields)) {
            if ($d->appointments()->exists()) {
                $d->periods()->update(['capacity' => $d->slot_capacity]);
            } else {
                $this->generatePeriods($d);
            }
        }
        Audit::log('تعديل برنامج توزيع', 'distribution', $d->id, $before, $d->only(array_keys($data)), null, $by);

        return $d;
    }

    /** End of day: no-shows are marked missed (they are suggested again next programme). */
    public function close(Distribution $d, User $by): array
    {
        $missed = $d->appointments()->where('status', 'scheduled')->update(['status' => 'missed']);
        $d->update(['status' => 'done']);
        Audit::log('إغلاق برنامج توزيع', 'distribution', $d->id, null, ['missed' => $missed], null, $by);

        return ['missed' => $missed];
    }
}
