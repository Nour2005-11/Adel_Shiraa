<?php

namespace Database\Seeders;

use App\Models\AidRecord;
use App\Models\AidType;
use App\Models\Appointment;
use App\Models\Distribution;
use App\Models\DuplicateCandidate;
use App\Models\Household;
use App\Models\HouseholdMember;
use App\Models\MessageTemplate;
use App\Models\Organization;
use App\Models\PriorityWeight;
use App\Models\Region;
use App\Models\User;
use App\Services\DuplicateService;
use App\Services\PriorityService;
use App\Services\SchedulingService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Auth;

/**
 * Synthetic demo data only (SRS §2.6: no real household data in the MVP).
 * Reference data (regions, organizations, users, aid types, templates, programme ids)
 * matches the ADL frontend's demo data so its screens and links line up.
 * Size: ADL_SEED_HOUSEHOLDS (default 400; the SRS test set is 5000).
 * Every demo account uses the password "demo1234".
 */
class DatabaseSeeder extends Seeder
{
    private const MALE = ['أحمد', 'محمد', 'محمود', 'سامي', 'خالد', 'يوسف', 'عمر', 'إبراهيم', 'حسن', 'علي', 'سعيد', 'رياض', 'نضال',
        'تامر', 'باسل', 'زيد', 'أنس', 'كريم', 'سليمان', 'بسام', 'طلال', 'نادر', 'عصام', 'رأفت', 'عبد الله', 'عبد الرحمن'];

    private const FEMALE = ['فاطمة', 'مريم', 'زينب', 'سميرة', 'نجاح', 'إيمان', 'آمنة', 'لمياء', 'حنان', 'وفاء', 'ريما', 'سلوى', 'هبة', 'آية', 'نور', 'أمل', 'سمية'];

    private const FATHER = ['محمد', 'أحمد', 'خليل', 'سليم', 'جمال', 'عادل', 'ناصر', 'فؤاد', 'حسن', 'إبراهيم', 'علي', 'موسى', 'صبحي', 'زياد'];

    private const FAMILY = ['النجار', 'أبو ندى', 'الشريف', 'البطش', 'مقداد', 'أبو سمرة', 'الغول', 'الحلبي', 'ياسين', 'الأغا', 'حسونة', 'الشوا',
        'أبو راس', 'القطاوي', 'الحايك', 'القدرة', 'الشمالي', 'أبو ظاهر', 'البنا', 'حمدان', 'شاهين', 'أبو العوف', 'اللوح', 'الشرباصي'];

    private const STREETS = ['شارع الوحدة', 'شارع عمر المختار', 'شارع الجلاء', 'شارع الثلاثيني', 'شارع البحر', 'حي الأمل', 'شارع المدارس', 'شارع صلاح الدين'];

    public function run(): void
    {
        mt_srand(20261124);
        $this->reference();
        Auth::setUser(User::where('role', 'sys_admin')->first());   // seeding audit entries are attributed to the system admin

        $households = $this->households((int) env('ADL_SEED_HOUSEHOLDS', 400));
        $this->aid($households);

        app(PriorityService::class)->refreshAll();
        $dups = app(DuplicateService::class);
        Household::active()->chunkById(200, fn ($c) => $c->each(fn ($h) => $dups->scan($h)));

        $this->distributions();
        Auth::forgetUser();   // don't leave the seeding identity behind (it would leak into tests)
        $this->command?->info('Seeded '.Household::count().' households, '.HouseholdMember::count().' members, '
            .AidRecord::count().' aid records, '.DuplicateCandidate::count().' duplicate candidates.');
    }

    /** Small hexagon around a centre — schematic boundary for the demo map. */
    private static function hexagon(float $lat, float $lng, float $r = 0.025): array
    {
        return array_map(fn ($i) => [round($lat + $r * sin(deg2rad(60 * $i)), 5), round($lng + $r * 1.15 * cos(deg2rad(60 * $i)), 5)], range(0, 5));
    }

    private function reference(): void
    {
        $regions = [
            ['gaza', 'غزة', 'Gaza City', 'غزة', 31.50, 34.46, 90, true],
            ['jabalia', 'جباليا', 'Jabalia', 'شمال غزة', 31.53, 34.48, 85, true],
            ['khanyounis', 'خان يونس', 'Khan Younis', 'خان يونس', 31.35, 34.30, 90, true],
            ['rafah', 'رفح', 'Rafah', 'رفح', 31.29, 34.25, 90, true],
            ['deirbalah', 'دير البلح', 'Deir al-Balah', 'دير البلح', 31.42, 34.35, 85, true],
            ['beitlahia', 'بيت لاهيا', 'Beit Lahia', 'شمال غزة', 31.55, 34.50, 85, false],
            ['ramallah', 'رام الله', 'Ramallah', 'رام الله والبيرة', 31.90, 35.20, 80, true],
            ['hebron', 'الخليل', 'Hebron', 'الخليل', 31.53, 35.09, 80, true],
        ];
        foreach ($regions as [$id, $name, $en, $gov, $lat, $lng, $target, $boundary]) {
            Region::create(['id' => $id, 'name' => $name, 'name_en' => $en, 'governorate' => $gov, 'level' => 'area',
                'center_lat' => $lat, 'center_lng' => $lng, 'polygon' => $boundary ? self::hexagon($lat, $lng) : null,
                'target_coverage' => $target]);
        }

        $all = array_column($regions, 0);
        $orgs = [
            ['org-adl', 'منظومة عَد ل', 'ADL Platform', 'platform', 'active', '2026-01-12', $all],
            ['org-prcs', 'الهلال الأحمر الفلسطيني', 'Palestine Red Crescent', 'humanitarian', 'active', '2026-02-03', ['gaza', 'jabalia', 'khanyounis', 'rafah']],
            ['org-unrwa', 'وكالة الغوث (الأونروا)', 'UNRWA', 'un_agency', 'active', '2026-02-10', ['khanyounis', 'rafah', 'beitlahia', 'jabalia']],
            ['org-wfp', 'برنامج الأغذية العالمي', 'World Food Programme', 'un_agency', 'active', '2026-03-01', ['gaza', 'jabalia', 'deirbalah']],
            ['org-parc', 'جمعية الإغاثة الزراعية', 'Agricultural Relief', 'local_ngo', 'active', '2026-03-18', ['deirbalah', 'gaza']],
            ['org-taaruf', 'مؤسسة التعاون', 'Taawon', 'local_ngo', 'suspended', '2026-04-02', ['ramallah', 'hebron']],
        ];
        foreach ($orgs as [$id, $name, $en, $type, $status, $since, $regs]) {
            Organization::create(compact('id', 'name', 'type', 'status', 'since') + ['name_en' => $en])->regions()->sync($regs);
        }

        $users = [
            ['u1', 'نور دبور', 'nour@adl.ps', 'field', 'org-prcs', ['gaza', 'khanyounis'], 'active'],
            ['u2', 'سامي أبو شقرة', 'sami@adl.ps', 'reviewer', 'org-prcs', ['gaza'], 'active'],
            ['u3', 'ليان قاسم', 'layan@adl.ps', 'org_admin', 'org-prcs', ['gaza', 'khanyounis', 'rafah'], 'active'],
            ['u4', 'محمود الحلبي', 'mahmoud@adl.ps', 'distribution', 'org-prcs', ['gaza', 'khanyounis'], 'active'],
            ['u5', 'هبة الشريف', 'heba@adl.ps', 'sys_admin', 'org-adl', $all, 'active'],
            ['u6', 'عمر الزعنون', 'omar@adl.ps', 'field', 'org-unrwa', ['khanyounis'], 'active'],
            ['u7', 'رنا أبو ندى', 'rana@adl.ps', 'viewer', 'org-wfp', [], 'active'],
            ['u8', 'خالد المصري', 'khaled@adl.ps', 'reviewer', 'org-unrwa', ['rafah'], 'disabled'],
            ['u9', 'دعاء سالم', 'duaa@adl.ps', 'field', 'org-parc', ['deirbalah'], 'invited'],
        ];
        foreach ($users as [$id, $name, $email, $role, $org, $regs, $status]) {
            User::create(['id' => $id, 'name' => $name, 'email' => $email, 'role' => $role, 'org_id' => $org,
                'status' => $status, 'password' => 'demo1234', 'phone' => '059'.mt_rand(1000000, 9999999)])->regions()->sync($regs);
        }
        User::whereIn('id', ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7'])->update(['last_login_at' => now()->subHours(mt_rand(1, 72))]);

        $types = [
            ['food', 'سلة غذائية', 'Food basket', 'سلة', '#035966', 30],
            ['flour', 'طحين', 'Flour', 'كيس 50كغ', '#0e7a89', 30],
            ['water', 'مياه شرب', 'Drinking water', 'لتر', '#4a9aa6', 7],
            ['cash', 'مساعدة نقدية', 'Cash assistance', 'شيكل', '#d5b177', 30],
            ['hygiene', 'حزمة نظافة', 'Hygiene kit', 'حزمة', '#6FA3A9', 30],
            ['medical', 'مستلزمات طبية', 'Medical supplies', 'حزمة', '#C62828', 30],
            ['shelter', 'مواد إيواء', 'Shelter items', 'طقم', '#ED8C00', 90],
        ];
        foreach ($types as [$id, $name, $en, $unit, $color, $days]) {
            AidType::create(['id' => $id, 'name' => $name, 'name_en' => $en, 'unit' => $unit, 'color' => $color, 'min_interval_days' => $days]);
        }

        PriorityWeight::create(['version' => 1, 'weights' => PriorityService::DEFAULT_WEIGHTS, 'active' => true, 'created_by' => 'u5']);

        $tpls = [
            ['T-1', 'تأكيد موعد استلام', true, 'مرحبًا {name}، موعد استلام المساعدة يوم {date} الساعة {time} في {site}. رمز الاستلام: {code}. يرجى الحضور قبل الموعد بـ 15 دقيقة.'],
            ['T-2', 'تذكير قبل 24 ساعة', true, 'تذكير: {name}، لديك موعد استلام غدًا {date} الساعة {time} في {site}. رمزك {code}.'],
            ['T-3', 'عدم الحضور وإعادة الجدولة', true, '{name}، لم نتمكن من تسجيل استلامك اليوم. يرجى التواصل مع مكتب {site} لإعادة الجدولة. رمزك {code}.'],
            ['T-4', 'إشعار تغيير موقع التوزيع', false, 'تنبيه: تم تغيير موقع التوزيع إلى {site} يوم {date} الساعة {time}. نعتذر عن أي إزعاج.'],
            ['T-5', 'إشعار قائمة الانتظار', true, '{name}، تم إدراج أسرتك في قائمة انتظار البرنامج القادم. سنبلغك بالموعد فور توفره.'],
        ];
        foreach ($tpls as [$id, $name, $active, $body]) {
            preg_match_all('/\{(\w+)\}/', $body, $m);
            MessageTemplate::create(['id' => $id, 'name' => $name, 'channel' => 'sms', 'active' => $active, 'body' => $body,
                'variables' => array_values(array_unique($m[1]))]);
        }
    }

    private function pick(array $a)
    {
        return $a[mt_rand(0, count($a) - 1)];
    }

    /** Members consistent with the household's vulnerability counts. */
    private function members(Household $h, string $family): void
    {
        $rows = [['name' => $h->head_name, 'relation' => $h->female_head ? 'ربة الأسرة' : 'رب الأسرة', 'age' => mt_rand(28, 62),
            'gender' => $h->gender, 'disability' => false, 'chronic' => false, 'pregnant' => false]];
        for ($i = 1; $i < $h->members_count; $i++) {
            $female = mt_rand(0, 1) === 1;
            $rows[] = ['name' => ($female ? $this->pick(self::FEMALE) : $this->pick(self::MALE)).' '.$family,
                'relation' => $i === 1 && ! $h->female_head ? 'الزوجة' : ($female ? 'ابنة' : 'ابن'),
                'age' => mt_rand(6, 25), 'gender' => $i === 1 && ! $h->female_head ? 'female' : ($female ? 'female' : 'male'),
                'disability' => false, 'chronic' => false, 'pregnant' => false];
        }
        $idx = range(1, max(1, count($rows) - 1));
        shuffle($idx);
        foreach (range(1, $h->children) as $_) {
            if ($h->children && ($k = array_shift($idx))) {
                $rows[$k]['age'] = mt_rand(0, 4);
                $rows[$k]['relation'] = $rows[$k]['gender'] === 'female' ? 'ابنة' : 'ابن';
            }
        }
        foreach (range(1, $h->elderly) as $_) {
            if ($h->elderly && ($k = array_shift($idx))) {
                $rows[$k]['age'] = mt_rand(66, 84);
                $rows[$k]['relation'] = $rows[$k]['gender'] === 'female' ? 'الجدة' : 'الجد';
            }
        }
        if ($h->disabled && count($rows) > 1) {
            $rows[mt_rand(1, count($rows) - 1)]['disability'] = true;
        }
        if ($h->chronic) {
            $rows[mt_rand(0, count($rows) - 1)]['chronic'] = true;
        }
        if ($h->pregnant && isset($rows[1]) && $rows[1]['gender'] === 'female') {
            $rows[1]['pregnant'] = true;
            $rows[1]['age'] = mt_rand(22, 38);
        }
        foreach ($rows as $r) {
            $h->members()->create(['name' => $r['name'], 'relation' => $r['relation'], 'age' => $r['age'], 'gender' => $r['gender'],
                'disability' => $r['disability'], 'chronic_illness' => $r['chronic'], 'pregnant_or_nursing' => $r['pregnant']]);
        }
    }

    private function households(int $count): array
    {
        $share = ['gaza' => 0.22, 'khanyounis' => 0.18, 'jabalia' => 0.15, 'rafah' => 0.14, 'deirbalah' => 0.12,
            'beitlahia' => 0.09, 'ramallah' => 0.05, 'hebron' => 0.05];
        $orgFor = ['gaza' => 'org-prcs', 'jabalia' => 'org-wfp', 'khanyounis' => 'org-unrwa', 'rafah' => 'org-prcs',
            'deirbalah' => 'org-parc', 'beitlahia' => 'org-unrwa', 'ramallah' => 'org-taaruf', 'hebron' => 'org-taaruf'];
        $creator = ['org-prcs' => 'u1', 'org-unrwa' => 'u6', 'org-wfp' => 'u1', 'org-parc' => 'u9', 'org-taaruf' => 'u5'];
        $regionNames = Region::pluck('name', 'id');
        $originals = [];
        $n = 10240;
        foreach ($share as $region => $s) {
            for ($i = 0; $i < (int) round($count * $s * 0.92); $i++) {
                $members = mt_rand(1, 11);
                $female = mt_rand(1, 100) <= 32;
                $family = $this->pick(self::FAMILY);
                $h = Household::create([
                    'id' => 'H-'.(++$n),
                    'head_name' => ($female ? $this->pick(self::FEMALE) : $this->pick(self::MALE)).' '.$this->pick(self::FATHER).' '.$family,
                    'national_id' => $this->pick(['4', '8', '9']).mt_rand(10000000, 99999999),
                    'phone' => '05'.$this->pick(['9', '6']).mt_rand(1000000, 9999999),
                    'gender' => $female ? 'female' : 'male',
                    'birth_date' => now()->subYears(mt_rand(22, 70))->subDays(mt_rand(0, 364))->toDateString(),
                    'region_id' => $region,
                    'address' => $this->pick(self::STREETS).' — '.$regionNames[$region],
                    'members_count' => $members,
                    'children' => $members > 2 ? mt_rand(0, min(3, $members - 2)) : 0,
                    'elderly' => $members > 1 && mt_rand(1, 100) <= 28 ? 1 : 0,
                    'disabled' => mt_rand(1, 100) <= 16 ? 1 : 0,
                    'pregnant' => ! $female && $members > 1 && mt_rand(1, 100) <= 14 ? 1 : 0,
                    'chronic' => mt_rand(1, 100) <= 30 ? 1 : 0,
                    'housing' => $this->pick(in_array($region, ['ramallah', 'hebron']) ? ['owned_safe', 'rented_damaged', 'owned_safe'] : Household::HOUSING),
                    'income' => mt_rand(1, 100) <= 40 ? 0 : mt_rand(200, 2200),
                    'female_head' => $female,
                    'father_orphaned' => ! $female && mt_rand(1, 100) <= 8,
                    'needs' => array_values(array_unique([$this->pick(['food', 'flour', 'water', 'cash', 'hygiene', 'medical', 'shelter']), $this->pick(['food', 'flour', 'water', 'hygiene'])])),
                    'severity' => mt_rand(2, 5),
                    'consent_at' => now()->subDays(mt_rand(10, 300)),
                    'created_by' => $creator[$orgFor[$region]],
                    'org_id' => $orgFor[$region],
                ]);
                $h->created_at = now()->subDays(mt_rand(5, 330));
                $h->saveQuietly();
                $this->members($h, $family);
                $originals[] = $h;
            }
        }

        // ~8% intentional duplicates: spelling variants, swapped id digits, same phone (SRS §12.1 test data).
        $dupCount = (int) round($count * 0.08);
        for ($i = 0; $i < $dupCount; $i++) {
            $src = $originals[mt_rand(0, count($originals) - 1)];
            $variant = $i % 4;
            $name = match ($variant) {
                0 => str_replace(['أ', 'إ'], 'ا', $src->head_name),
                1 => str_replace('ة', 'ه', $src->head_name),
                2 => $src->head_name,
                default => str_replace('عبد ال', 'عبدال', $src->head_name),
            };
            $id = $src->national_id;
            if ($variant === 2) {
                $id = substr($id, 0, 4).$id[5].$id[4].substr($id, 6);   // swapped digits
            }
            $h = Household::create([
                'id' => 'H-'.(++$n),
                'head_name' => trim($name),
                'national_id' => $variant === 3 ? null : $id,
                'phone' => $variant === 1 ? '05'.$this->pick(['9', '6']).mt_rand(1000000, 9999999) : $src->phone,
                'gender' => $src->gender, 'birth_date' => $src->birth_date, 'region_id' => $src->region_id, 'address' => $src->address,
                'members_count' => $src->members_count + ($variant === 3 ? 1 : 0),
                'children' => $src->children, 'elderly' => $src->elderly, 'disabled' => $src->disabled, 'pregnant' => $src->pregnant,
                'chronic' => $src->chronic, 'housing' => $src->housing, 'income' => $src->income, 'female_head' => $src->female_head,
                'father_orphaned' => $src->father_orphaned, 'needs' => $src->needs, 'severity' => $src->severity,
                'consent_at' => now()->subDays(mt_rand(1, 20)), 'created_by' => 'u6', 'org_id' => 'org-unrwa',
            ]);
            $this->members($h, explode(' ', $src->head_name)[2] ?? '');
        }

        return Household::all()->all();
    }

    private function aid(array $households): void
    {
        $orgs = ['org-prcs', 'org-unrwa', 'org-wfp', 'org-parc'];
        $staff = ['u1', 'u4', 'u6'];
        $units = AidType::pluck('unit', 'id');
        // Regions differ in how recently they were served, so the coverage map shows real gaps.
        $recency = ['gaza' => 60, 'jabalia' => 150, 'khanyounis' => 70, 'rafah' => 45, 'deirbalah' => 110,
            'beitlahia' => 240, 'ramallah' => 50, 'hebron' => 80];
        foreach ($households as $h) {
            if (mt_rand(1, 100) <= 12) {
                continue;   // never received aid
            }
            $last = null;
            for ($i = 0, $k = mt_rand(1, 4); $i < $k; $i++) {
                $type = $this->pick($h->needs ?: ['food']);
                $at = now()->subDays(mt_rand(3, $recency[$h->region_id]))->setTime(mt_rand(8, 15), mt_rand(0, 59));
                $cancelled = mt_rand(1, 100) > 96;
                AidRecord::create([
                    'household_id' => $h->id, 'org_id' => $this->pick($orgs), 'aid_type_id' => $type,
                    'quantity' => $type === 'cash' ? mt_rand(3, 12) * 100 : ($type === 'water' ? mt_rand(2, 8) * 50 : mt_rand(1, 3)),
                    'unit' => $units[$type], 'delivered_at' => $at, 'delivered_by' => $this->pick($staff),
                    'status' => $cancelled ? 'cancelled' : 'delivered',
                    'cancel_reason' => $cancelled ? 'عدم حضور المستفيد وعدم توفر بديل في نفس الفترة.' : null,
                ]);
                if (! $cancelled && (! $last || $at->gt($last))) {
                    $last = $at;
                }
            }
            $h->last_aid_date = $last;
            $h->saveQuietly();
        }
    }

    private function distributions(): void
    {
        $s = app(SchedulingService::class);
        $admin = User::find('u5');
        $staff = User::find('u4');
        // [id, title, aid, org, qty, site, region, day offset, start, end, slot capacity, plan]
        $specs = [
            ['P-201', 'توزيع سلال غذائية — غزة', 'food', 'org-prcs', 1200, 'مدرسة الفاخورة', 'gaza', 0, '08:00', '14:00', 10, 'today'],
            ['P-202', 'طحين — خان يونس', 'flour', 'org-prcs', 800, 'مركز خان يونس', 'khanyounis', 0, '09:00', '15:00', 8, 'today'],
            ['P-203', 'مساعدة نقدية — رفح', 'cash', 'org-prcs', 45000, 'نقطة رفح الشرقية', 'rafah', 2, '10:00', '13:00', 8, 'scheduled'],
            ['P-204', 'حزم نظافة — جباليا', 'hygiene', 'org-wfp', 600, 'مخيم جباليا', 'jabalia', 3, '08:30', '12:30', 10, 'draft'],
            ['P-205', 'مياه شرب — دير البلح', 'water', 'org-parc', 90000, 'دير البلح - الساحة', 'deirbalah', -2, '07:00', '11:00', 12, 'done'],
            ['P-206', 'مواد إيواء — بيت لاهيا', 'shelter', 'org-unrwa', 300, 'بيت لاهيا - مدرسة', 'beitlahia', -5, '09:00', '14:00', 6, 'done'],
        ];
        foreach ($specs as [$id, $title, $type, $org, $qty, $site, $region, $days, $start, $end, $cap, $plan]) {
            $d = Distribution::create([
                'id' => $id, 'title' => $title, 'aid_type_id' => $type, 'quantity' => $qty, 'unit' => AidType::find($type)->unit,
                'location' => $site, 'region_ids' => [$region], 'date' => now()->addDays($days)->toDateString(),
                'start_time' => $start, 'end_time' => $end, 'slot_minutes' => 30, 'slot_capacity' => $cap,
                'per_household' => $type === 'cash' ? 300 : ($type === 'water' ? 200 : 1),
                'org_id' => $org, 'status' => 'draft', 'created_by' => 'u3',
            ]);
            $s->generatePeriods($d);
            if ($plan === 'draft') {
                continue;
            }
            $s->schedule($d);
            $s->approve($d, $admin, notify: $plan !== 'done');
            if ($plan === 'today' || $plan === 'done') {
                $appts = Appointment::with(['distribution', 'period'])->where('distribution_id', $id)->where('status', 'scheduled')->orderBy('period_id')->get();
                $take = $plan === 'done' ? (int) round($appts->count() * 0.9) : (int) ceil($appts->count() / 3);
                foreach ($appts->take($take) as $a) {
                    $s->attend($a, $staff);
                }
                if ($plan === 'done') {
                    $s->close($d->refresh(), $admin);
                }
            }
        }
    }
}
