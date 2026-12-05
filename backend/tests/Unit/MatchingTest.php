<?php

namespace Tests\Unit;

use App\Models\Household;
use App\Services\PriorityService;
use App\Support\ArabicNormalizer;
use App\Support\Pii;
use App\Support\Similarity;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class MatchingTest extends TestCase
{
    public static function spellings(): array
    {
        return [
            'hamza' => ['أحمد', 'احمد'],
            'hamza below' => ['إبراهيم', 'ابراهيم'],
            'ta marbuta' => ['فاطمة', 'فاطمه'],
            'alef maqsura' => ['مصطفى', 'مصطفي'],
            'tashkeel' => ['مُحَمَّد', 'محمد'],
            'tatweel' => ['محـــمد', 'محمد'],
            'abd allah' => ['عبد الله', 'عبدالله'],
            'spaces' => ['  أحمد   محمد ', 'احمد محمد'],
            'arabic digits' => ['٠٥٩٩', '0599'],
        ];
    }

    #[DataProvider('spellings')]
    public function test_arabic_normalization_unifies_spellings(string $a, string $b): void
    {
        $this->assertSame(ArabicNormalizer::normalize($b), ArabicNormalizer::normalize($a));
    }

    public function test_name_similarity_ranks_variants_above_different_names(): void
    {
        $n = fn ($s) => ArabicNormalizer::normalize($s);
        $this->assertSame(1.0, Similarity::name($n('أحمد محمد النجار'), $n('احمد محمد النجار')));
        $this->assertGreaterThan(0.85, Similarity::name($n('أحمد محمد النجار'), $n('أحمد محمود النجار')));
        $this->assertLessThan(0.70, Similarity::name($n('أحمد محمد النجار'), $n('ليان خليل الشوا')));
    }

    public function test_national_id_similarity(): void
    {
        $this->assertSame(1.0, Similarity::nationalId('412345678', '412345678'));
        $this->assertSame(0.8, Similarity::nationalId('412345678', '412345679'));   // one wrong digit
        $this->assertSame(0.8, Similarity::nationalId('412345678', '412354678'));   // swapped pair
        $this->assertSame(0.0, Similarity::nationalId('412345678', '498765432'));
    }

    public function test_phone_normalization_and_masking(): void
    {
        $this->assertSame('0599112340', Pii::normalizePhone('+970 599 112 340'));
        $this->assertSame('0599112340', Pii::normalizePhone('٠٥٩٩-١١٢-٣٤٠'));
        $this->assertSame('059•••2340', Pii::maskPhone('0599112340'));
    }

    public function test_priority_formula_matches_srs_example_weights(): void
    {
        $h = new Household([
            'members_count' => 10, 'children' => 2, 'elderly' => 1, 'disabled' => 1, 'pregnant' => 0, 'chronic' => 0,
            'housing' => 'tent', 'income' => 0, 'female_head' => true, 'severity' => 5, 'last_aid_date' => null,
        ]);
        $r = (new PriorityService)->compute($h, PriorityService::DEFAULT_WEIGHTS);
        // never aided (25) + 4 vulnerable (20) + size 10 (15) + tent (15) + female head (10) + severity 5 (10) + no income (5)
        $this->assertSame(100, $r['score']);
        $this->assertCount(7, $r['factors']);
        $this->assertEqualsWithDelta(100, array_sum(array_column($r['factors'], 'contribution')), 0.01);

        $h->fill(['housing' => 'owned_safe', 'female_head' => false, 'income' => 2000, 'severity' => 1,
            'members_count' => 1, 'children' => 0, 'elderly' => 0, 'disabled' => 0, 'last_aid_date' => now()]);
        $r = (new PriorityService)->compute($h, PriorityService::DEFAULT_WEIGHTS);
        $this->assertSame(4, $r['score']);   // size 1/10*15=1.5 + severity 1/5*10=2 → 3.5 → 4
        $this->assertSame('low', PriorityService::band($r['score']));
    }

    public function test_priority_bands(): void
    {
        $this->assertSame('critical', PriorityService::band(75));
        $this->assertSame('high', PriorityService::band(74));
        $this->assertSame('medium', PriorityService::band(25));
        $this->assertSame('low', PriorityService::band(24));
    }
}
