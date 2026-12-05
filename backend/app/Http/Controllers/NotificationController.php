<?php

namespace App\Http\Controllers;

use App\Http\Presenters\Present;
use App\Jobs\SendSmsMessage;
use App\Models\MessageTemplate;
use App\Models\SmsMessage;
use App\Services\Audit;
use App\Services\NotificationService;
use App\Support\Api;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function __construct(private NotificationService $notifications) {}

    /** GET /notifications?status=&distributionId= — the simulated message log ("virtual phone"). */
    public function index(Request $request): JsonResponse
    {
        $p = SmsMessage::with(['household:id,head_name', 'template:id,name'])
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->when($request->query('distributionId'), fn ($q, $d) => $q->where('distribution_id', $d))
            ->latest()->paginate(min(100, $request->integer('pageSize', 20)));

        return Api::page($p, fn ($m) => Present::message($m), [
            'counts' => SmsMessage::selectRaw('status, count(*) c')->groupBy('status')->pluck('c', 'status'),
            'provider' => config('adl.sms_driver'),
        ]);
    }

    /** POST /notifications/send {templateId, householdIds[], variables?{date,time,location,aid_type,code}, distributionId?} */
    public function send(Request $request): JsonResponse
    {
        $d = $request->validate([
            'templateId' => 'required|string|exists:message_templates,id',
            'householdIds' => 'required|array|min:1|max:2000',
            'householdIds.*' => 'string',
            'variables' => 'nullable|array',
            'distributionId' => 'nullable|string|exists:distributions,id',
        ]);
        $sent = $this->notifications->sendTemplate($d['templateId'], $d['householdIds'], $d['variables'] ?? [],
            $request->user(), $d['distributionId'] ?? null);

        return Api::ok(collect($sent)->map(fn ($m) => Present::message($m->refresh()->load(['household', 'template']))));
    }

    public function templates(): JsonResponse
    {
        return Api::ok(MessageTemplate::orderBy('id')->get()->map(fn ($t) => self::template($t)));
    }

    private static function template(MessageTemplate $t): array
    {
        return [
            'id' => $t->id, 'name' => $t->name, 'channel' => $t->channel, 'body' => $t->body, 'active' => $t->active,
            'variables' => $t->variables, 'updatedAt' => $t->updated_at?->toIso8601String(),
        ];
    }

    private static function variables(string $body): array
    {
        preg_match_all('/\{\{?(\w+)\}?\}/', $body, $m);

        return array_values(array_unique($m[1]));
    }

    /** POST /notification-templates {name, body, channel?, active?} */
    public function createTemplate(Request $request): JsonResponse
    {
        $d = $request->validate([
            'name' => 'required|string|max:120', 'body' => 'required|string|min:3|max:480',
            'channel' => 'nullable|in:sms,whatsapp', 'active' => 'boolean',
        ]);
        $t = MessageTemplate::create([
            'name' => $d['name'], 'body' => $d['body'], 'channel' => $d['channel'] ?? 'sms',
            'active' => $d['active'] ?? false, 'variables' => self::variables($d['body']),
        ]);
        Audit::log('إنشاء قالب رسالة', 'notification', $t->id, null, ['name' => $t->name]);

        return Api::created(self::template($t));
    }

    /** PUT /notification-templates/{id} {body, name?, active?} */
    public function saveTemplate(Request $request, string $id): JsonResponse
    {
        $d = $request->validate(['body' => 'required|string|min:3|max:480', 'name' => 'nullable|string|max:120', 'active' => 'boolean']);
        $t = MessageTemplate::findOrFail($id);
        $before = $t->only(['name', 'body', 'active']);
        $t->update([
            'body' => $d['body'], 'name' => $d['name'] ?? $t->name, 'active' => $d['active'] ?? $t->active,
            'variables' => self::variables($d['body']),
        ]);
        Audit::log('تعديل قالب رسالة', 'notification', $t->id, $before, $t->only(['name', 'body', 'active']));

        return Api::ok(self::template($t));
    }

    /** POST /notifications/{id}/resend — re-queue a failed message (§11.4). */
    public function resend(string $id): JsonResponse
    {
        $m = SmsMessage::findOrFail($id);
        $m->update(['status' => 'queued']);
        SendSmsMessage::dispatch($m->id);
        Audit::log('إعادة إرسال رسالة', 'notification', $m->id);

        return Api::ok(Present::message($m->refresh()->load(['household', 'template'])));
    }
}
