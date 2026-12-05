<?php

namespace App\Http\Controllers;

use App\Models\AidRecord;
use App\Models\Appointment;
use App\Models\DuplicateCandidate;
use App\Models\Household;
use App\Models\SmsMessage;
use App\Models\User;
use App\Services\AiClient;
use App\Services\Audit;
use App\Services\Automation;
use App\Services\FairnessService;
use App\Services\PriorityService;
use App\Support\Api;
use App\Support\ApiException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Human oversight & data-subject rights (SRS §10.4, NFR-08). */
class GovernanceController extends Controller
{
    /* ---------------------------- Emergency stop ---------------------------- */

    /** GET /admin/automation — state of every automated component + AI service health. */
    public function automation(AiClient $ai): JsonResponse
    {
        return Api::ok([
            'components' => collect(Automation::COMPONENTS)->map(fn ($label, $key) => [
                'key' => $key, 'label' => $label, 'enabled' => Automation::enabled($key),
            ])->values(),
            'aiService' => $ai->health(),
        ]);
    }

    /** PUT /admin/automation {switches:{duplicates:false,...}, reason} */
    public function setAutomation(Request $request): JsonResponse
    {
        $d = $request->validate(['switches' => 'required|array', 'switches.*' => 'boolean', 'reason' => 'required|string|min:5']);
        $before = Automation::all();
        $after = Automation::set($d['switches'], $request->user()->id);
        Audit::log('إيقاف/تشغيل مكوّن آلي', 'settings', 'automation', $before, $after, $d['reason']);

        return $this->automation(app(AiClient::class));
    }

    /* --------------------------- Re-assessment ----------------------------- */

    /** POST /households/{id}/reassessment {reason} — a household asks (through staff) to be re-assessed. */
    public function requestReassessment(Request $request, string $id): JsonResponse
    {
        $h = Household::active()->visibleTo($request->user())->findOrFail($id);
        $reason = $request->validate(['reason' => 'required|string|min:5|max:1000'])['reason'];
        if (DB::table('reassessment_requests')->where('household_id', $h->id)->where('status', 'pending')->exists()) {
            throw new ApiException('ALREADY_PENDING', 'يوجد طلب إعادة تقييم قيد المراجعة لهذه الأسرة.', 409);
        }
        $rid = 'R-'.random_int(100000, 999999);
        DB::table('reassessment_requests')->insert([
            'id' => $rid, 'household_id' => $h->id, 'requested_by' => $request->user()->id, 'reason' => $reason,
            'status' => 'pending', 'created_at' => now(), 'updated_at' => now(),
        ]);
        Audit::log('طلب إعادة تقييم', 'household', $h->id, null, ['request' => $rid], $reason);

        return Api::created($this->presentRequest(DB::table('reassessment_requests')->find($rid)));
    }

    /** GET /reassessments?status=pending|resolved|rejected|all */
    public function reassessments(Request $request): JsonResponse
    {
        $status = $request->query('status', 'pending');
        $rows = DB::table('reassessment_requests')
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->orderByDesc('created_at')->limit(500)->get();

        return Api::ok($rows->map(fn ($r) => $this->presentRequest($r)));
    }

    /**
     * POST /reassessments/{id}/resolve {decision: resolved|rejected, resolution, severity?, housing?, income?}
     * A reviewer updates the assessed needs (optional) and the score is recomputed.
     */
    public function resolveReassessment(Request $request, string $id, PriorityService $priority): JsonResponse
    {
        $d = $request->validate([
            'decision' => 'required|in:resolved,rejected', 'resolution' => 'required|string|min:5|max:1000',
            'severity' => 'nullable|integer|min:1|max:5', 'housing' => 'nullable|in:'.implode(',', Household::HOUSING),
            'income' => 'nullable|integer|min:0',
        ]);
        $r = DB::table('reassessment_requests')->find($id) ?? throw new ApiException('NOT_FOUND', 'الطلب غير موجود.', 404);
        if ($r->status !== 'pending') {
            throw new ApiException('ALREADY_DECIDED', 'تم البت في هذا الطلب مسبقًا.', 409);
        }
        $h = Household::findOrFail($r->household_id);
        $before = $h->priority_score;
        DB::transaction(function () use ($d, $h, $id, $request, $priority) {
            if ($d['decision'] === 'resolved') {
                $h->fill(array_filter(['severity' => $d['severity'] ?? null, 'housing' => $d['housing'] ?? null,
                    'income' => $d['income'] ?? null], fn ($v) => $v !== null))->save();
                $priority->refresh($h);
            }
            DB::table('reassessment_requests')->where('id', $id)->update([
                'status' => $d['decision'], 'resolution' => $d['resolution'], 'resolved_by' => $request->user()->id,
                'resolved_at' => now(), 'updated_at' => now(),
            ]);
        });
        Audit::log('البت في طلب إعادة تقييم', 'household', $h->id, ['score' => $before],
            ['score' => $h->refresh()->priority_score, 'decision' => $d['decision']], $d['resolution']);

        return Api::ok($this->presentRequest(DB::table('reassessment_requests')->find($id)));
    }

    private function presentRequest(object $r): array
    {
        $h = Household::find($r->household_id);

        return [
            'id' => $r->id, 'householdId' => $r->household_id, 'householdName' => $h?->head_name,
            'priorityScore' => $h?->priority_score, 'reason' => $r->reason, 'status' => $r->status,
            'requestedBy' => User::whereKey($r->requested_by)->value('name'),
            'resolvedBy' => $r->resolved_by ? User::whereKey($r->resolved_by)->value('name') : null,
            'resolution' => $r->resolution, 'createdAt' => $r->created_at, 'resolvedAt' => $r->resolved_at,
        ];
    }

    /* ------------------------------- Fairness ------------------------------ */

    /** GET /reports/fairness?month=YYYY-MM — stored snapshot, or computed live for the current month. */
    public function fairness(Request $request, FairnessService $fairness): JsonResponse
    {
        $month = $request->validate(['month' => ['nullable', 'regex:/^\d{4}-\d{2}$/']])['month'] ?? now()->format('Y-m');
        $stored = DB::table('fairness_reports')->where('month', $month)->first();

        return Api::ok($stored ? json_decode($stored->data, true) : $fairness->build($month), [
            'stored' => (bool) $stored,
            'available' => DB::table('fairness_reports')->orderByDesc('month')->pluck('month'),
        ]);
    }

    /** POST /reports/fairness {month?} — store a snapshot (also run monthly by the scheduler). */
    public function generateFairness(Request $request, FairnessService $fairness): JsonResponse
    {
        $month = $request->validate(['month' => ['nullable', 'regex:/^\d{4}-\d{2}$/']])['month'] ?? now()->subMonth()->format('Y-m');
        $data = $fairness->build($month);
        DB::table('fairness_reports')->updateOrInsert(['month' => $month],
            ['data' => json_encode($data, JSON_UNESCAPED_UNICODE), 'generated_by' => $request->user()->id, 'created_at' => now(), 'updated_at' => now()]);
        Audit::log('توليد تقرير العدالة', 'report', "fairness-$month", null, ['flags' => count($data['flags'])]);

        return Api::created($data);
    }

    /* ------------------------- Erase on request ---------------------------- */

    /**
     * DELETE /households/{id} {reason, confirm:true} — the household asked for its data to be deleted (NFR-08).
     * Personal data is erased irreversibly; anonymous aid records stay so totals and coverage remain correct.
     * The audit trail keeps only ids (no personal data is written to it).
     */
    public function erase(Request $request, string $id): JsonResponse
    {
        $d = $request->validate(['reason' => 'required|string|min:5|max:1000', 'confirm' => 'accepted']);
        $h = Household::visibleTo($request->user())->findOrFail($id);
        if ($h->status === 'erased') {
            throw new ApiException('ALREADY_ERASED', 'تم حذف بيانات هذه الأسرة مسبقًا.', 409);
        }
        DB::transaction(function () use ($h) {
            $h->members()->delete();
            $h->needAssessments()->delete();
            SmsMessage::where('household_id', $h->id)->delete();
            Appointment::where('household_id', $h->id)->whereIn('status', ['scheduled', 'waitlisted'])->delete();
            DuplicateCandidate::where('status', 'pending')
                ->where(fn ($q) => $q->where('household_a', $h->id)->orWhere('household_b', $h->id))->delete();
            DB::table('reassessment_requests')->where('household_id', $h->id)->update(['reason' => '—', 'resolution' => null]);
            $h->forceFill([
                'head_name' => 'سجل محذوف بطلب الأسرة', 'national_id' => null, 'phone' => null, 'gender' => null,
                'birth_date' => null, 'address' => null, 'lat' => null, 'lng' => null, 'needs' => [], 'factors' => [],
                'override' => null, 'status' => 'erased', 'erased_at' => now(),
            ])->save();
        });
        Audit::log('حذف بيانات أسرة بطلبها', 'household', $h->id, null, ['erased' => true,
            'aidRecordsKeptAnonymous' => AidRecord::where('household_id', $h->id)->count()], $d['reason']);

        return Api::ok(['id' => $h->id, 'status' => 'erased']);
    }
}
