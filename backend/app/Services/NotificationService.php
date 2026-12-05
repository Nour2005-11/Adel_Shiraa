<?php

namespace App\Services;

use App\Jobs\SendSmsMessage;
use App\Models\Appointment;
use App\Models\Distribution;
use App\Models\Household;
use App\Models\MessageTemplate;
use App\Models\SmsMessage;
use App\Models\User;
use App\Support\ApiException;

/**
 * Templated notifications (SRS §11.4). Messages carry no sensitive data beyond
 * the first name and are delivered by a queued job with 3 retries.
 */
class NotificationService
{
    public const CONFIRM_TEMPLATE = 'T-1';

    public const WAITLIST_TEMPLATE = 'T-5';

    public static function render(string $body, array $vars): string
    {
        foreach ($vars as $k => $v) {
            $body = str_replace(['{{'.$k.'}}', '{'.$k.'}'], (string) $v, $body);
        }

        return $body;
    }

    public static function firstName(?string $name): string
    {
        return explode(' ', trim((string) $name))[0] ?? '';
    }

    public function queue(Household $h, MessageTemplate $tpl, array $vars, ?string $distributionId = null): ?SmsMessage
    {
        if (! $h->phone) {
            return null;
        }
        $msg = SmsMessage::create([
            'household_id' => $h->id,
            'distribution_id' => $distributionId,
            'template_id' => $tpl->id,
            'channel' => $tpl->channel,
            'phone' => $h->phone,
            'body' => self::render($tpl->body, ['name' => self::firstName($h->head_name)] + $vars),
            'status' => 'queued',
            'provider' => app(Sms\SmsProvider::class)->name(),
        ]);
        SendSmsMessage::dispatch($msg->id);

        return $msg;
    }

    /** Send one template to a list of households (US-22). */
    public function sendTemplate(string $templateId, array $householdIds, array $vars, User $by, ?string $distributionId = null): array
    {
        $tpl = MessageTemplate::findOrFail($templateId);
        $sent = [];
        foreach (Household::active()->whereIn('id', $householdIds)->get() as $h) {
            if ($m = $this->queue($h, $tpl, $vars, $distributionId)) {
                $sent[] = $m;
            }
        }
        Audit::log('إرسال رسائل SMS', 'notification', $tpl->id, null, ['count' => count($sent), 'provider' => app(Sms\SmsProvider::class)->name()], null, $by);

        return $sent;
    }

    /** After schedule approval: confirmation for each slot, waitlist notice for overflow. */
    public function notifyDistribution(Distribution $d, User $by): int
    {
        $confirm = MessageTemplate::find(self::CONFIRM_TEMPLATE);
        $wait = MessageTemplate::find(self::WAITLIST_TEMPLATE);
        if (! $confirm) {
            throw new ApiException('TEMPLATE_MISSING', 'قالب تأكيد الموعد غير موجود.', 409);
        }
        $count = 0;
        $d->appointments()->with(['household', 'period'])->whereIn('status', ['scheduled', 'waitlisted'])
            ->chunkById(200, function ($chunk) use ($d, $confirm, $wait, &$count) {
                foreach ($chunk as $a) {
                    /** @var Appointment $a */
                    $tpl = $a->status === 'waitlisted' ? $wait : $confirm;
                    if (! $tpl) {
                        continue;
                    }
                    $count += $this->queue($a->household, $tpl, [
                        'date' => $d->date->toDateString(),
                        'time' => $a->period?->from,
                        'site' => $d->location,
                        'location' => $d->location,
                        'aid_type' => $d->aidType->name,
                        'code' => $a->code,
                    ], $d->id) ? 1 : 0;
                }
            });
        Audit::log('إرسال رسائل المواعيد', 'notification', $d->id, null, ['count' => $count], null, $by);

        return $count;
    }
}
