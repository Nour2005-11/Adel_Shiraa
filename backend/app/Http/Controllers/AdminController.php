<?php

namespace App\Http\Controllers;

use App\Http\Presenters\Present;
use App\Models\AuditLog;
use App\Models\Organization;
use App\Models\PriorityWeight;
use App\Models\User;
use App\Notifications\AccountLink;
use App\Services\Audit;
use App\Support\Api;
use App\Support\ApiException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Laravel\Sanctum\PersonalAccessToken;

/** Organizations, users and the audit log (US-02, US-03, US-25). */
class AdminController extends Controller
{
    /** GET /admin/overview — one call for the settings screen (orgs, users, weights, latest audit). */
    public function overview(Request $request): JsonResponse
    {
        return Api::ok([
            'orgs' => Organization::withCount('users')->orderBy('name')->get()->map(fn ($o) => Present::organization($o)),
            'users' => User::orderBy('name')->get()->map(fn ($u) => Present::user($u)),
            'weights' => PriorityWeight::current()->weights,
            'audit' => AuditLog::latest('id')->limit(50)->get()->map(fn ($a) => Present::audit($a)),
        ]);
    }

    // ---- organizations (sys_admin) ----

    public function organizations(): JsonResponse
    {
        return Api::ok(Organization::withCount('users')->orderBy('name')->get()->map(fn ($o) => Present::organization($o)));
    }

    public function storeOrganization(Request $request): JsonResponse
    {
        $d = $request->validate([
            'name' => 'required|string|max:160', 'nameEn' => 'nullable|string|max:160', 'type' => 'nullable|string|max:60',
            'regions' => 'nullable|array', 'regions.*' => 'string|exists:regions,id',
        ]);
        $o = Organization::create(['name' => $d['name'], 'name_en' => $d['nameEn'] ?? null, 'type' => $d['type'] ?? null,
            'status' => 'active', 'since' => now()]);
        $o->regions()->sync($d['regions'] ?? []);
        Audit::log('إنشاء مؤسسة', 'organization', $o->id, null, ['name' => $o->name]);

        return Api::created(Present::organization($o));
    }

    public function updateOrganization(Request $request, string $id): JsonResponse
    {
        $o = Organization::findOrFail($id);
        $d = $request->validate([
            'name' => 'sometimes|string|max:160', 'nameEn' => 'nullable|string|max:160', 'type' => 'nullable|string|max:60',
            'status' => ['sometimes', Rule::in(['active', 'suspended'])],
            'regions' => 'sometimes|array', 'regions.*' => 'string|exists:regions,id',
        ]);
        $before = $o->only(['name', 'status']);
        $o->fill(array_filter(['name' => $d['name'] ?? null, 'name_en' => $d['nameEn'] ?? null, 'type' => $d['type'] ?? null,
            'status' => $d['status'] ?? null], fn ($v) => $v !== null))->save();
        if (isset($d['regions'])) {
            $o->regions()->sync($d['regions']);
        }
        if (($d['status'] ?? null) === 'suspended') {
            PersonalAccessToken::where('tokenable_type', User::class)
                ->whereIn('tokenable_id', $o->users()->where('role', '!=', 'sys_admin')->pluck('id'))->delete();   // kick everyone out
        }
        Audit::log('تعديل مؤسسة', 'organization', $o->id, $before, $o->only(['name', 'status']), $request->input('reason'));

        return Api::ok(Present::organization($o));
    }

    /** POST /organizations/{id}/toggle — activate / suspend (data is kept). */
    public function toggleOrganization(Request $request, string $id): JsonResponse
    {
        $o = Organization::findOrFail($id);
        $request->merge(['status' => $o->status === 'active' ? 'suspended' : 'active']);

        return $this->updateOrganization($request, $id);
    }

    // ---- users (org_admin: own organization only; sys_admin: all) ----

    public function users(Request $request): JsonResponse
    {
        $me = $request->user();
        $users = User::when(! $me->isSysAdmin(), fn ($q) => $q->where('org_id', $me->org_id))->orderBy('name')->get();

        return Api::ok($users->map(fn ($u) => Present::user($u)));
    }

    /** POST /users {name, email, role, regionIds[], phone?, orgId?} → invited; a password-set link is issued (US-02). */
    public function storeUser(Request $request): JsonResponse
    {
        $me = $request->user();
        $d = $request->validate([
            'name' => 'required|string|max:120', 'email' => 'required|email|unique:users,email', 'phone' => 'nullable|string|max:20',
            'role' => ['required', Rule::in($me->isSysAdmin() ? User::ROLES : ['manager', 'reviewer', 'field', 'distribution', 'viewer'])],
            'regionIds' => 'nullable|array', 'regionIds.*' => 'string|exists:regions,id',
            'orgId' => 'nullable|string|exists:organizations,id',
        ]);
        $orgId = $me->isSysAdmin() ? ($d['orgId'] ?? $me->org_id) : $me->org_id;
        $this->assertRegionsInOrg($orgId, $d['regionIds'] ?? [], $me);

        $u = User::create([
            'name' => $d['name'], 'email' => mb_strtolower($d['email']), 'phone' => $d['phone'] ?? null, 'role' => $d['role'],
            'org_id' => $orgId, 'status' => 'invited', 'password' => Str::random(40),
        ]);
        $u->regions()->sync($d['regionIds'] ?? []);
        $token = Password::broker()->createToken($u);
        $u->notify(new AccountLink($token, 'invite'));   // activation link by e-mail (US-02)
        Audit::log('إضافة موظف جديد', 'user', $u->id, null, ['email' => $u->email, 'role' => $u->role]);

        return Api::created(Present::user($u), [
            // Shown only outside production, so the MVP can be demoed without a mail server.
            'setPasswordToken' => app()->isProduction() ? null : $token,
        ]);
    }

    public function updateUser(Request $request, string $id): JsonResponse
    {
        $me = $request->user();
        $u = User::when(! $me->isSysAdmin(), fn ($q) => $q->where('org_id', $me->org_id))->findOrFail($id);
        $d = $request->validate([
            'name' => 'sometimes|string|max:120', 'phone' => 'nullable|string|max:20',
            'role' => ['sometimes', Rule::in($me->isSysAdmin() ? User::ROLES : ['manager', 'reviewer', 'field', 'distribution', 'viewer'])],
            'status' => ['sometimes', Rule::in(['active', 'disabled'])],
            'regionIds' => 'sometimes|array', 'regionIds.*' => 'string|exists:regions,id',
        ]);
        if ($u->id === $me->id && isset($d['status']) && $d['status'] === 'disabled') {
            throw new ApiException('SELF_DISABLE', 'لا يمكنك تعطيل حسابك.');
        }
        $before = $u->only(['name', 'role', 'status']);
        $u->fill(array_intersect_key($d, array_flip(['name', 'phone', 'role', 'status'])))->save();
        if (isset($d['regionIds'])) {
            $this->assertRegionsInOrg($u->org_id, $d['regionIds'], $me);
            $u->regions()->sync($d['regionIds']);
        }
        if (($d['status'] ?? null) === 'disabled') {
            $u->tokens()->delete();   // FR-05: disabled, data kept
        }
        Audit::log('تعديل موظف', 'user', $u->id, $before, $u->only(['name', 'role', 'status']), $request->input('reason'));

        return Api::ok(Present::user($u));
    }

    /** POST /auth/set-password {email, token, password} — completes an invitation. */
    public function setPassword(Request $request): JsonResponse
    {
        $d = $request->validate([
            'email' => 'required|email', 'token' => 'required|string',
            // Same rules as the activation / reset screens: 10+ chars, upper & lower case, a digit and a symbol.
            'password' => ['required', 'confirmed', \Illuminate\Validation\Rules\Password::min(10)->mixedCase()->numbers()->symbols()],
        ]);
        $status = Password::broker()->reset($d, function (User $u, string $password) {
            $u->forceFill(['password' => $password, 'status' => $u->status === 'invited' ? 'active' : $u->status,
                'failed_attempts' => 0, 'locked_until' => null])->save();
            $u->tokens()->delete();   // every existing session ends after a password change
            Audit::log('تعيين كلمة المرور', 'user', $u->id, null, null, null, $u);
        });
        if ($status !== Password::PASSWORD_RESET) {
            throw new ApiException('INVALID_TOKEN', 'رابط تعيين كلمة المرور غير صالح أو منتهٍ.', 422);
        }

        return Api::ok(['passwordSet' => true]);
    }

    /**
     * POST /auth/forgot-password {email} — e-mails a reset link. The answer is the same whether
     * the address exists or not, so the endpoint cannot be used to discover accounts.
     */
    public function forgotPassword(Request $request): JsonResponse
    {
        $email = mb_strtolower($request->validate(['email' => 'required|email'])['email']);
        $user = User::where('email', $email)->whereIn('status', ['active', 'invited'])->first();
        if ($user) {
            Password::broker()->sendResetLink(['email' => $email]);
        }

        return Api::ok(['sent' => true], ['message' => 'إن كان البريد مسجلًا فستصله رسالة فيها رابط تعيين كلمة المرور.']);
    }

    private function assertRegionsInOrg(?string $orgId, array $regionIds, User $me): void
    {
        if ($me->isSysAdmin() || ! $regionIds || ! $orgId) {
            return;
        }
        $allowed = Organization::find($orgId)?->regions()->pluck('regions.id')->all() ?? [];
        if (array_diff($regionIds, $allowed)) {
            throw new ApiException('REGION_OUT_OF_SCOPE', 'بعض المناطق خارج نطاق مؤسستك.', 403);
        }
    }

    // ---- audit log ----

    /** GET /audit-logs?entity=&entityId=&actor=&action=&from=&to= — sys_admin: all; org_admin: own org (partial). */
    public function audit(Request $request): JsonResponse
    {
        $me = $request->user();
        $p = AuditLog::query()
            ->when(! $me->isSysAdmin(), fn ($q) => $q->where('org_id', $me->org_id))
            ->when($request->query('entity'), fn ($q, $e) => $q->where('entity', $e))
            ->when($request->query('entityId'), fn ($q, $e) => $q->where('entity_id', $e))
            ->when($request->query('actor'), fn ($q, $a) => $q->where('actor_id', $a))
            ->when($request->query('action'), fn ($q, $a) => $q->where('action', 'like', "%{$a}%"))
            ->when($request->query('from'), fn ($q, $f) => $q->where('created_at', '>=', $f))
            ->when($request->query('to'), fn ($q, $t) => $q->where('created_at', '<=', $t.' 23:59:59'))
            ->latest('id')->paginate(min(200, $request->integer('pageSize', 50)));

        return Api::page($p, fn ($a) => Present::audit($a));
    }
}
