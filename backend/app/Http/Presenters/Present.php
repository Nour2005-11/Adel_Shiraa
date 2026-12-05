<?php

namespace App\Http\Presenters;

use App\Models\AidRecord;
use App\Models\AidType;
use App\Models\Appointment;
use App\Models\AuditLog;
use App\Models\Distribution;
use App\Models\DuplicateCandidate;
use App\Models\Household;
use App\Models\Organization;
use App\Models\Region;
use App\Models\SmsMessage;
use App\Models\User;
use App\Services\DuplicateService;
use App\Services\PriorityService;
use App\Support\Pii;

/**
 * JSON shapes returned to the React app. Field names are camelCase and match
 * the frontend's existing data model (headName, regionId, priorityScore, factors...).
 */
final class Present
{
    private static array $names = [];

    private static function name(string $model, ?string $id): ?string
    {
        if (! $id) {
            return null;
        }
        $column = $model === Household::class ? 'head_name' : 'name';

        return self::$names[$model][$id] ??= $model::whereKey($id)->value($column);
    }

    /**
     * @param  string  $level  full | partial (distribution staff) | masked (identifiers hidden)
     */
    public static function household(Household $h, string $level = 'full'): array
    {
        $base = [
            'id' => $h->id,
            'headName' => $h->head_name,
            'regionId' => $h->region_id,
            'regionName' => self::name(Region::class, $h->region_id),
            'address' => $h->address,
            'membersCount' => $h->members_count,
            'priorityScore' => $h->priority_score,
            'priorityBand' => PriorityService::band($h->priority_score),
            'lastAidDate' => $h->last_aid_date?->toIso8601String(),
            'status' => $h->status,
        ];
        if ($level === 'partial') {
            return $base;
        }

        return $base + [
            'nationalId' => $level === 'masked' ? Pii::maskId($h->national_id) : $h->national_id,
            'phone' => $level === 'masked' ? Pii::maskPhone($h->phone) : $h->phone,
            'gender' => $h->gender,
            'birthDate' => $h->birth_date?->toDateString(),
            'location' => $h->lat ? ['lat' => $h->lat, 'lng' => $h->lng] : null,
            'children' => $h->children,
            'elderly' => $h->elderly,
            'disabled' => $h->disabled,
            'pregnant' => $h->pregnant,
            'chronic' => $h->chronic,
            'housing' => $h->housing,
            'income' => $h->income,
            'femaleHead' => $h->female_head,
            'fatherOrphaned' => $h->father_orphaned,
            'orgId' => $h->org_id,
            'createdBy' => self::name(User::class, $h->created_by),
            'needs' => $h->needs ?? [],
            'severity' => $h->severity,
            'consent' => $h->consent_at !== null,
            'consentAt' => $h->consent_at?->toIso8601String(),
            'factors' => $h->factors ?? [],
            'weightsVersion' => $h->weights_version,
            'override' => $h->hasActiveOverride() ? $h->override : null,
            'mergedInto' => $h->merged_into,
            'createdAt' => $h->created_at?->toIso8601String(),
            'updatedAt' => $h->updated_at?->toIso8601String(),
            'members' => $h->relationLoaded('members') ? $h->members->map(fn ($m) => [
                'id' => $m->id, 'name' => $m->name, 'age' => $m->age, 'gender' => $m->gender, 'relation' => $m->relation,
                'disability' => $m->disability, 'chronicIllness' => $m->chronic_illness, 'pregnantOrNursing' => $m->pregnant_or_nursing,
            ])->values() : null,
        ];
    }

    public static function householdLevel(User $u): string
    {
        return match ($u->role) {
            'distribution' => 'partial',
            'manager' => 'masked',
            default => 'full',
        };
    }

    public static function aid(AidRecord $a): array
    {
        return [
            'id' => $a->id,
            'householdId' => $a->household_id,
            'householdName' => $a->relationLoaded('household') ? $a->household?->head_name : self::name(Household::class, $a->household_id),
            'regionId' => $a->relationLoaded('household') ? $a->household?->region_id : null,
            'type' => $a->aid_type_id,
            'typeName' => self::name(AidType::class, $a->aid_type_id),
            'quantity' => $a->quantity,
            'unit' => $a->unit,
            'date' => $a->delivered_at?->toIso8601String(),
            'orgId' => $a->org_id,
            'orgName' => self::name(Organization::class, $a->org_id),
            'distributionId' => $a->distribution_id,
            'site' => $a->distribution_id ? (self::$names['site'][$a->distribution_id] ??= Distribution::whereKey($a->distribution_id)->value('location')) : null,
            'employee' => self::name(User::class, $a->delivered_by),
            'employeeId' => $a->delivered_by,
            'status' => $a->status,
            'cancelReason' => $a->cancel_reason,
        ];
    }

    public static function distribution(Distribution $d, bool $withPeriods = true): array
    {
        $counts = $d->appointments()->selectRaw('status, count(*) c')->groupBy('status')->pluck('c', 'status');
        $booked = $withPeriods ? $d->appointments()->whereIn('status', ['scheduled', 'attended', 'missed'])
            ->selectRaw('period_id, count(*) c')->groupBy('period_id')->pluck('c', 'period_id') : collect();

        return [
            'id' => $d->id,
            'title' => $d->title,
            'aidType' => $d->aid_type_id,
            'aidTypeName' => self::name(AidType::class, $d->aid_type_id),
            'quantity' => $d->quantity,
            'unit' => $d->unit,
            'perHousehold' => $d->per_household,
            'location' => $d->location,
            'regionIds' => $d->region_ids,
            'date' => $d->date->toDateString(),
            'startTime' => $d->start_time,
            'endTime' => $d->end_time,
            'slotMinutes' => $d->slot_minutes,
            'capacity' => $d->slot_capacity,
            'orgId' => $d->org_id,
            'orgName' => self::name(Organization::class, $d->org_id),
            'status' => $d->status,
            'scheduleApproved' => $d->schedule_approved_at !== null,
            'invited' => (int) (($counts['scheduled'] ?? 0) + ($counts['attended'] ?? 0) + ($counts['missed'] ?? 0)),
            'attended' => (int) ($counts['attended'] ?? 0),
            'missed' => (int) ($counts['missed'] ?? 0),
            'waitlisted' => (int) ($counts['waitlisted'] ?? 0),
            'periods' => $withPeriods ? $d->periods->map(fn ($p) => [
                'id' => $p->id, 'from' => $p->from, 'to' => $p->to, 'capacity' => $p->capacity, 'booked' => (int) ($booked[$p->id] ?? 0),
            ])->values() : null,
        ];
    }

    public static function appointment(Appointment $a): array
    {
        return [
            'id' => $a->id,
            'distributionId' => $a->distribution_id,
            'periodId' => $a->period_id,
            'from' => $a->period?->from,
            'to' => $a->period?->to,
            'code' => $a->code,
            'status' => $a->status,
            'attendedAt' => $a->attended_at?->toIso8601String(),
            'household' => $a->household ? self::household($a->household, 'partial') + [
                'elderly' => $a->household->elderly, 'disabled' => $a->household->disabled,
            ] : null,
        ];
    }

    public static function duplicate(DuplicateCandidate $c, string $level = 'full'): array
    {
        return [
            'id' => $c->id,
            'score' => $c->score,
            'classification' => DuplicateService::classify($c->score),
            'reasons' => $c->reasons,
            'left' => $c->left ? self::household($c->left, $level) : null,
            'right' => $c->right ? self::household($c->right, $level) : null,
            'status' => $c->status,
            'createdAt' => $c->created_at?->toIso8601String(),
            'decidedBy' => self::name(User::class, $c->reviewed_by),
            'decidedAt' => $c->reviewed_at?->toIso8601String(),
            'decisionReason' => $c->decision_note,
        ];
    }

    public static function user(User $u): array
    {
        return [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'phone' => $u->phone,
            'role' => $u->role,
            'orgId' => $u->org_id,
            'orgName' => self::name(Organization::class, $u->org_id),
            'regionIds' => $u->regions()->pluck('regions.id')->values(),
            'status' => $u->status,
            'lastLogin' => $u->last_login_at?->toIso8601String(),
        ];
    }

    public static function organization(Organization $o): array
    {
        return [
            'id' => $o->id,
            'name' => $o->name,
            'nameEn' => $o->name_en,
            'type' => $o->type,
            'status' => $o->status,
            'users' => $o->users_count ?? $o->users()->count(),
            'regions' => $o->regions()->pluck('regions.id')->values(),
            'since' => $o->since?->toDateString(),
        ];
    }

    public static function audit(AuditLog $a): array
    {
        return [
            'id' => 'aud_'.$a->id,
            'at' => $a->created_at?->toIso8601String(),
            'actor' => $a->actor_name,
            'actorId' => $a->actor_id,
            'role' => $a->role,
            'action' => $a->action,
            'entity' => $a->entity,
            'entityId' => $a->entity_id,
            'before' => $a->before,
            'after' => $a->after,
            'reason' => $a->reason,
        ];
    }

    public static function message(SmsMessage $m): array
    {
        return [
            'id' => $m->id,
            'householdId' => $m->household_id,
            'householdName' => $m->household?->head_name,
            'phone' => Pii::maskPhone($m->phone),
            'templateId' => $m->template_id,
            'templateName' => $m->template?->name,
            'channel' => $m->channel,
            'body' => $m->body,
            'status' => $m->status,
            'provider' => $m->provider,
            'attempts' => $m->attempts,
            'sentAt' => ($m->sent_at ?? $m->created_at)?->toIso8601String(),
            'distributionId' => $m->distribution_id,
        ];
    }
}
