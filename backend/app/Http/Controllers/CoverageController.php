<?php

namespace App\Http\Controllers;

use App\Models\Region;
use App\Services\Audit;
use App\Services\CoverageService;
use App\Support\Api;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CoverageController extends Controller
{
    public function __construct(private CoverageService $coverage) {}

    /** GET /coverage?from=&to=&aidType=&org= — per-region coverage for the map (US-18..20). */
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate([
            'from' => 'nullable|date', 'to' => 'nullable|date|after_or_equal:from',
            'aidType' => 'nullable|string|exists:aid_types,id', 'org' => 'nullable|string|exists:organizations,id',
        ]);

        return Api::ok($this->coverage->regions($request->user(), $f), [
            'period' => $this->coverage->period($f),
            'bands' => ['critical' => '<30', 'weak' => '30-49', 'medium' => '50-69', 'good' => '>=70'],
        ]);
    }

    /** GET /regions — lookup list (id, name, center, polygon). */
    public function regions(Request $request): JsonResponse
    {
        $regions = Region::query()
            ->when($request->query('level'), fn ($q, $l) => $q->where('level', $l))
            ->orderBy('name')->get();

        return Api::ok($regions->map(fn (Region $r) => [
            'id' => $r->id, 'name' => $r->name, 'nameEn' => $r->name_en, 'governorate' => $r->governorate,
            'level' => $r->level, 'parentId' => $r->parent_id, 'center' => [$r->center_lat, $r->center_lng],
            'polygon' => $r->polygon, 'targetCoverage' => $r->target_coverage,
            'boundary' => ! empty($r->polygon),
        ]));
    }

    /** POST /regions {id?, name, nameEn?, parentId?, level?, targetCoverage?, polygon?} — sys_admin. */
    public function storeRegion(Request $request): JsonResponse
    {
        $d = $this->validateRegion($request, true);
        $r = Region::create($d);
        Audit::log('إضافة منطقة', 'region', $r->id, null, ['name' => $r->name]);

        return Api::created(['id' => $r->id, 'name' => $r->name]);
    }

    /** PATCH /regions/{id} */
    public function updateRegion(Request $request, string $id): JsonResponse
    {
        $r = Region::findOrFail($id);
        $before = $r->only(['name', 'target_coverage', 'parent_id']);
        $r->update($this->validateRegion($request, false));
        Audit::log('تعديل منطقة', 'region', $r->id, $before, $r->only(['name', 'target_coverage', 'parent_id']));

        return Api::ok(['id' => $r->id, 'name' => $r->name, 'targetCoverage' => $r->target_coverage]);
    }

    private function validateRegion(Request $request, bool $creating): array
    {
        $req = $creating ? 'required' : 'sometimes';
        $d = $request->validate([
            'id' => ['nullable', 'string', 'max:40', 'regex:/^[a-z0-9_-]+$/', 'unique:regions,id'],
            'name' => "$req|string|max:120", 'nameEn' => 'nullable|string|max:120',
            'parentId' => 'nullable|string|exists:regions,id', 'level' => 'nullable|in:governorate,area,neighborhood',
            'targetCoverage' => 'nullable|integer|min:0|max:100',
            'polygon' => 'nullable|array|min:3', 'polygon.*' => 'array|size:2',
        ]);
        $out = array_filter([
            'id' => $d['id'] ?? null, 'name' => $d['name'] ?? null, 'name_en' => $d['nameEn'] ?? null,
            'parent_id' => $d['parentId'] ?? null, 'level' => $d['level'] ?? null,
            'target_coverage' => $d['targetCoverage'] ?? null, 'polygon' => $d['polygon'] ?? null,
        ], fn ($v) => $v !== null);
        if (isset($out['polygon'])) {
            $lat = array_column($out['polygon'], 0);
            $lng = array_column($out['polygon'], 1);
            $out['center_lat'] = array_sum($lat) / count($lat);
            $out['center_lng'] = array_sum($lng) / count($lng);
        }

        return $out;
    }

    /**
     * GET /regions/locate?lat=&lng= — which region contains a point (auto-fill the region from GPS).
     * PostGIS: ST_Contains on the GiST-indexed geometry; other databases: ray casting on the JSON polygon.
     */
    public function locate(Request $request): JsonResponse
    {
        $d = $request->validate(['lat' => 'required|numeric|between:-90,90', 'lng' => 'required|numeric|between:-180,180']);
        if (DB::getDriverName() === 'pgsql') {
            $id = DB::table('regions')->whereRaw('ST_Contains(geom, ST_SetSRID(ST_MakePoint(?, ?), 4326))', [$d['lng'], $d['lat']])->value('id');
        } else {
            $id = Region::whereNotNull('polygon')->get()->first(fn (Region $r) => self::inPolygon($d['lat'], $d['lng'], $r->polygon))?->id;
        }
        $r = $id ? Region::find($id) : null;

        return Api::ok($r ? ['id' => $r->id, 'name' => $r->name, 'nameEn' => $r->name_en] : null, ['found' => (bool) $r]);
    }

    private static function inPolygon(float $lat, float $lng, array $poly): bool
    {
        $inside = false;
        for ($i = 0, $j = count($poly) - 1; $i < count($poly); $j = $i++) {
            [$yi, $xi] = $poly[$i];
            [$yj, $xj] = $poly[$j];
            if ((($yi > $lat) !== ($yj > $lat)) && ($lng < ($xj - $xi) * ($lat - $yi) / (($yj - $yi) ?: 1e-12) + $xi)) {
                $inside = ! $inside;
            }
        }

        return $inside;
    }

    /** GET /regions/{id}/geojson — polygon as a GeoJSON Feature ([lng,lat] order); PostGIS simplifies it (§11.2). */
    public function geojson(string $id): JsonResponse
    {
        $r = Region::findOrFail($id);
        if (DB::getDriverName() === 'pgsql' && ($geo = DB::table('regions')->where('id', $id)
            ->selectRaw('ST_AsGeoJSON(ST_SimplifyPreserveTopology(geom, 0.0005)) as g')->value('g'))) {
            return response()->json(['type' => 'Feature', 'properties' => ['id' => $r->id, 'name' => $r->name, 'nameEn' => $r->name_en],
                'geometry' => json_decode($geo, true)], 200, [], JSON_UNESCAPED_UNICODE);
        }
        $ring = array_map(fn ($p) => [$p[1], $p[0]], $r->polygon ?? []);
        if ($ring && $ring[0] !== end($ring)) {
            $ring[] = $ring[0];
        }

        return response()->json([
            'type' => 'Feature',
            'properties' => ['id' => $r->id, 'name' => $r->name, 'nameEn' => $r->name_en],
            'geometry' => ['type' => 'Polygon', 'coordinates' => [$ring]],
        ], 200, [], JSON_UNESCAPED_UNICODE);
    }
}
