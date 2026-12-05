<?php

namespace App\Providers;

use App\Services\Sms\MockSmsProvider;
use App\Services\Sms\SmsProvider;
use Dedoc\Scramble\Scramble;
use Dedoc\Scramble\Support\Generator\OpenApi;
use Dedoc\Scramble\Support\Generator\SecurityScheme;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use InvalidArgumentException;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // FR-31: swap the provider through ADL_SMS_DRIVER without touching the code.
        $this->app->bind(SmsProvider::class, fn () => match (config('adl.sms_driver')) {
            'mock' => new MockSmsProvider,
            default => throw new InvalidArgumentException('Unknown SMS driver: '.config('adl.sms_driver')),
        });
    }

    public function boot(): void
    {
        // NFR-04: 100 requests / minute per user, 10 login attempts / minute per IP.
        // (Overridable only through the process environment, e.g. for an isolated load-test server.)
        RateLimiter::for('api', fn (Request $r) => Limit::perMinute(config('adl.rate.api'))->by($r->user()?->id ?: $r->ip()));
        // Per account (or per endpoint when there is no email, e.g. refresh) plus a wider per-IP cap:
        // several staff behind one NAT at a field site must not lock each other out. Brute force on a
        // single account is also stopped by the 5-attempt lockout in AuthController.
        RateLimiter::for('login', function (Request $r) {
            $per = (int) config('adl.rate.login');
            $who = mb_strtolower(trim((string) $r->input('email', ''))) ?: $r->path();

            return [
                Limit::perMinute($per)->by('acct:'.$r->ip().'|'.$who),
                Limit::perMinute($per * 10)->by('ip:'.$r->ip()),
            ];
        });

        // OpenAPI docs at /docs/api (JSON: /docs/api.json): Bearer auth for every route.
        Scramble::configure()->withDocumentTransformers(function (OpenApi $openApi) {
            $openApi->secure(SecurityScheme::http('bearer'));
        });
        // Docs are open locally; elsewhere only when ADL_PUBLIC_DOCS=true.
        Gate::define('viewApiDocs', fn ($user = null) => app()->isLocal() || config('adl.public_docs'));
    }
}
