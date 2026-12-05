<?php

use App\Models\Appointment;
use App\Models\Household;
use App\Models\MessageTemplate;
use App\Services\Audit;
use App\Services\DuplicateService;
use App\Services\FairnessService;
use App\Services\NotificationService;
use App\Services\PriorityService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

// "Days since last aid" changes every day, so scores are refreshed nightly.
Artisan::command('adl:recompute-priority', function (PriorityService $priority) {
    $this->info('Recomputed '.$priority->refreshAll().' households.');
})->purpose('Recompute the priority score of every active household');

Artisan::command('adl:scan-duplicates', function (DuplicateService $duplicates) {
    $n = 0;
    Household::active()->chunkById(200, function ($chunk) use ($duplicates, &$n) {
        foreach ($chunk as $h) {
            $n += $duplicates->scan($h);
        }
    });
    $this->info("New duplicate candidates: {$n}");
})->purpose('Full duplicate scan of all active households');

// NFR-08: archive households with no update and no aid for 24 months.
Artisan::command('adl:archive-inactive', function () {
    $cutoff = now()->subMonths(config('adl.archive_after_months'));
    $ids = Household::active()->where('updated_at', '<', $cutoff)
        ->where(fn ($q) => $q->whereNull('last_aid_date')->orWhere('last_aid_date', '<', $cutoff))
        ->pluck('id');
    Household::whereIn('id', $ids)->update(['status' => 'archived']);
    if ($ids->isNotEmpty()) {
        Audit::log('أرشفة أسر غير نشطة', 'household', null, null, ['count' => $ids->count()], 'سياسة الاحتفاظ 24 شهرًا');
    }
    $this->info("Archived {$ids->count()} households.");
})->purpose('Archive households inactive for 24 months');

// §11.4: reminder 24 hours before each approved appointment (template T-2), sent once.
Artisan::command('adl:send-reminders', function (NotificationService $notifications) {
    $tpl = MessageTemplate::find('T-2');
    if (! $tpl || ! $tpl->active) {
        $this->warn('Reminder template T-2 is missing or inactive.');

        return;
    }
    $horizon = now()->addHours(config('adl.reminder_hours'));
    $sent = 0;
    Appointment::with(['household', 'period', 'distribution.aidType'])
        ->where('status', 'scheduled')->whereNull('reminded_at')->whereNotNull('period_id')
        ->whereHas('distribution', fn ($q) => $q->whereNotNull('schedule_approved_at')
            ->whereDate('date', '>=', today())->whereDate('date', '<=', $horizon))
        ->chunkById(200, function ($chunk) use ($notifications, $tpl, $horizon, &$sent) {
            foreach ($chunk as $a) {
                $d = $a->distribution;
                $at = $d->date->copy()->setTimeFromTimeString($a->period->from);
                if ($at->isPast() || $at->gt($horizon)) {
                    continue;
                }
                if ($notifications->queue($a->household, $tpl, ['date' => $d->date->toDateString(), 'time' => $a->period->from,
                    'site' => $d->location, 'location' => $d->location, 'aid_type' => $d->aidType->name, 'code' => $a->code], $d->id)) {
                    $sent++;
                }
                $a->forceFill(['reminded_at' => now()])->save();
            }
        });
    $this->info("Reminders queued: {$sent}");
})->purpose('Send the 24-hour appointment reminders');

// §10.4: monthly fairness snapshot for the previous month.
Artisan::command('adl:fairness-report {month?}', function (FairnessService $fairness, ?string $month = null) {
    $month ??= now()->subMonth()->format('Y-m');
    $data = $fairness->build($month);
    DB::table('fairness_reports')->updateOrInsert(['month' => $month],
        ['data' => json_encode($data, JSON_UNESCAPED_UNICODE), 'created_at' => now(), 'updated_at' => now()]);
    Audit::log('توليد تقرير العدالة', 'report', "fairness-$month", null, ['flags' => count($data['flags'])], 'مهمة مجدولة');
    $this->info("Fairness report {$month}: ".count($data['flags']).' flagged group(s).');
})->purpose('Store the monthly fairness report');

// PostgreSQL: run migrations as the owner role, then make the audit log append-only for the API role too.
Artisan::command('adl:migrate-pg {--seed} {--fresh}', function () {
    $owner = config('adl.db_owner');
    if (config('database.default') !== 'pgsql' || ! $owner['username']) {
        $this->error('DB_CONNECTION must be pgsql and DB_OWNER_USERNAME / DB_OWNER_PASSWORD must be set (scripts/setup-postgres.ps1).');

        return 1;
    }
    $appUser = config('database.connections.pgsql.username');
    config(['database.connections.pgsql.username' => $owner['username'], 'database.connections.pgsql.password' => $owner['password']]);
    DB::purge('pgsql');
    $this->call($this->option('fresh') ? 'migrate:fresh' : 'migrate', ['--force' => true, '--seed' => $this->option('seed')]);
    DB::statement("REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM \"{$appUser}\"");
    $this->info("Migrated as {$owner['username']}; {$appUser} cannot UPDATE/DELETE/TRUNCATE audit_logs.");
})->purpose('Migrate PostgreSQL as the owner role');

Schedule::command('adl:recompute-priority')->dailyAt('02:00');
Schedule::command('adl:archive-inactive')->monthly();
Schedule::command('adl:send-reminders')->hourly();
Schedule::command('adl:fairness-report')->monthlyOn(1, '03:00');
