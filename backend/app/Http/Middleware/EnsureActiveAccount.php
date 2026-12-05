<?php

namespace App\Http\Middleware;

use App\Support\Api;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Every authenticated request: only access tokens (not refresh tokens) are accepted,
 * and disabled users or users of a suspended organization are refused (US-03, FR-05).
 */
class EnsureActiveAccount
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $token = $user?->currentAccessToken();
        if ($token && method_exists($token, 'can') && ! $token->can('access')) {
            return Api::error('INVALID_TOKEN', 'رمز الدخول غير صالح لهذا الطلب.', 401);
        }
        if ($user && ($user->status !== 'active' || (! $user->isSysAdmin() && $user->organization?->status === 'suspended'))) {
            return Api::error('ACCOUNT_DISABLED', 'الحساب أو المؤسسة موقوفة.', 403);
        }

        return $next($request);
    }
}
