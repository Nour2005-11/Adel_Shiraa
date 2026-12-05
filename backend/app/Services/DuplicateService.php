<?php

namespace App\Services;

use App\Models\AidRecord;
use App\Models\Appointment;
use App\Models\DuplicateCandidate;
use App\Models\Household;
use App\Models\HouseholdMember;
use App\Models\Need;
use App\Models\User;
use App\Support\ApiException;
use App\Support\ArabicNormalizer;
use App\Support\Pii;
use App\Support\Similarity;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Rule-based record linkage (SRS §10.1, FR-16..20):
 * normalize → block → per-field similarity → weighted score → classify.
 * Nothing is ever merged automatically: candidates wait for a reviewer.
 */
class DuplicateService
{
    /** Field weights (SRS §10.1 step 4). Missing fields are dropped and the rest re-normalized. */
    public const WEIGHTS = ['nationalId' => 0.35, 'name' => 0.25, 'phone' => 0.15, 'birthDate' => 0.10, 'members' => 0.10, 'address' => 0.05];

    public function __construct(private PriorityService $priority) {}

    /**
     * Compare a (possibly unsaved) record against one stored household.
     *
     * @return array{score:int, reasons:array<int,array{label:string,weight:int}>}
     */
    public function compare(array $a, Household $b): array
    {
        $sims = [];
        $reasons = [];

        $idA = Pii::normalizeId($a['national_id'] ?? null);
        $idB = Pii::normalizeId($b->national_id);
        if ($idA !== '' && $idB !== '') {
            $sims['nationalId'] = Similarity::nationalId($idA, $idB);
        }

        $nameA = ArabicNormalizer::normalize($a['head_name'] ?? '');
        $sims['name'] = Similarity::name($nameA, $b->head_name_norm ?: ArabicNormalizer::normalize($b->head_name));

        $phA = Pii::normalizePhone($a['phone'] ?? null);
        $phB = Pii::normalizePhone($b->phone);
        if ($phA !== '' && $phB !== '') {
            $sims['phone'] = $phA === $phB ? 1.0 : (substr($phA, -6) === substr($phB, -6) ? 0.6 : 0.0);
        }

        if (! empty($a['birth_date']) && $b->birth_date) {
            $sims['birthDate'] = substr((string) $a['birth_date'], 0, 10) === $b->birth_date->toDateString() ? 1.0 : 0.0;
        }

        if (! empty($a['members_count'])) {
            $diff = abs((int) $a['members_count'] - $b->members_count);
            $sims['members'] = $diff === 0 ? 1.0 : ($diff === 1 ? 0.5 : 0.0);
        }

        if (! empty($a['address']) && $b->address) {
            $sims['address'] = Similarity::dice(ArabicNormalizer::normalize($a['address']), ArabicNormalizer::normalize($b->address));
        }

        $total = array_sum(array_intersect_key(self::WEIGHTS, $sims));
        $score = 0.0;
        foreach ($sims as $field => $s) {
            $points = self::WEIGHTS[$field] / $total * $s * 100;
            $score += $points;
            if ($s >= 0.5 && $points >= 1) {
                $reasons[] = ['label' => $this->reasonLabel($field, $s), 'weight' => (int) round($points)];
            }
        }
        usort($reasons, fn ($x, $y) => $y['weight'] <=> $x['weight']);

        return ['score' => (int) round($score), 'reasons' => $reasons];
    }

    private function reasonLabel(string $field, float $s): string
    {
        return match ($field) {
            'nationalId' => $s >= 1 ? 'رقم الهوية متطابق' : 'هوية بفارق رقم أو رقمين',
            'name' => 'اسم متشابه '.round($s * 100).'%',
            'phone' => $s >= 1 ? 'نفس رقم الهاتف' : 'آخر 6 أرقام من الهاتف متطابقة',
            'birthDate' => 'نفس تاريخ الميلاد',
            'members' => $s >= 1 ? 'عدد أفراد الأسرة متطابق' : 'عدد أفراد الأسرة متقارب',
            'address' => 'عنوان متشابه',
        };
    }

    /**
     * Blocking (SRS §10.1 step 2): only compare records sharing the region, the
     * first two letters of the first and last name, the national-id hash or the last 6 phone digits.
     */
    public function block(array $a, ?string $excludeId = null): Collection
    {
        $tokens = explode(' ', ArabicNormalizer::normalize($a['head_name'] ?? ''));
        $first = mb_substr($tokens[0] ?? '', 0, 2);
        $last = mb_substr(end($tokens) ?: '', 0, 2);
        $idHash = Pii::hash(Pii::normalizeId($a['national_id'] ?? null));
        $phHash = Pii::hash(Pii::normalizePhone($a['phone'] ?? null));

        return Household::active()
            ->when($excludeId, fn ($q) => $q->where('id', '!=', $excludeId))
            ->where(function ($q) use ($a, $first, $last, $idHash, $phHash) {
                if ($idHash) {
                    $q->orWhere('national_id_hash', $idHash);
                }
                if ($phHash) {
                    $q->orWhere('phone_hash', $phHash);
                }
                if (! empty($a['region_id'])) {
                    $q->orWhere('region_id', $a['region_id']);
                }
                if ($first !== '' && $last !== '') {
                    $q->orWhere(fn ($q) => $q->where('head_name_norm', 'like', $first.'%')
                        ->where('head_name_norm', 'like', '% '.$last.'%'));
                }
            })
            ->limit(2000)
            ->get();
    }

    /**
     * Live check while registering (US-14): the 3 closest records.
     *
     * @return array<int, array{household:Household, score:int, reasons:array}>
     */
    public function findSimilar(array $a, ?string $excludeId = null, int $limit = 3): array
    {
        if (! Automation::enabled('duplicates')) {
            return [];   // emergency stop: manual checking only
        }
        $min = (int) round(config('adl.duplicates.alert_threshold') * 100);
        $local = $this->block($a, $excludeId);

        // Prefer the Python matching service (SRS §10.5); fall back to the same rules in PHP.
        $remote = app(AiClient::class)->match($a, $local);
        if ($remote !== null) {
            $byId = $local->keyBy('id');

            return collect($remote)
                ->filter(fn ($r) => $r['score'] >= $min && $byId->has($r['id']))
                ->sortByDesc('score')->take($limit)
                ->map(fn ($r) => ['household' => $byId[$r['id']], 'score' => $r['score'], 'reasons' => $r['reasons']])
                ->values()->all();
        }

        return $local
            ->map(fn (Household $h) => ['household' => $h] + $this->compare($a, $h))
            ->filter(fn ($r) => $r['score'] >= $min)
            ->sortByDesc('score')
            ->take($limit)
            ->values()
            ->all();
    }

    /**
     * Scores for a record against candidates: Python service first, PHP rules as fallback.
     *
     * @return array<string, array{score:int, reasons:array}>
     */
    public function scoreAgainst(array $a, Collection $candidates): array
    {
        $remote = app(AiClient::class)->match($a, $candidates);
        if ($remote !== null) {
            return collect($remote)->keyBy('id')->map(fn ($r) => ['score' => $r['score'], 'reasons' => $r['reasons']])->all();
        }

        return $candidates->mapWithKeys(fn (Household $h) => [$h->id => $this->compare($a, $h)])->all();
    }

    /**
     * Store review candidates for a saved household (FR-16, FR-20). Pairs that
     * a reviewer already decided are never re-opened.
     */
    public function scan(Household $h): int
    {
        if (! Automation::enabled('duplicates')) {
            return 0;
        }
        $min = (int) round(config('adl.duplicates.review_threshold') * 100);
        $attrs = $h->only(['head_name', 'region_id', 'address', 'members_count']) + [
            'national_id' => $h->national_id, 'phone' => $h->phone, 'birth_date' => $h->birth_date?->toDateString(),
        ];
        $created = 0;
        $candidates = $this->block($attrs, $h->id);
        $scores = $this->scoreAgainst($attrs, $candidates);
        foreach ($candidates as $other) {
            $r = $scores[$other->id] ?? ['score' => 0, 'reasons' => []];
            if ($r['score'] < $min) {
                continue;
            }
            [$x, $y] = strcmp($h->id, $other->id) < 0 ? [$h->id, $other->id] : [$other->id, $h->id];
            $pair = DuplicateCandidate::firstOrNew(['household_a' => $x, 'household_b' => $y]);
            if ($pair->exists && $pair->status !== 'pending') {
                continue;
            }
            $created += $pair->exists ? 0 : 1;
            $pair->fill(['score' => $r['score'], 'reasons' => $r['reasons'], 'status' => 'pending'])->save();
        }

        return $created;
    }

    public static function classify(int $score): string
    {
        return match (true) {
            $score >= config('adl.duplicates.likely_threshold') * 100 => 'likely',
            $score >= config('adl.duplicates.review_threshold') * 100 => 'review',
            default => 'none',
        };
    }

    /**
     * Merge (US-13): keep the primary record, re-link aid, members, needs and
     * appointments, and mark the other record as merged (never deleted).
     */
    public function merge(DuplicateCandidate $c, string $keepId, string $note, User $by): DuplicateCandidate
    {
        if ($c->status !== 'pending') {
            throw new ApiException('ALREADY_DECIDED', 'تم اتخاذ قرار بشأن هذا الزوج مسبقًا.', 409);
        }
        if (! in_array($keepId, [$c->household_a, $c->household_b], true)) {
            throw new ApiException('INVALID_PRIMARY', 'السجل الأساسي يجب أن يكون أحد السجلين.');
        }
        $dropId = $keepId === $c->household_a ? $c->household_b : $c->household_a;

        DB::transaction(function () use ($c, $keepId, $dropId, $note, $by) {
            $keep = Household::lockForUpdate()->findOrFail($keepId);
            $drop = Household::lockForUpdate()->findOrFail($dropId);
            $moved = AidRecord::where('household_id', $dropId)->update(['household_id' => $keepId]);
            HouseholdMember::where('household_id', $dropId)->update(['household_id' => $keepId]);
            Need::where('household_id', $dropId)->update(['household_id' => $keepId]);
            $keepDistributions = Appointment::where('household_id', $keepId)->pluck('distribution_id')->all();
            Appointment::where('household_id', $dropId)
                ->whereNotIn('distribution_id', $keepDistributions)
                ->update(['household_id' => $keepId]);

            $last = AidRecord::where('household_id', $keepId)->where('status', 'delivered')->max('delivered_at');
            $keep->last_aid_date = $last;
            $keep->save();
            $drop->forceFill(['status' => 'merged', 'merged_into' => $keepId])->save();
            $this->priority->refresh($keep);

            $c->fill(['status' => 'merged', 'reviewed_by' => $by->id, 'reviewed_at' => now(), 'decision_note' => $note])->save();
            // Other open pairs that involve the merged-away record are moot now.
            DuplicateCandidate::where('status', 'pending')->where('id', '!=', $c->id)
                ->where(fn ($q) => $q->where('household_a', $dropId)->orWhere('household_b', $dropId))
                ->update(['status' => 'rejected', 'decision_note' => 'أُغلق تلقائيًا: السجل دُمج في '.$keepId, 'reviewed_at' => now()]);

            Audit::log('دمج سجلين مكررين', 'household', $keepId, ['merged' => $dropId],
                ['kept' => $keepId, 'aidRecordsMoved' => $moved, 'candidate' => $c->id], $note, $by);
        });

        return $c->refresh();
    }

    public function reject(DuplicateCandidate $c, string $note, User $by): DuplicateCandidate
    {
        if ($c->status !== 'pending') {
            throw new ApiException('ALREADY_DECIDED', 'تم اتخاذ قرار بشأن هذا الزوج مسبقًا.', 409);
        }
        $c->fill(['status' => 'rejected', 'reviewed_by' => $by->id, 'reviewed_at' => now(), 'decision_note' => $note])->save();
        Audit::log('رفض تكرار محتمل', 'duplicate', $c->id, null, ['pair' => [$c->household_a, $c->household_b]], $note, $by);

        return $c;
    }
}
