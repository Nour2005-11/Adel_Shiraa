<?php

namespace App\Http\Middleware;

use App\Support\Api;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Route-level RBAC: ->middleware('role:sys_admin,org_admin') (FR-03). */
class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();
        if (! $user || ! in_array($user->role, $roles, true)) {
            return Api::error('FORBIDDEN', 'لا تملك صلاحية تنفيذ هذه العملية.', 403);
        }

        return $next($request);
    }
}
