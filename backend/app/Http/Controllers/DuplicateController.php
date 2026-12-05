<?php

namespace App\Http\Controllers;

use App\Http\Presenters\Present;
use App\Models\DuplicateCandidate;
use App\Models\Household;
use App\Services\Audit;
use App\Services\DuplicateService;
use App\Support\Api;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DuplicateController extends Controller
{
    public function __construct(private DuplicateService $duplicates) {}

    /** GET /duplicates?status=pending|merged|rejected|all — ranked by similarity (US-12). */
    public function index(Request $request): JsonResponse
    {
        $status = $request->query('status', 'pending');
        $p = DuplicateCandidate::with(['left', 'right'])
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->orderByDesc('score')->orderByDesc('created_at')
            ->paginate(min(100, $request->integer('pageSize', 20)));

        return Api::page($p, fn ($c) => Present::duplicate($c), [
            'counts' => DuplicateCandidate::selectRaw('status, count(*) c')->groupBy('status')->pluck('c', 'status'),
        ]);
    }

    public function show(string $id): JsonResponse
    {
        $c = DuplicateCandidate::with(['left.members', 'right.members'])->findOrFail($id);

        return Api::ok(Present::duplicate($c));
    }

    /** POST /duplicates/{id}/merge {keepId?, reason} — reviewer decision only (FR-19). */
    public function merge(Request $request, string $id): JsonResponse
    {
        $d = $request->validate(['keepId' => 'nullable|string', 'reason' => 'required|string|min:5|max:1000']);
        $c = DuplicateCandidate::findOrFail($id);
        $keep = $d['keepId'] ?? $this->olderOf($c);

        return Api::ok(Present::duplicate($this->duplicates->merge($c, $keep, $d['reason'], $request->user())->load(['left', 'right'])));
    }

    /** POST /duplicates/{id}/reject {reason} — the pair will not be suggested again (FR-20). */
    public function reject(Request $request, string $id): JsonResponse
    {
        $reason = $request->validate(['reason' => 'required|string|min:5|max:1000'])['reason'];
        $c = DuplicateCandidate::findOrFail($id);

        return Api::ok(Present::duplicate($this->duplicates->reject($c, $reason, $request->user())->load(['left', 'right'])));
    }

    /** POST /duplicates/scan — full rescan of all active households. */
    public function scan(Request $request): JsonResponse
    {
        $created = 0;
        Household::active()->chunkById(200, function ($chunk) use (&$created) {
            foreach ($chunk as $h) {
                $created += $this->duplicates->scan($h);
            }
        });
        Audit::log('فحص تكرار شامل', 'duplicate', null, null, ['created' => $created]);

        return Api::ok(['created' => $created]);
    }

    private function olderOf(DuplicateCandidate $c): string
    {
        $a = Household::find($c->household_a);
        $b = Household::find($c->household_b);

        return $a->created_at <= $b->created_at ? $a->id : $b->id;
    }
}
