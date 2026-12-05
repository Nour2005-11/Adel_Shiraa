<?php

namespace App\Support;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;

/** Uniform response envelope: { data, meta, error } (SRS §9.3). */
final class Api
{
    public static function ok(mixed $data = null, array $meta = [], int $status = 200): JsonResponse
    {
        return response()->json([
            'data' => $data,
            'meta' => (object) $meta,
            'error' => null,
        ], $status, [], JSON_UNESCAPED_UNICODE);
    }

    public static function created(mixed $data, array $meta = []): JsonResponse
    {
        return self::ok($data, $meta, 201);
    }

    /** Paginated list: data = rows, meta = {total, page, pageSize, lastPage}. */
    public static function page(LengthAwarePaginator $p, callable $map, array $meta = []): JsonResponse
    {
        return self::ok(
            collect($p->items())->map($map)->values(),
            ['total' => $p->total(), 'page' => $p->currentPage(), 'pageSize' => $p->perPage(), 'lastPage' => $p->lastPage()] + $meta,
        );
    }

    public static function error(string $code, string $message, int $status, array $details = []): JsonResponse
    {
        return response()->json([
            'data' => null,
            'meta' => (object) [],
            'error' => ['code' => $code, 'message' => $message, 'details' => (object) $details],
        ], $status, [], JSON_UNESCAPED_UNICODE);
    }
}
