<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Emergency stop for automated components (SRS §10.4 "إيقاف الطوارئ").
 * A system admin can switch any of them off; the system then falls back to manual work:
 *  - duplicates: no live alerts, no candidate generation (reviewers can still decide existing pairs)
 *  - priority:   scores are frozen (no recompute); lists fall back to registration order
 *  - scheduling: no ranked suggestions; programme managers pick households manually
 *  - sms:        messages are logged as "queued" but not handed to the provider
 *  - ai_service: the Python matching service is bypassed (rules inside Laravel are used)
 */
class Automation
{
    public const COMPONENTS = [
        'duplicates' => 'كشف التكرار الآلي',
        'priority' => 'حساب مؤشر الأولوية',
        'scheduling' => 'اقتراح الأسر وترتيبها للبرامج',
        'sms' => 'إرسال الرسائل',
        'ai_service' => 'خدمة الذكاء الاصطناعي (Python)',
    ];

    private const KEY = 'automation';

    public static function all(): array
    {
        $stored = Cache::remember('adl.automation', 60, fn () => json_decode(
            DB::table('system_settings')->where('key', self::KEY)->value('value') ?? '{}', true) ?: []);

        return array_map(fn ($k) => (bool) ($stored[$k] ?? true), array_combine(array_keys(self::COMPONENTS), array_keys(self::COMPONENTS)));
    }

    public static function enabled(string $component): bool
    {
        return self::all()[$component] ?? true;
    }

    public static function set(array $switches, ?string $by): array
    {
        $current = array_merge(self::all(), array_intersect_key(array_map('boolval', $switches), self::COMPONENTS));
        DB::table('system_settings')->updateOrInsert(['key' => self::KEY],
            ['value' => json_encode($current), 'updated_by' => $by, 'updated_at' => now(), 'created_at' => now()]);
        Cache::forget('adl.automation');

        return $current;
    }
}
