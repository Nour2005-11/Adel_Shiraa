<?php

return [
    // Separate key for the national-id / phone search hashes (NFR-02). Falls back to APP_KEY.
    'pii_hmac_key' => env('ADL_PII_HMAC_KEY'),

    'auth' => [
        'access_ttl_minutes' => (int) env('ADL_ACCESS_TTL', 15),      // FR-02
        'refresh_ttl_days' => (int) env('ADL_REFRESH_TTL_DAYS', 7),
        'max_failed_attempts' => 5,                                  // FR-04
        'lock_minutes' => 15,
        'refresh_cookie' => 'adl_refresh',
        'refresh_in_body' => (bool) env('ADL_REFRESH_IN_BODY', false),
    ],

    'duplicates' => [
        'alert_threshold' => 0.55,   // live alert while registering (top 3)
        'review_threshold' => 0.70,  // FR-17: 0.70–0.90 needs review
        'likely_threshold' => 0.90,  // FR-17: > 0.90 likely duplicate
    ],

    'coverage' => [
        'default_period_days' => 30,
        'k_anonymity' => 5,          // NFR-06 / FR-28
    ],

    'archive_after_months' => 24,    // NFR-08

    'sms_driver' => env('ADL_SMS_DRIVER', 'mock'),

    // Internal Python/FastAPI service (SRS §10.5). Empty URL = use the PHP rules only.
    'ai' => [
        'url' => rtrim((string) env('ADL_AI_URL', ''), '/'),
        'key' => env('ADL_AI_KEY'),
        'timeout' => (int) env('ADL_AI_TIMEOUT', 3),
    ],

    // NFR-04 rate limits (per user / per IP for login). Raise only for an isolated load-test server.
    'rate' => [
        'api' => (int) env('ADL_RATE_API', 100),
        'login' => (int) env('ADL_RATE_LOGIN', 10),
    ],

    // PostgreSQL: migrations run as the table owner; the API connects as a role without DDL rights.
    'db_owner' => ['username' => env('DB_OWNER_USERNAME'), 'password' => env('DB_OWNER_PASSWORD')],

    'public_docs' => (bool) env('ADL_PUBLIC_DOCS', false),   // /docs/api outside local env

    'auth_idle_minutes' => (int) env('ADL_IDLE_MINUTES', 30),   // US-01: session ends after 30 min of inactivity

    'reminder_hours' => 24,                                      // §11.4 reminder before the appointment

    'coverage_cache_minutes' => 15,                              // §11.1 refreshed every 15 min or on each delivery

    'frontend_url' => rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/'),

    'frontend_origins' => array_filter(explode(',', env('FRONTEND_ORIGINS', 'http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173'))),
];
