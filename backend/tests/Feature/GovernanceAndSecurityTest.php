<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Distribution;
use App\Models\Household;
use App\Models\SmsMessage;
use App\Models\User;
use App\Notifications\AccountLink;
use App\Services\Automation;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Writer\XLSX\Writer;
use Tests\TestCase;

/** Governance features (SRS §10.4, NFR-08) and security behaviour (NFR-01..06, US-01). */
class GovernanceAndSecurityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        putenv('ADL_SEED_HOUSEHOLDS=60');
        $this->seed(DatabaseSeeder::class);
    }

    private function as(string $email): static
    {
        $this->app['auth']->forgetGuards();
        $t = $this->postJson('/api/v1/auth/login', ['email' => $email, 'password' => 'demo1234'])->assertOk()->json('data.accessToken');

        return $this->withToken($t);
    }

    /* ------------------------------ security ------------------------------ */

    public function test_every_protected_route_requires_a_token(): void
    {
        foreach (['/api/v1/households', '/api/v1/aid-records', '/api/v1/coverage', '/api/v1/audit-logs', '/api/v1/admin/automation',
            '/api/v1/reassessments', '/api/v1/reports/fairness', '/api/v1/users'] as $path) {
            $this->getJson($path)->assertStatus(401)->assertJsonPath('error.code', 'UNAUTHENTICATED');
        }
    }

    /** Regression (OWASP ZAP): a guest without "Accept: application/json" got a 500 instead of 401. */
    public function test_guest_without_json_accept_gets_401_not_500(): void
    {
        $this->get('/api/v1/reports/export?table=households', ['Authorization' => 'Bearer invalid'])
            ->assertStatus(401)->assertJsonPath('error.code', 'UNAUTHENTICATED');
    }

    public function test_security_headers_are_sent(): void
    {
        $r = $this->getJson('/api/v1/households');
        $r->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('X-Frame-Options', 'DENY')
            ->assertHeader('Content-Security-Policy');
    }

    public function test_no_cross_region_or_cross_org_access(): void
    {
        $rafah = Household::where('region_id', 'rafah')->first();
        $this->as('nour@adl.ps')->getJson("/api/v1/households/{$rafah->id}")->assertStatus(404);   // field: gaza + khanyounis only
        $this->postJson("/api/v1/households/{$rafah->id}/reassessment", ['reason' => 'محاولة خارج النطاق'])->assertStatus(404);
        $this->as('layan@adl.ps')->getJson('/api/v1/distributions/P-204')->assertStatus(404);   // org-wfp programme
        $this->as('mahmoud@adl.ps')->getJson('/api/v1/coverage')->assertStatus(403);          // distribution: no map
    }

    public function test_injection_like_input_is_harmless(): void
    {
        $api = $this->as('heba@adl.ps');
        foreach (["' OR 1=1 --", '"; DROP TABLE households; --', '%27%20or%201=1', '<script>alert(1)</script>'] as $q) {
            $api->getJson('/api/v1/households?q='.urlencode($q))->assertOk()->assertJsonPath('meta.total', 0);
        }
        $this->assertGreaterThan(0, Household::count());
    }

    public function test_mass_assignment_of_protected_fields_is_ignored(): void
    {
        $id = $this->as('nour@adl.ps')->postJson('/api/v1/households', [
            'headName' => 'أسرة اختبار الحماية', 'regionId' => 'gaza', 'membersCount' => 2, 'consent' => true, 'confirmNew' => true,
            'priority_score' => 100, 'priorityScore' => 100, 'status' => 'merged', 'override' => ['score' => 100], 'org_id' => 'org-wfp',
        ])->assertCreated()->json('data.id');
        $h = Household::find($id);
        $this->assertSame('active', $h->status);
        $this->assertNull($h->override);
        $this->assertSame('org-prcs', $h->org_id);
        $this->assertLessThan(100, $h->priority_score);
    }

    public function test_forgot_password_does_not_reveal_accounts_and_emails_a_link(): void
    {
        Notification::fake();
        $a = $this->postJson('/api/v1/auth/forgot-password', ['email' => 'heba@adl.ps'])->assertOk()->json();
        $b = $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nobody@nowhere.ps'])->assertOk()->json();
        $this->assertSame($a, $b);
        Notification::assertSentTo(User::find('u5'), AccountLink::class);
    }

    public function test_reset_password_enforces_rules_and_ends_sessions(): void
    {
        $user = User::find('u5');
        $user->createToken('access:old', ['access']);
        $token = Password::broker()->createToken($user);
        $this->postJson('/api/v1/auth/reset-password', ['email' => $user->email, 'token' => $token,
            'password' => 'weakpass12', 'password_confirmation' => 'weakpass12'])->assertStatus(422);
        $this->postJson('/api/v1/auth/reset-password', ['email' => $user->email, 'token' => $token,
            'password' => 'Str0ng!Passw0rd', 'password_confirmation' => 'Str0ng!Passw0rd'])->assertOk();
        $this->assertSame(0, $user->tokens()->count());
        $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'Str0ng!Passw0rd'])->assertOk();
    }

    public function test_session_ends_after_idle_timeout(): void
    {
        config(['adl.auth.refresh_in_body' => true]);
        $login = $this->postJson('/api/v1/auth/login', ['email' => 'heba@adl.ps', 'password' => 'demo1234'])->json('data');
        $this->postJson('/api/v1/auth/refresh', ['refreshToken' => $login['refreshToken']])->assertOk();   // active → fine

        $refresh = $this->postJson('/api/v1/auth/login', ['email' => 'heba@adl.ps', 'password' => 'demo1234'])->json('data.refreshToken');
        $this->travel(31)->minutes();
        $this->postJson('/api/v1/auth/refresh', ['refreshToken' => $refresh])->assertStatus(401)->assertJsonPath('error.code', 'SESSION_IDLE');
    }

    /* ------------------------------ governance ----------------------------- */

    public function test_emergency_stop_disables_duplicate_alerts(): void
    {
        $src = Household::where('region_id', 'gaza')->active()->first();
        $payload = ['headName' => $src->head_name, 'phone' => $src->phone, 'regionId' => 'gaza'];
        $this->assertNotEmpty($this->as('nour@adl.ps')->postJson('/api/v1/households/check-duplicate', $payload)->assertOk()->json('data'));

        $this->as('heba@adl.ps')->putJson('/api/v1/admin/automation', ['switches' => ['duplicates' => false], 'reason' => 'اختبار الإيقاف'])
            ->assertOk()->assertJsonPath('data.components.0.enabled', false);
        $this->assertFalse(Automation::enabled('duplicates'));
        $this->as('nour@adl.ps')->postJson('/api/v1/households/check-duplicate', $payload)->assertOk()->assertJsonCount(0, 'data');
        $this->as('sami@adl.ps')->putJson('/api/v1/admin/automation', ['switches' => ['duplicates' => true], 'reason' => 'غير مسموح'])->assertStatus(403);
    }

    public function test_reassessment_request_and_resolution_recompute_priority(): void
    {
        $h = Household::where('region_id', 'gaza')->active()->orderBy('priority_score')->first();
        $rid = $this->as('nour@adl.ps')->postJson("/api/v1/households/{$h->id}/reassessment", ['reason' => 'تغيّر وضع السكن'])
            ->assertCreated()->json('data.id');
        $this->postJson("/api/v1/households/{$h->id}/reassessment", ['reason' => 'طلب ثانٍ'])->assertStatus(409);
        $this->postJson("/api/v1/reassessments/{$rid}/resolve", ['decision' => 'resolved', 'resolution' => 'x'])->assertStatus(403);

        $this->as('sami@adl.ps')->getJson('/api/v1/reassessments')->assertOk()->assertJsonPath('data.0.id', $rid);
        $this->postJson("/api/v1/reassessments/{$rid}/resolve", ['decision' => 'resolved', 'resolution' => 'زيارة ميدانية مؤكدة',
            'severity' => 5, 'housing' => 'tent'])->assertOk()->assertJsonPath('data.status', 'resolved');
        $this->assertGreaterThan($h->priority_score, $h->refresh()->priority_score);
    }

    public function test_erasure_removes_personal_data_but_keeps_anonymous_totals(): void
    {
        $h = Household::whereHas('aidRecords')->active()->where('region_id', 'gaza')->first();
        $aid = $h->aidRecords()->count();
        $this->as('nour@adl.ps')->deleteJson("/api/v1/households/{$h->id}", ['reason' => 'طلب الأسرة', 'confirm' => true])->assertStatus(403);
        $this->as('layan@adl.ps')->deleteJson("/api/v1/households/{$h->id}", ['reason' => 'طلب الأسرة رقم 17', 'confirm' => true])->assertOk();

        $h->refresh();
        $this->assertSame('erased', $h->status);
        $this->assertNull($h->national_id);
        $this->assertNull($h->phone);
        $this->assertSame(0, $h->members()->count());
        $this->assertSame($aid, $h->aidRecords()->count());
        $raw = DB::table('households')->where('id', $h->id)->first();
        $this->assertNull($raw->national_id_hash);
        $this->getJson("/api/v1/households?q={$h->id}")->assertJsonPath('meta.total', 0);
        // Audit entries never carry names (append-only, so they could not be erased later).
        $this->assertFalse(AuditLog::where('entity_id', $h->id)->get()->contains(fn ($a) => str_contains(json_encode($a->after, JSON_UNESCAPED_UNICODE), 'headName')));
    }

    public function test_fairness_report_flags_and_snapshot(): void
    {
        $this->as('sami@adl.ps')->getJson('/api/v1/reports/fairness')->assertOk()
            ->assertJsonStructure(['data' => ['overall' => ['servedRate', 'avgPriority'], 'groups', 'flags', 'method']]);
        $this->postJson('/api/v1/reports/fairness')->assertStatus(403);
        $this->as('heba@adl.ps')->postJson('/api/v1/reports/fairness', ['month' => now()->format('Y-m')])->assertCreated();
        $this->assertDatabaseHas('fairness_reports', ['month' => now()->format('Y-m')]);
    }

    public function test_reminders_are_sent_once_for_tomorrows_appointments(): void
    {
        $d = Distribution::find('P-203');   // approved, in 2 days
        $slot = now()->addHours(20);   // inside the 24-hour window whatever the current time is
        $d->update(['date' => $slot->toDateString()]);
        $d->periods()->update(['from' => $slot->format('H:i')]);
        $before = SmsMessage::where('template_id', 'T-2')->count();
        $this->artisan('adl:send-reminders')->assertSuccessful();
        $sent = SmsMessage::where('template_id', 'T-2')->count() - $before;
        $this->assertGreaterThan(0, $sent);
        $this->artisan('adl:send-reminders')->assertSuccessful();
        $this->assertSame($sent, SmsMessage::where('template_id', 'T-2')->count() - $before);   // once only
    }

    public function test_xlsx_import_preview_and_commit(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'adl').'.xlsx';
        $w = new Writer;
        $w->openToFile($path);
        $w->addRow(Row::fromValues(['head_name', 'region_id', 'members_count', 'housing', 'severity', 'phone']));
        $w->addRow(Row::fromValues(['مستورد من إكسل', 'gaza', 4, 'tent', 4, '0599000111']));
        $w->addRow(Row::fromValues(['', 'nowhere', 0, 'castle', 9, '']));
        $w->close();
        $file = new UploadedFile($path, 'households.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);

        $api = $this->as('layan@adl.ps');
        $api->post('/api/v1/households/import?commit=0', ['file' => $file], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('meta.rows', 2)->assertJsonPath('meta.invalid', 1);
        $api->post('/api/v1/households/import?commit=1', ['file' => $file], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('meta.created', 1);
        $this->assertDatabaseHas('households', ['head_name' => 'مستورد من إكسل', 'housing' => 'tent']);
    }

    public function test_ai_service_is_used_when_available_and_bypassed_when_down(): void
    {
        config(['adl.ai.url' => 'http://ai.test', 'adl.ai.key' => 'k']);
        $src = Household::where('region_id', 'gaza')->active()->first();
        $down = false;
        Http::fake(['ai.test/*' => function () use (&$down, $src) {
            return $down ? Http::response('down', 503) : Http::response(['model' => 'rules-v1', 'pairs' => [
                ['id' => $src->id, 'score' => 97, 'reasons' => [['label' => 'من خدمة بايثون', 'weight' => 97]]],
            ]]);
        }]);
        $r = $this->as('nour@adl.ps')->postJson('/api/v1/households/check-duplicate', ['headName' => $src->head_name, 'regionId' => 'gaza'])->assertOk();
        $this->assertSame('من خدمة بايثون', $r->json('data.0.reasons.0.label'));
        Http::assertSent(fn ($req) => $req->hasHeader('X-ADL-Key', 'k'));

        $down = true;   // service goes down
        $r = $this->postJson('/api/v1/households/check-duplicate', ['headName' => $src->head_name, 'regionId' => 'gaza'])->assertOk();
        $this->assertSame($src->id, $r->json('data.0.household.id'));                  // PHP fallback still answers
        $this->assertNotSame('من خدمة بايثون', $r->json('data.0.reasons.0.label'));
    }

    /** Regression: with a serializing store (Redis/file), cached Collections came back as __PHP_Incomplete_Class. */
    public function test_cached_dashboard_and_coverage_survive_a_real_cache_store(): void
    {
        config(['cache.default' => 'file', 'cache.stores.file.path' => sys_get_temp_dir().'/adl-cache-test-'.uniqid()]);
        $this->as('heba@adl.ps');
        foreach (['/api/v1/reports/dashboard', '/api/v1/coverage'] as $path) {
            $first = $this->getJson($path)->assertOk()->json('data');
            $second = $this->getJson($path)->assertOk();                         // served from the cache
            $this->assertStringNotContainsString('Incomplete', $second->getContent());
            $this->assertEquals($first, $second->json('data'));
        }
        $this->assertIsList($this->getJson('/api/v1/reports/dashboard')->json('data.monthly'));
    }

    public function test_public_stats_need_no_login_and_return_totals_only(): void
    {
        $r = $this->getJson('/api/v1/public/stats')->assertOk();
        $this->assertSame(['households', 'organizations', 'regions'], array_keys($r->json('data')));
        $this->assertSame(Household::active()->count(), $r->json('data.households'));
        $this->assertSame(DB::table('organizations')->where('status', 'active')->count(), $r->json('data.organizations'));
        $this->assertStringNotContainsString(Household::first()->head_name, $r->getContent());
    }

    public function test_login_limit_is_per_account_so_a_shared_ip_does_not_lock_out_colleagues(): void
    {
        config(['adl.rate.login' => 3]);
        for ($i = 0; $i < 3; $i++) {
            $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nour@adl.ps'])->assertOk();
        }
        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nour@adl.ps'])->assertStatus(429);
        // Same IP, other staff member: still allowed.
        $this->postJson('/api/v1/auth/login', ['email' => 'sami@adl.ps', 'password' => 'demo1234'])->assertOk();
    }
}
