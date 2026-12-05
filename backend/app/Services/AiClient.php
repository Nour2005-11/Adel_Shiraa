<?php

namespace App\Services;

use App\Models\Household;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Client for the internal Python/FastAPI AI service (SRS §7, §10.5).
 * The service is never exposed to the internet; requests carry a shared key.
 * Any failure (service down, disabled, timeout) returns null so callers fall back
 * to the PHP implementation of the same rules — registration never stops.
 */
class AiClient
{
    public function enabled(): bool
    {
        return (bool) config('adl.ai.url') && Automation::enabled('ai_service')
            && ! Cache::has('adl.ai.down');   // circuit breaker after a failure
    }

    /**
     * @return array<int, array{id:string, score:int, reasons:array}>|null
     */
    public function match(array $record, Collection $candidates): ?array
    {
        if (! $this->enabled() || $candidates->isEmpty()) {
            return $candidates->isEmpty() && $this->enabled() ? [] : null;
        }
        $res = $this->post('/match', [
            'record' => self::fields($record),
            'candidates' => $candidates->map(fn (Household $h) => ['id' => $h->id] + self::fields([
                'head_name' => $h->head_name, 'national_id' => $h->national_id, 'phone' => $h->phone,
                'birth_date' => $h->birth_date?->toDateString(), 'members_count' => $h->members_count,
                'address' => $h->address, 'region_id' => $h->region_id,
            ]))->values()->all(),
        ]);

        return $res['pairs'] ?? null;
    }

    /** Need-category suggestion with explanation (SRS §10.2 phase 2). Advisory only. */
    public function classifyNeed(array $household): ?array
    {
        return $this->enabled() ? $this->post('/classify-need', ['household' => $household]) : null;
    }

    public function health(): array
    {
        if (! config('adl.ai.url')) {
            return ['status' => 'not_configured'];
        }
        try {
            $r = Http::timeout(2)->withHeaders(['X-ADL-Key' => (string) config('adl.ai.key')])->get(config('adl.ai.url').'/health');

            return $r->ok() ? $r->json() + ['reachable' => true] : ['reachable' => false, 'status' => $r->status()];
        } catch (Throwable $e) {
            return ['reachable' => false, 'error' => $e->getMessage()];
        }
    }

    private static function fields(array $a): array
    {
        return [
            'head_name' => $a['head_name'] ?? '',
            'national_id' => $a['national_id'] ?? null,
            'phone' => $a['phone'] ?? null,
            'birth_date' => isset($a['birth_date']) ? substr((string) $a['birth_date'], 0, 10) : null,
            'members_count' => isset($a['members_count']) ? (int) $a['members_count'] : null,
            'address' => $a['address'] ?? null,
            'region_id' => $a['region_id'] ?? null,
        ];
    }

    private function post(string $path, array $body): ?array
    {
        try {
            $r = Http::timeout((int) config('adl.ai.timeout', 3))
                ->withHeaders(['X-ADL-Key' => (string) config('adl.ai.key')])
                ->acceptJson()->post(config('adl.ai.url').$path, $body);
            if ($r->successful()) {
                return $r->json();
            }
            Log::warning('[ai-service] HTTP '.$r->status().' on '.$path);
        } catch (Throwable $e) {
            Log::warning('[ai-service] unreachable: '.$e->getMessage());
        }
        Cache::put('adl.ai.down', true, 60);   // fall back to local rules for a minute

        return null;
    }
}
