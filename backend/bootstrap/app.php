<?php

use App\Http\Middleware\EnsureActiveAccount;
use App\Http\Middleware\EnsureRole;
use App\Http\Middleware\SecurityHeaders;
use App\Support\Api;
use App\Support\ApiException;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'role' => EnsureRole::class,
            'active' => EnsureActiveAccount::class,
        ]);
        $middleware->api(prepend: [SecurityHeaders::class]);
        // API guests get a JSON 401 — never a redirect to a (non-existent) login page (found by OWASP ZAP).
        $middleware->redirectGuestsTo(fn (Request $r) => $r->is('api/*') ? null : '/login');
        // The refresh token cookie is read raw by /auth/refresh.
        $middleware->encryptCookies(except: ['adl_refresh']);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(fn (Request $r) => $r->is('api/*') || $r->expectsJson());
        // Expected business outcomes (wrong password, duplicate warning…) are answers, not server errors.
        $exceptions->dontReport([ApiException::class]);

        // Every API error uses the { data:null, meta:{}, error:{code,message,details} } envelope.
        $exceptions->render(function (Throwable $e, Request $r) {
            if (! $r->is('api/*')) {
                return null;
            }

            return match (true) {
                $e instanceof ApiException => Api::error($e->errorCode, $e->getMessage(), $e->status, $e->details),
                $e instanceof ValidationException => Api::error('VALIDATION', 'البيانات المدخلة غير صالحة.', 422, ['fields' => $e->errors()]),
                $e instanceof AuthenticationException => Api::error('UNAUTHENTICATED', 'يجب تسجيل الدخول.', 401),
                $e instanceof AuthorizationException => Api::error('FORBIDDEN', 'لا تملك صلاحية تنفيذ هذه العملية.', 403),
                $e instanceof ModelNotFoundException,
                $e instanceof NotFoundHttpException => Api::error('NOT_FOUND', 'العنصر المطلوب غير موجود أو خارج نطاق صلاحياتك.', 404),
                $e instanceof ThrottleRequestsException => Api::error('RATE_LIMITED', 'طلبات كثيرة. حاول بعد قليل.', 429),
                $e instanceof HttpExceptionInterface => Api::error('HTTP_'.$e->getStatusCode(), $e->getMessage() ?: 'خطأ في الطلب.', $e->getStatusCode()),
                default => config('app.debug') ? null : Api::error('SERVER_ERROR', 'حدث خطأ غير متوقع.', 500),
            };
        });
    })->create();
