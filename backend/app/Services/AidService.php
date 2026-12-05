<?php

namespace App\Services;

use App\Models\AidRecord;
use App\Models\AidType;
use App\Models\Household;
use App\Models\User;
use App\Support\ApiException;
use Illuminate\Support\Facades\DB;

/** Recording and cancelling deliveries (FR-12, FR-13, FR-15). */
class AidService
{
    public function __construct(private PriorityService $priority) {}

    /** The household's last delivery of this type inside the type's minimum interval, if any. */
    public function recentSameType(string $householdId, AidType $type, ?string $exceptId = null): ?AidRecord
    {
        return AidRecord::where('household_id', $householdId)
            ->where('aid_type_id', $type->id)
            ->where('status', 'delivered')
            ->where('delivered_at', '>=', now()->subDays($type->min_interval_days))
            ->when($exceptId, fn ($q) => $q->where('id', '!=', $exceptId))
            ->latest('delivered_at')
            ->first();
    }

    /**
     * @param  bool  $confirmed  the user saw the "already received recently" warning and chose to continue
     */
    public function record(array $data, User $by, bool $confirmed = false): AidRecord
    {
        $household = Household::active()->findOrFail($data['household_id']);
        $type = AidType::findOrFail($data['aid_type_id']);

        if (! $confirmed && ($recent = $this->recentSameType($household->id, $type))) {
            throw new ApiException('RECENT_SAME_AID', "استلمت الأسرة «{$type->name}» بتاريخ {$recent->delivered_at->toDateString()} — ضمن الحد الأدنى ({$type->min_interval_days} يومًا). أعد الإرسال مع confirm=true للمتابعة.", 409, [
                'lastDeliveredAt' => $recent->delivered_at->toIso8601String(),
                'minIntervalDays' => $type->min_interval_days,
                'aidRecordId' => $recent->id,
            ]);
        }

        return DB::transaction(function () use ($data, $by, $household, $type, $confirmed) {
            $aid = AidRecord::create([
                'household_id' => $household->id,
                'org_id' => $data['org_id'] ?? $by->org_id,
                'aid_type_id' => $type->id,
                'distribution_id' => $data['distribution_id'] ?? null,
                'quantity' => $data['quantity'],
                'unit' => $data['unit'] ?? $type->unit,
                'delivered_at' => $data['delivered_at'] ?? now(),
                'delivered_by' => $by->id,
                'status' => 'delivered',
            ]);
            if (! $household->last_aid_date || $aid->delivered_at->gt($household->last_aid_date)) {
                $household->last_aid_date = $aid->delivered_at;
                $household->save();
            }
            $this->priority->refresh($household);
            Audit::log('تسجيل تسليم مساعدة', 'aid', $aid->id, null,
                ['household' => $household->id, 'type' => $type->id, 'quantity' => $aid->quantity, 'warningOverridden' => $confirmed], null, $by);

            return $aid;
        });
    }

    /** Soft cancel with a mandatory reason; nothing is deleted (US-11). */
    public function cancel(AidRecord $aid, string $reason, User $by): AidRecord
    {
        if ($aid->status === 'cancelled') {
            throw new ApiException('ALREADY_CANCELLED', 'هذا التسليم ملغى مسبقًا.', 409);
        }

        return DB::transaction(function () use ($aid, $reason, $by) {
            $aid->update(['status' => 'cancelled', 'cancel_reason' => $reason, 'cancelled_by' => $by->id]);
            $h = $aid->household;
            $h->last_aid_date = AidRecord::where('household_id', $h->id)->where('status', 'delivered')->max('delivered_at');
            $h->save();
            $this->priority->refresh($h);
            Audit::log('إلغاء تسليم مسجّل', 'aid', $aid->id, ['status' => 'delivered'], ['status' => 'cancelled'], $reason, $by);

            return $aid;
        });
    }
}
