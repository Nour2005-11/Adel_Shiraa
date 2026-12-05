<?php

namespace App\Jobs;

use App\Models\SmsMessage;
use App\Services\Automation;
use App\Services\Sms\SmsProvider;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use RuntimeException;

/** Delivers one queued message through the configured provider, retrying 3 times (§11.4). */
class SendSmsMessage implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public array $backoff = [10, 60, 300];

    public function __construct(public string $messageId) {}

    public function handle(SmsProvider $provider): void
    {
        $msg = SmsMessage::find($this->messageId);
        if (! $msg || $msg->status === 'sent') {
            return;
        }
        if (! Automation::enabled('sms')) {
            return;   // emergency stop: the message stays "queued" and can be re-sent later
        }
        $msg->increment('attempts');
        $r = $provider->send($msg->phone, $msg->body);
        if (! $r['ok']) {
            throw new RuntimeException('SMS provider error: '.$r['error']);
        }
        $msg->update(['status' => 'sent', 'provider_ref' => $r['ref'], 'sent_at' => now()]);
    }

    public function failed(): void
    {
        SmsMessage::whereKey($this->messageId)->update(['status' => 'failed']);
    }
}
