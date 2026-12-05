<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;

/** Writes append-only audit entries for every sensitive operation (FR-35). */
class Audit
{
    public static function log(string $action, string $entity, ?string $entityId, mixed $before = null,
        mixed $after = null, ?string $reason = null, ?User $actor = null): AuditLog
    {
        $actor ??= auth()->user();

        return AuditLog::create([
            'actor_id' => $actor?->id,
            'actor_name' => $actor?->name ?? 'system',
            'role' => $actor?->role,
            'org_id' => $actor?->org_id,
            'action' => $action,
            'entity' => $entity,
            'entity_id' => $entityId,
            'before' => self::wrap($before),
            'after' => self::wrap($after),
            'reason' => $reason,
            'ip' => request()?->ip(),
        ]);
    }

    private static function wrap(mixed $v): ?array
    {
        return $v === null ? null : (is_array($v) ? $v : ['value' => $v]);
    }

    /** Only the changed fields, before and after (never encrypted identifiers in clear). */
    public static function diff(array $before, array $after, array $hide = ['national_id', 'phone', 'head_name', 'address', 'birth_date']): array
    {
        $b = $a = [];
        foreach ($after as $k => $v) {
            if (($before[$k] ?? null) != $v) {
                $b[$k] = in_array($k, $hide) ? '•••' : ($before[$k] ?? null);
                $a[$k] = in_array($k, $hide) ? '•••' : $v;
            }
        }

        return [$b, $a];
    }
}
