<?php

namespace App\Http\Controllers;

use App\Http\Presenters\Present;
use App\Jobs\ScanHouseholdDuplicates;
use App\Models\AidRecord;
use App\Models\AuditLog;
use App\Models\DuplicateCandidate;
use App\Models\Household;
use App\Models\HouseholdMember;
use App\Models\Need;
use App\Models\User;
use App\Services\Audit;
use App\Services\DuplicateService;
use App\Services\PriorityService;
use App\Support\Api;
use App\Support\ApiException;
use App\Support\ArabicNormalizer;
use App\Support\Pii;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use OpenSpout\Reader\XLSX\Reader;

class HouseholdController extends Controller
{
    /** camelCase (frontend) → snake_case (database). */
    private const MAP = [
        'headName' => 'head_name', 'nationalId' => 'national_id', 'phone' => 'phone', 'gender' => 'gender',
        'birthDate' => 'birth_date', 'regionId' => 'region_id', 'address' => 'address', 'lat' => 'lat', 'lng' => 'lng',
        'membersCount' => 'members_count', 'children' => 'children', 'elderly' => 'elderly', 'disabled' => 'disabled',
        'pregnant' => 'pregnant', 'chronic' => 'chronic', 'housing' => 'housing', 'income' => 'income',
        'femaleHead' => 'female_head', 'fatherOrphaned' => 'father_orphaned', 'needs' => 'needs', 'severity' => 'severity',
        'consent' => 'consent',
    ];

    public function __construct(private DuplicateService $duplicates, private PriorityService $priority) {}

    public static function toSnake(array $in): array
    {
        $out = [];
        foreach ($in as $k => $v) {
            $out[self::MAP[$k] ?? $k] = $v;
        }
        if (isset($in['location']['lat'])) {
            $out['lat'] = $in['location']['lat'];
            $out['lng'] = $in['location']['lng'] ?? null;
        }

        return $out;
    }

    public static function rules(bool $partial = false): array
    {
        $req = $partial ? 'sometimes' : 'required';

        return [
            'head_name' => [$req, 'string', 'min:3', 'max:120'],
            'national_id' => ['nullable', 'string', 'max:20'],
            'phone' => ['nullable', 'string', 'max:20'],
            'gender' => ['nullable', Rule::in(['male', 'female'])],
            'birth_date' => ['nullable', 'date', 'before:today'],
            'region_id' => [$req, 'string', 'exists:regions,id'],
            'address' => ['nullable', 'string', 'max:255'],
            'lat' => ['nullable', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'numeric', 'between:-180,180'],
            'members_count' => [$req, 'integer', 'min:1', 'max:40'],
            'children' => ['sometimes', 'integer', 'min:0', 'max:40'],
            'elderly' => ['sometimes', 'integer', 'min:0', 'max:40'],
            'disabled' => ['sometimes', 'integer', 'min:0', 'max:40'],
            'pregnant' => ['sometimes', 'integer', 'min:0', 'max:40'],
            'chronic' => ['sometimes', 'integer', 'min:0', 'max:40'],
            'housing' => ['sometimes', Rule::in(Household::HOUSING)],
            'income' => ['sometimes', 'integer', 'min:0', 'max:100000'],
            'female_head' => ['sometimes', 'boolean'],
            'father_orphaned' => ['sometimes', 'boolean'],
            'needs' => ['sometimes', 'array'],
            'needs.*' => ['string', 'exists:aid_types,id'],
            'severity' => ['sometimes', 'integer', 'min:1', 'max:5'],
            'consent' => [$partial ? 'sometimes' : 'required', 'accepted'],   // NFR-07
        ];
    }

    private function validated(Request $request, bool $partial = false): array
    {
        $data = Validator::make(self::toSnake($request->except('members')), self::rules($partial), [
            'consent.accepted' => 'يجب تسجيل موافقة الأسرة على مشاركة بياناتها.',
        ])->validate();
        $user = $request->user();
        if (isset($data['region_id']) && ($allowed = $user->scopeRegionIds()) !== null && ! in_array($data['region_id'], $allowed, true)) {
            throw new ApiException('REGION_OUT_OF_SCOPE', 'لا يمكنك تسجيل أسر خارج مناطقك.', 403);
        }
        if (array_key_exists('consent', $data)) {
            unset($data['consent']);
            $data['consent_at'] = now();
        }
        if (isset($data['members_count'])) {
            $vulnerable = ($data['children'] ?? 0) + ($data['elderly'] ?? 0);
            if ($vulnerable > $data['members_count']) {
                throw new ApiException('INVALID_COUNTS', 'عدد الأطفال وكبار السن أكبر من عدد أفراد الأسرة.');
            }
        }

        return $data;
    }

    /** GET /households?q=&regionId=&housing=&minPriority=&sort=priority|name|recent&page=&pageSize= */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $q = trim((string) $request->query('q', ''));
        $query = Household::active()->visibleTo($user)
            ->when($request->query('regionId'), fn ($b, $r) => $b->where('region_id', $r))
            ->when($request->query('housing'), fn ($b, $h) => $b->where('housing', $h))
            ->when($request->integer('minPriority'), fn ($b, $m) => $b->where('priority_score', '>=', $m))
            ->when($q !== '', function ($b) use ($q) {
                // FR-09: fuzzy on the normalized name / address, exact on national id and phone (via HMAC).
                $norm = ArabicNormalizer::normalize($q);
                $b->where(function ($w) use ($q, $norm) {
                    $w->where('head_name_norm', 'like', "%{$norm}%");
                    if (DB::getDriverName() === 'pgsql') {
                        $w->orWhereRaw('head_name_norm % ?', [$norm]);   // pg_trgm fuzzy match (GIN index), tolerates typos
                    }
                    $w
                        ->orWhere('address', 'like', "%{$q}%")
                        ->orWhere('id', $q);
                    if (($id = Pii::normalizeId($q)) !== '') {
                        $w->orWhere('national_id_hash', Pii::hash($id))
                            ->orWhere('phone_hash', Pii::hash(Pii::normalizePhone($q)));
                    }
                });
            });

        match ($request->query('sort', 'priority')) {
            'name' => $query->orderBy('head_name'),
            'recent' => $query->latest(),
            default => $query->orderByDesc('priority_score'),
        };

        $level = Present::householdLevel($user);

        return Api::page($query->paginate(min(1000, $request->integer('pageSize', 10)), ['*'], 'page'),
            fn ($h) => Present::household($h, $level));
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $h = $this->find($request->user(), $id);
        $h->load('members');

        return Api::ok(Present::household($h, Present::householdLevel($request->user())) + [
            'needAssessments' => $h->needAssessments()->latest('assessed_at')->get()->map(fn ($n) => [
                'id' => $n->id, 'category' => $n->category, 'severity' => $n->severity, 'notes' => $n->notes,
                'assessedAt' => $n->assessed_at?->toIso8601String(),
            ]),
        ]);
    }

    /** POST /households/check-duplicate — live alert before saving (US-14). */
    public function checkDuplicate(Request $request): JsonResponse
    {
        $data = self::toSnake($request->except('members'));
        Validator::make($data, ['head_name' => 'required|string|min:2'])->validate();
        $matches = $this->duplicates->findSimilar($data, $request->input('excludeId'));
        $level = Present::householdLevel($request->user()) === 'full' ? 'masked' : 'partial';

        return Api::ok(array_map(fn ($m) => [
            'household' => Present::household($m['household'], $level),
            'score' => $m['score'],
            'classification' => DuplicateService::classify($m['score']),
            'reasons' => $m['reasons'],
        ], $matches));
    }

    /**
     * POST /households. If similar records exist and the user did not explicitly
     * choose "continue as a new household" (confirmNew=true), returns 409 with the matches.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        if (! $request->boolean('confirmNew') && ($matches = $this->duplicates->findSimilar($data))) {
            throw new ApiException('POSSIBLE_DUPLICATE', 'توجد سجلات مشابهة. راجعها أو أرسل confirmNew=true للمتابعة كأسرة جديدة.', 409, [
                'matches' => array_map(fn ($m) => [
                    'household' => Present::household($m['household'], 'masked'), 'score' => $m['score'], 'reasons' => $m['reasons'],
                ], $matches),
            ]);
        }

        $h = DB::transaction(function () use ($data, $request) {
            $user = $request->user();
            $h = Household::create($data + ['created_by' => $user->id, 'org_id' => $user->org_id, 'status' => 'active']);
            foreach ((array) $request->input('members', []) as $m) {
                $this->createMember($h, $m);
            }
            $this->priority->refresh($h);
            Audit::log('تسجيل أسرة جديدة', 'household', $h->id, null, ['regionId' => $h->region_id, 'membersCount' => $h->members_count]);

            return $h;
        });
        ScanHouseholdDuplicates::dispatch($h->id);   // background scan (SRS §7.1 step 4)
        $queued = DuplicateCandidate::where('status', 'pending')->where(fn ($q) => $q->where('household_a', $h->id)->orWhere('household_b', $h->id))->count();

        return Api::created(Present::household($h->load('members')), ['duplicateCandidates' => $queued]);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $h = $this->find($request->user(), $id);
        $data = $this->validated($request, partial: true);
        $before = $h->only(array_keys($data));
        $h->fill($data)->save();
        $this->priority->refresh($h);
        [$b, $a] = Audit::diff($before, $h->only(array_keys($data)));
        if ($a) {
            Audit::log('تعديل بيانات أسرة', 'household', $h->id, $b, $a, $request->input('reason'));
        }
        ScanHouseholdDuplicates::dispatch($h->id);

        return Api::ok(Present::household($h->load('members')));
    }

    /** GET /households/{id}/aid — timeline from all organizations (FR-10). */
    public function aid(Request $request, string $id): JsonResponse
    {
        $h = $this->find($request->user(), $id);

        return Api::ok(AidRecord::with('household:id,head_name,region_id')->where('household_id', $h->id)
            ->latest('delivered_at')->get()->map(fn ($a) => Present::aid($a)));
    }

    /** GET /households/{id}/audit — change history (AuditTimeline). */
    public function audit(Request $request, string $id): JsonResponse
    {
        $h = $this->find($request->user(), $id);
        abort_if($request->user()->role === 'distribution', 403);

        return Api::ok(AuditLog::where('entity_id', $h->id)->latest('id')->limit(100)->get()->map(fn ($a) => Present::audit($a)));
    }

    public function addMember(Request $request, string $id): JsonResponse
    {
        $h = $this->find($request->user(), $id);
        $m = $this->createMember($h, $request->all());
        $h->update(['members_count' => max($h->members_count, $h->members()->count())]);
        $this->priority->refresh($h);
        Audit::log('إضافة فرد', 'household', $h->id, null, ['member' => $m->id]);

        return Api::created(['id' => $m->id, 'name' => $m->name]);
    }

    public function removeMember(Request $request, string $id, string $memberId): JsonResponse
    {
        $h = $this->find($request->user(), $id);
        $m = HouseholdMember::where('household_id', $h->id)->findOrFail($memberId);
        $reason = $request->validate(['reason' => 'required|string|min:3'])['reason'];
        $m->delete();
        Audit::log('حذف فرد', 'household', $h->id, ['member' => $m->id], null, $reason);

        return Api::ok(['deleted' => true]);
    }

    private function createMember(Household $h, array $in): HouseholdMember
    {
        $d = Validator::make($in, [
            'name' => 'required|string|max:120', 'age' => 'nullable|integer|min:0|max:120',
            'gender' => ['nullable', Rule::in(['male', 'female'])], 'relation' => 'nullable|string|max:40',
            'disability' => 'boolean', 'chronicIllness' => 'boolean', 'pregnantOrNursing' => 'boolean',
        ])->validate();

        return $h->members()->create([
            'name' => $d['name'], 'age' => $d['age'] ?? null, 'gender' => $d['gender'] ?? null, 'relation' => $d['relation'] ?? null,
            'disability' => $d['disability'] ?? false, 'chronic_illness' => $d['chronicIllness'] ?? false,
            'pregnant_or_nursing' => $d['pregnantOrNursing'] ?? false,
        ]);
    }

    /** POST /households/{id}/needs — the household severity becomes the average of current assessments. */
    public function addNeed(Request $request, string $id): JsonResponse
    {
        $h = $this->find($request->user(), $id);
        $d = $request->validate([
            'category' => ['required', Rule::in(['food', 'health', 'shelter', 'water', 'cash', 'education', 'hygiene'])],
            'severity' => 'required|integer|min:1|max:5', 'notes' => 'nullable|string|max:1000',
        ]);
        $need = $h->needAssessments()->create($d + ['assessed_at' => now()]);
        $h->update(['severity' => (int) round(Need::where('household_id', $h->id)->avg('severity'))]);
        $this->priority->refresh($h);
        Audit::log('تقييم احتياج', 'household', $h->id, null, ['category' => $d['category'], 'severity' => $d['severity']]);

        return Api::created(['id' => $need->id, 'severity' => $h->severity, 'priorityScore' => $h->priority_score]);
    }

    /**
     * POST /households/import (multipart "file": .xlsx or .csv UTF-8). ?commit=0 → preview only (US-07, FR-11).
     * Columns: head_name,national_id,phone,region_id,address,members_count,children,elderly,disabled,
     *          pregnant,chronic,housing,income,female_head,severity,needs (needs separated by "|")
     */
    public function import(Request $request): JsonResponse
    {
        $request->validate(['file' => 'required|file|mimes:csv,txt,xlsx|max:10240']);
        $commit = $request->boolean('commit');
        $file = $request->file('file');
        $all = self::readSheet($file->getRealPath(), strtolower($file->getClientOriginalExtension()));
        $header = array_map(fn ($c) => trim(preg_replace('/^\xEF\xBB\xBF/', '', (string) $c)), array_shift($all) ?? []);
        $rows = [];
        $line = 1;
        $created = 0;
        foreach ($all as $cols) {
            $line++;
            $cols = array_map(fn ($c) => $c instanceof \DateTimeInterface ? $c->format('Y-m-d') : (is_null($c) ? null : (string) $c), $cols);
            if (count(array_filter($cols, fn ($c) => trim((string) $c) !== '')) === 0) {
                continue;
            }
            $raw = array_combine($header, array_pad(array_slice($cols, 0, count($header)), count($header), null));
            $data = array_filter($raw, fn ($v) => $v !== null && $v !== '');
            $data['needs'] = isset($data['needs']) ? explode('|', $data['needs']) : [];
            $data['female_head'] = in_array(mb_strtolower((string) ($data['female_head'] ?? '')), ['1', 'true', 'yes', 'نعم'], true);
            $data['consent'] = true;
            $v = Validator::make($data, self::rules());
            $row = ['line' => $line, 'headName' => $data['head_name'] ?? null, 'errors' => $v->errors()->all(), 'duplicates' => []];
            if (! $row['errors'] && ($scope = $request->user()->scopeRegionIds()) !== null && ! in_array($data['region_id'], $scope, true)) {
                $row['errors'][] = 'المنطقة خارج نطاق مؤسستك.';
            }
            if (! $row['errors']) {
                $row['duplicates'] = array_map(fn ($m) => ['id' => $m['household']->id, 'score' => $m['score']],
                    $this->duplicates->findSimilar($data));
                if ($commit) {
                    unset($data['consent']);
                    $h = Household::create($data + ['consent_at' => now(), 'created_by' => $request->user()->id, 'org_id' => $request->user()->org_id]);
                    $this->priority->refresh($h);
                    ScanHouseholdDuplicates::dispatch($h->id);   // full scan in the background (SRS §7)
                    $row['id'] = $h->id;
                    $created++;
                }
            }
            $rows[] = $row;
        }
        if ($commit) {
            Audit::log('استيراد أسر من ملف', 'household', null, null, ['created' => $created, 'rows' => count($rows)]);
        }

        return Api::ok($rows, [
            'committed' => $commit, 'rows' => count($rows), 'created' => $created,
            'invalid' => count(array_filter($rows, fn ($r) => $r['errors'])),
            'withDuplicates' => count(array_filter($rows, fn ($r) => $r['duplicates'])),
        ]);
    }

    /** All rows of the first sheet (.xlsx via OpenSpout) or of a CSV file. */
    private static function readSheet(string $path, string $ext): array
    {
        $rows = [];
        if ($ext === 'xlsx') {
            $reader = new Reader;
            $reader->open($path);
            foreach ($reader->getSheetIterator() as $sheet) {
                foreach ($sheet->getRowIterator() as $row) {
                    $rows[] = $row->toArray();
                }
                break;   // first sheet only
            }
            $reader->close();

            return $rows;
        }
        $fh = fopen($path, 'r');
        while (($cols = fgetcsv($fh)) !== false) {
            $rows[] = $cols;
        }
        fclose($fh);

        return $rows;
    }

    private function find(User $user, string $id): Household
    {
        return Household::visibleTo($user)->findOrFail($id);
    }
}
