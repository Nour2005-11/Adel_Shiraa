<?php

namespace App\Services\Sms;

use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/** Simulated delivery: nothing leaves the server; the message log is the "virtual phone". */
class MockSmsProvider implements SmsProvider
{
    public function send(string $phone, string $body): array
    {
        Log::channel(config('logging.default'))->info('[mock-sms] message simulated', ['length' => mb_strlen($body)]);

        return ['ok' => true, 'ref' => 'mock-'.Str::lower(Str::random(12)), 'error' => null];
    }

    public function name(): string
    {
        return 'mock';
    }
}
