<?php

namespace App\Jobs;

use App\Models\Household;
use App\Services\DuplicateService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Full duplicate scan for one household, run on the queue after create / update / import (SRS §7.1 step 4). */
class ScanHouseholdDuplicates implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(public string $householdId) {}

    public function handle(DuplicateService $duplicates): void
    {
        if ($h = Household::active()->find($this->householdId)) {
            $duplicates->scan($h);
        }
    }
}
