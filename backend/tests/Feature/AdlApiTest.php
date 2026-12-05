<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\DuplicateCandidate;
use App\Models\Household;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use LogicException;
use Tests\TestCase;

class AdlApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        putenv('ADL_SEED_HOUSEHOLDS=80');
        $this->seed(DatabaseSeeder::class);
    }

    private function token(string $email): string
    {
        return $this->postJson('/api/v1/auth/login', ['email' => $email, 'password' => 'demo1234'])
            ->assertOk()->json('data.accessToken');
    }

    private function as(string $email): static
    {
        return $this->withToken($this->token($email));
    }

    public function test_login_locks_account_after_five_failures(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/login', ['email' => 'nour@adl.ps', 'password' => 'wrong-pass'])
                ->assertStatus(401)->assertJsonPath('error.code', 'INVALID_CREDENTIALS');
        }
        $this->postJson('/api/v1/auth/login', ['email' => 'nour@adl.ps', 'password' => 'demo1234'])
            ->assertStatus(423)->assertJsonPath('error.code', 'ACCOUNT_LOCKED');
    }

    public function test_refresh_token_cannot_call_the_api_and_rotates(): void
    {
        config(['adl.auth.refresh_in_body' => true]);
        $login = $this->postJson('/api/v1/auth/login', ['email' => 'nour@adl.ps', 'password' => 'demo1234'])->json('data');
        $this->withToken($login['refreshToken'])->getJson('/api/v1/auth/me')->assertStatus(401);
        $this->app['auth']->forgetGuards();
        $new = $this->postJson('/api/v1/auth/refresh', ['refreshToken' => $login['refreshToken']])->assertOk()->json('data.accessToken');
        $this->assertNotEmpty($new);
        $this->postJson('/api/v1/auth/refresh', ['refreshToken' => $login['refreshToken']])->assertStatus(401);   // single use
    }

    public function test_rbac_and_region_scope(): void
    {
        $this->as('rana@adl.ps')->getJson('/api/v1/households')->assertStatus(403);
        $this->app['auth']->forgetGuards();

        $rows = $this->as('nour@adl.ps')->getJson('/api/v1/households?pageSize=100')->assertOk()->json('data');
        $this->assertNotEmpty($rows);
        $this->assertEqualsCanonicalizing(['gaza', 'khanyounis'], array_values(array_unique(array_column($rows, 'regionId'))));

        $other = Household::where('region_id', 'rafah')->first();
        $this->getJson("/api/v1/households/{$other->id}")->assertStatus(404);
        $this->postJson('/api/v1/duplicates/x/merge', ['reason' => 'nope nope'])->assertStatus(403);
    }

    public function test_sensitive_identifiers_are_encrypted_at_rest(): void
    {
        $h = Household::whereNotNull('national_id_hash')->first();
        $raw = \DB::table('households')->where('id', $h->id)->first();
        $this->assertNotSame($h->national_id, $raw->national_id);
        $this->assertStringNotContainsString($h->national_id, $raw->national_id);
        $this->assertSame(64, strlen($raw->national_id_hash));
    }

    public function test_registration_flags_similar_household_then_reviewer_merges(): void
    {
        $src = Household::where('region_id', 'gaza')->active()->first();
        $payload = [
            'headName' => str_replace(['أ', 'ة'], ['ا', 'ه'], $src->head_name), 'phone' => $src->phone, 'regionId' => 'gaza',
            'membersCount' => $src->members_count, 'address' => $src->address, 'consent' => true,
        ];
        $field = $this->as('nour@adl.ps');
        $field->postJson('/api/v1/households/check-duplicate', $payload)->assertOk()->assertJsonPath('data.0.household.id', $src->id);
        $field->postJson('/api/v1/households', $payload)->assertStatus(409)->assertJsonPath('error.code', 'POSSIBLE_DUPLICATE');
        $newId = $field->postJson('/api/v1/households', $payload + ['confirmNew' => true])->assertCreated()->json('data.id');

        $pair = DuplicateCandidate::where('household_a', $newId)->orWhere('household_b', $newId)->firstOrFail();
        $this->assertGreaterThanOrEqual(70, $pair->score);
        $this->app['auth']->forgetGuards();

        $this->as('sami@adl.ps')->postJson("/api/v1/duplicates/{$pair->id}/merge", ['keepId' => $src->id, 'reason' => 'نفس الأسرة'])
            ->assertOk()->assertJsonPath('data.status', 'merged');
        $this->assertSame('merged', Household::find($newId)->status);
        $this->assertSame($src->id, Household::find($newId)->merged_into);
        $this->assertTrue(AuditLog::where('action', 'دمج سجلين مكررين')->exists());
    }

    public function test_same_aid_type_inside_interval_needs_confirmation_and_cancel_is_soft(): void
    {
        $h = Household::where('region_id', 'gaza')->active()->first();
        $api = $this->as('nour@adl.ps');
        $api->postJson('/api/v1/aid-records', ['householdId' => $h->id, 'type' => 'water', 'quantity' => 20])->assertCreated();
        $api->postJson('/api/v1/aid-records', ['householdId' => $h->id, 'type' => 'water', 'quantity' => 20])
            ->assertStatus(409)->assertJsonPath('error.code', 'RECENT_SAME_AID');
        $id = $api->postJson('/api/v1/aid-records', ['householdId' => $h->id, 'type' => 'water', 'quantity' => 20, 'confirm' => true])
            ->assertCreated()->json('data.id');
        $this->app['auth']->forgetGuards();

        $this->as('sami@adl.ps')->postJson("/api/v1/aid-records/{$id}/cancel", ['reason' => 'إدخال مكرر بالخطأ'])
            ->assertOk()->assertJsonPath('data.status', 'cancelled');
        $this->assertDatabaseHas('aid_records', ['id' => $id, 'status' => 'cancelled']);
    }

    public function test_weights_must_sum_to_100_and_create_a_new_version(): void
    {
        $api = $this->as('heba@adl.ps');
        $api->postJson('/api/v1/admin/priority-weights', ['weights' => ['days' => 50, 'vulnerable' => 20, 'size' => 15, 'housing' => 15,
            'femaleHead' => 10, 'severity' => 10, 'income' => 5]])->assertStatus(422)->assertJsonPath('error.code', 'WEIGHTS_SUM');
        $api->postJson('/api/v1/admin/priority-weights', ['weights' => ['days' => 30, 'vulnerable' => 20, 'size' => 10, 'housing' => 15,
            'femaleHead' => 10, 'severity' => 10, 'income' => 5]])->assertOk()->assertJsonPath('data.version', 2);
        $this->assertSame(2, Household::active()->first()->weights_version);
    }

    public function test_override_requires_reason_and_wins_over_computed_score(): void
    {
        $h = Household::active()->orderBy('priority_score')->first();
        $api = $this->as('sami@adl.ps');
        $api->postJson("/api/v1/households/{$h->id}/priority/override", ['score' => 99])->assertStatus(422);
        $api->postJson("/api/v1/households/{$h->id}/priority/override", ['score' => 99, 'reason' => 'حالة طبية طارئة'])
            ->assertOk()->assertJsonPath('data.priorityScore', 99);
    }

    public function test_schedule_never_exceeds_slot_capacity_and_attendance_creates_aid(): void
    {
        $api = $this->as('layan@adl.ps');
        $id = $api->postJson('/api/v1/distributions', [
            'title' => 'اختبار', 'aidType' => 'food', 'quantity' => 500, 'location' => 'نقطة اختبار', 'regionIds' => ['gaza', 'khanyounis'],
            'date' => now()->addDay()->toDateString(), 'startTime' => '09:00', 'endTime' => '10:00', 'slotMinutes' => 30, 'capacity' => 5,
        ])->assertCreated()->json('data.id');
        $res = $api->postJson("/api/v1/distributions/{$id}/schedule")->assertOk();
        foreach ($res->json('data.periods') as $p) {
            $this->assertLessThanOrEqual($p['capacity'], $p['booked']);
        }
        $this->assertSame(10, $res->json('meta.scheduled'));
        $this->assertGreaterThan(0, $res->json('meta.waitlisted'));

        $appt = $api->getJson("/api/v1/distributions/{$id}/today")->json('data.0');
        $api->postJson("/api/v1/appointments/{$appt['id']}/attend")->assertOk()->assertJsonPath('data.status', 'attended');
        $this->assertDatabaseHas('aid_records', ['distribution_id' => $id, 'household_id' => $appt['household']['id']]);
    }

    public function test_viewer_gets_aggregates_only_with_small_regions_hidden(): void
    {
        Household::where('region_id', 'rafah')->skip(3)->take(1000)->get()->each->update(['status' => 'archived']);
        $rows = collect($this->as('rana@adl.ps')->getJson('/api/v1/coverage')->assertOk()->json('data'))->keyBy('id');
        $this->assertTrue($rows['rafah']['insufficientData']);
        $this->assertNull($rows['rafah']['households']);
        $this->assertIsInt($rows['gaza']['households']);
    }

    public function test_audit_log_is_append_only(): void
    {
        $log = AuditLog::firstOrFail();
        $this->expectException(LogicException::class);
        $log->update(['action' => 'tampered']);
    }

    public function test_suspended_org_users_cannot_log_in(): void
    {
        $this->as('heba@adl.ps')->postJson('/api/v1/organizations/org-wfp/toggle')->assertOk()->assertJsonPath('data.status', 'suspended');
        $this->postJson('/api/v1/auth/login', ['email' => 'rana@adl.ps', 'password' => 'demo1234'])
            ->assertStatus(403)->assertJsonPath('error.code', 'ACCOUNT_DISABLED');
    }
}
