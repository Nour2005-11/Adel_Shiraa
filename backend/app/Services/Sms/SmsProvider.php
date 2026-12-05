<?php

namespace App\Services\Sms;

/**
 * Single SMS interface (FR-31). MVP binds MockSmsProvider; a real provider
 * (local gateway, Twilio, WhatsApp Business) only needs another implementation.
 */
interface SmsProvider
{
    /** @return array{ok:bool, ref:?string, error:?string} */
    public function send(string $phone, string $body): array;

    public function name(): string;
}
