<?php

namespace App\Http\Controllers;

use App\Models\AidType;
use App\Models\Organization;
use App\Services\PriorityService;
use App\Support\Api;
use Illuminate\Http\JsonResponse;

/** GET /lookups — static lists the UI needs (aid types, housing, roles, organizations). */
class LookupController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return Api::ok([
            'aidTypes' => AidType::orderBy('name')->get()->map(fn ($t) => [
                'id' => $t->id, 'name' => $t->name, 'nameEn' => $t->name_en, 'unit' => $t->unit,
                'color' => $t->color, 'minIntervalDays' => $t->min_interval_days,
            ]),
            'housing' => collect(PriorityService::HOUSING_LABEL)->map(fn ($label, $id) => ['id' => $id, 'name' => $label])->values(),
            'organizations' => Organization::where('status', 'active')->orderBy('name')->get(['id', 'name', 'name_en'])
                ->map(fn ($o) => ['id' => $o->id, 'name' => $o->name, 'nameEn' => $o->name_en]),
            'roles' => [
                ['id' => 'sys_admin', 'name' => 'مدير النظام'], ['id' => 'org_admin', 'name' => 'مدير مؤسسة'],
                ['id' => 'manager', 'name' => 'مدير برنامج'], ['id' => 'reviewer', 'name' => 'مراجع'],
                ['id' => 'field', 'name' => 'موظف ميداني'], ['id' => 'distribution', 'name' => 'موظف توزيع'],
                ['id' => 'viewer', 'name' => 'مراقب / مانح'],
            ],
            'priorityBands' => [
                ['id' => 'critical', 'name' => 'حرجة', 'min' => 75], ['id' => 'high', 'name' => 'عالية', 'min' => 50],
                ['id' => 'medium', 'name' => 'متوسطة', 'min' => 25], ['id' => 'low', 'name' => 'منخفضة', 'min' => 0],
            ],
        ]);
    }
}
