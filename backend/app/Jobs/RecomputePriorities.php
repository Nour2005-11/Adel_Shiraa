<?php

namespace App\Jobs;

use App\Services\PriorityService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Recompute every household's score on the queue (after a weights change, SRS §7). */
class RecomputePriorities implements ShouldQueue
{
    use Queueable;

    public int $timeout = 1800;

    public function handle(PriorityService $priority): void
    {
        $priority->refreshAll();
    }
}
