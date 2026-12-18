import { describe, it, expect } from 'vitest'
import {
  getSacrificeBounds, evaluateSacrifice, planSalarySacrifice, solveSacrificeForTakeHome,
  compareJobsForSacrifice, analyseBenefits,
} from './sacrificeOptimiser'
import rules from '@/taxRules/2026-27'
import type { IncomeSource, AppSettings, BenefitInKindItem, SalarySacrificeItem } from '@/types'

// All expected values are hand-calculated for 2026/27 (England): PA £12,570
// (tapered above £100k), basic band £37,700, NI 8% to £50,270 then 2%.
// Minimum-wage floor at 37.5 hrs: 37.5 × £12.71 × 52 = £24,784.50.

const settings = (overrides: Partial<AppSettings> = {}): AppSettings => ({
  taxYear: '2026-27',
  scottishTaxpayer: false,
  pensionContributionType: 'none',
  pensionContributionValue: 0,
  employerPensionContributionType: 'flat',
  employerPensionContributionValue: 0,
  sippContribution: 0,
  pensionCarryForward: { threeYearsAgo: 0, twoYearsAgo: 0, oneYearAgo: 0 },
  studentLoanPlan: 'none',
  hasPostgradLoan: false,
  giftAidDonations: 0,
  marriageAllowance: 'none',
  childBenefitClaiming: false,
  numberOfChildren: 0,
  isaContributions: { cashISA: 0, stocksAndSharesISA: 0, lisaISA: 0, innovativeFinanceISA: 0 },
  seisInvestment: 0,
  eisInvestment: 0,
  vctInvestment: 0,
  hasBlindPersonsAllowance: false,
  capitalLossCarryForward: 0,
  previousYearSaTaxBill: 0,
  badrLifetimeUsed: 0,
  partnerIncome: 0,
  ...overrides,
})

const job = (
  grossAmount: number,
  extra: { id?: string; bik?: BenefitInKindItem[]; sacrifice?: SalarySacrificeItem[] } = {},
): IncomeSource => ({
  id: extra.id ?? 'job',
  name: `Job ${extra.id ?? ''}`.trim(),
  type: 'employment',
  grossAmount,
  benefitsInKind: extra.bik,
  salarySacrificeItems: extra.sacrifice,
})
const medical = (annualValue: number): BenefitInKindItem =>
  ({ id: 'pmi', type: 'privateHealthcare', name: 'Private medical', annualValue })
const pensionSS = (annualAmount: number): SalarySacrificeItem =>
  ({ id: 'pen', type: 'pension', name: 'Pension', annualAmount, amountType: 'flat' })

describe('getSacrificeBounds — minimum-wage ceiling', () => {
  it('caps sacrifice at pay minus the National Living Wage floor', () => {
    // £30,000 − £24,784.50 = £5,215.50 → £5,215 (rounded down)
    const b = getSacrificeBounds([job(30000)], rules)!
    expect(b.minimumWageFloor).toBeCloseTo(24784.5, 2)
    expect(b.maxPensionSacrifice).toBe(5215)
  })

  it('uses the contracted hours given', () => {
    // 20 hrs: 20 × £12.71 × 52 = £13,218.40 → £16,781
    expect(getSacrificeBounds([job(30000)], rules, { hoursPerWeek: 20 })!.maxPensionSacrifice).toBe(16781)
  })

  it('leaves less room when other sacrifice already reduces pay', () => {
    // £29,000 after £1,000 cycle-to-work → £4,215
    const cycle: SalarySacrificeItem = { id: 'c', type: 'cycleToWork', name: 'Bike', annualAmount: 1000, amountType: 'flat' }
    expect(getSacrificeBounds([job(30000, { sacrifice: [cycle] })], rules)!.maxPensionSacrifice).toBe(4215)
  })

  it('returns null without an employment', () => {
    const se: IncomeSource = { id: 'se', name: 'Trade', type: 'self-employment', grossAmount: 50000 }
    expect(getSacrificeBounds([se], rules)).toBeNull()
    expect(planSalarySacrifice([se], settings(), rules)).toBeNull()
  })
})

describe('taxable benefits move the targets', () => {
  // £105,000 salary + £1,500 private medical → adjusted net income £106,500
  const sources = [job(105000, { bik: [medical(1500)] })]
  const plan = planSalarySacrifice(sources, settings(), rules)!

  it('puts the 60% zone exit at £6,500, not the £5,000 salary alone suggests', () => {
    const bp = plan.breakpoints.find(b => b.id === 'leave-60-zone')!
    expect(bp.totalSacrifice).toBe(6500)
    // IT: £31,332 → £27,432 = £3,900 (40% + PA restored £3,250 × 40%)
    // NI: 2% × £6,500 = £130 → total £4,030; take-home −£2,470
    expect(bp.outcome.taxSaved).toBeCloseTo(4030, 2)
    expect(bp.outcome.takeHomeChange).toBeCloseTo(-2470, 2)
    expect(bp.outcome.pensionAdded).toBeCloseTo(6500, 2)
    expect(bp.outcome.costPerPound).toBeCloseTo(0.38, 4)
    expect(bp.outcome.adjustedNetIncome).toBeCloseTo(100000, 2)
    // 62p relief in the zone (60% IT + 2% NI), 42p after
    expect(bp.reliefBefore).toBeCloseTo(0.62, 4)
    expect(bp.reliefAfter).toBeCloseTo(0.42, 4)
  })

  it('lists the other breakpoints in order', () => {
    // Higher rate: £106,500 − £50,270 = £56,230; AA: £60,000;
    // minimum wage: £105,000 − £24,784.50 → £80,215. NI threshold (£92,430) is unreachable.
    expect(plan.breakpoints.map(b => [b.id, b.totalSacrifice])).toEqual([
      ['leave-60-zone', 6500],
      ['stay-basic-rate', 56230],
      ['annual-allowance', 60000],
      ['minimum-wage', 80215],
    ])
  })

  it('both presets stop at the 60% zone exit', () => {
    const clear = plan.presets.find(p => p.id === 'clear-traps')!
    const max = plan.presets.find(p => p.id === 'max-relief')!
    expect(clear.outcome.totalSacrifice).toBe(6500)
    expect(max.outcome.totalSacrifice).toBe(6500)
    expect(max.description).toContain('62p')
  })

  it('charts 62p relief in the zone and 42p after it', () => {
    // Max £80,215 → step = ceil(80,215 / 150 / 200) × 200 = £600
    expect(plan.curve[0]).toEqual({ totalSacrifice: 600, reliefRate: expect.closeTo(0.62, 4) })
    const after = plan.curve.find(p => p.totalSacrifice === 7200)!
    expect(after.reliefRate).toBeCloseTo(0.42, 4)
  })

  it('prices the benefit at the 60% marginal rate', () => {
    // Without it: ANI £105,000, PA £10,070, IT £30,432 → the benefit costs £900
    const a = analyseBenefits(sources, settings(), rules)
    expect(a.totalTaxableBenefits).toBe(1500)
    expect(a.items).toEqual([expect.objectContaining({
      name: 'Private medical', origin: 'bik', taxableValue: 1500,
      taxCost: expect.closeTo(900, 2), effectiveRate: expect.closeTo(0.6, 4),
    })])
    // Already over £100k on salary alone — the benefit crosses nothing new
    expect(a.thresholdsCrossed).toEqual([])
  })
})

describe('analyseBenefits — thresholds crossed', () => {
  it('flags when benefits alone push you into the 60% zone', () => {
    // £99,000 + £3,000 BIK = £102,000. With: PA £11,570, IT £28,632;
    // without: IT £27,032 → cost £1,600
    const a = analyseBenefits([job(99000, { bik: [medical(3000)] })], settings(), rules)
    expect(a.adjustedNetIncomeWithoutBenefits).toBe(99000)
    expect(a.thresholdsCrossed.map(c => c.id)).toEqual(['personal-allowance-taper'])
    expect(a.items[0].taxCost).toBeCloseTo(1600, 2)
  })

  it('prices a benefit created by EV salary sacrifice', () => {
    // £60,000, £6,000 EV sacrifice, P11D £40,000 × 4% = £1,600 at 40% = £640
    const ev: SalarySacrificeItem = {
      id: 'ev', type: 'electricVehicle', name: 'EV', annualAmount: 6000, amountType: 'flat', p11dValue: 40000,
    }
    const a = analyseBenefits([job(60000, { sacrifice: [ev] })], settings(), rules)
    expect(a.items).toEqual([expect.objectContaining({
      itemId: 'ev', origin: 'sacrifice', taxableValue: 1600, taxCost: expect.closeTo(640, 2),
    })])
  })
})

describe('Child Benefit trap', () => {
  // £70,000, two children: CB £2,337.40/yr; HICBC at £70k = 50% = £1,169
  const s = settings({ childBenefitClaiming: true, numberOfChildren: 2 })
  const plan = planSalarySacrifice([job(70000)], s, rules)!

  it('clears the HICBC at £10,000', () => {
    const clear = plan.presets.find(p => p.id === 'clear-traps')!
    expect(clear.outcome.totalSacrifice).toBe(10000)
    // IT £4,000 + NI £200 (2% band) + HICBC £1,169 = £5,369
    expect(clear.outcome.taxSaved).toBeCloseTo(5369, 2)
    expect(clear.outcome.takeHomeChange).toBeCloseTo(-4631, 2)
  })

  it('measures relief over £1,000 so HICBC 1% steps read smoothly', () => {
    // Last £1,000: IT £400 + NI £20 + HICBC 5% (£117) = 53.7p; after: 42p
    const bp = plan.breakpoints.find(b => b.id === 'keep-child-benefit')!
    expect(bp.reliefBefore).toBeCloseTo(0.537, 4)
    expect(bp.reliefAfter).toBeCloseTo(0.42, 4)
    expect(plan.presets.find(p => p.id === 'max-relief')!.outcome.totalSacrifice).toBe(10000)
  })
})

describe('student loan threshold', () => {
  it('stops max relief where Plan 2 repayments end', () => {
    // £35,000 on Plan 2 (£29,385): repayment £505.35 → breakpoint £5,615
    // Relief 37p before (20% + 8% + 9%), 28p after
    const plan = planSalarySacrifice([job(35000)], settings({ studentLoanPlan: 'plan2' }), rules)!
    const bp = plan.breakpoints.find(b => b.id === 'student-loan-threshold')!
    expect(bp.totalSacrifice).toBe(5615)
    expect(bp.reliefBefore).toBeCloseTo(0.37, 4)
    expect(bp.reliefAfter).toBeCloseTo(0.28, 4)
    const max = plan.presets.find(p => p.id === 'max-relief')!
    expect(max.outcome.totalSacrifice).toBe(5615)
    expect(max.outcome.taxSaved).toBeCloseTo(2077.55, 2)
    // No trap to clear on £35k
    expect(plan.presets.find(p => p.id === 'clear-traps')).toBeUndefined()
  })
})

describe('allowance and threshold edges', () => {
  it('finds where NI relief and Income Tax relief run out separately', () => {
    // £20,000 + £2,000 BIK, 10 hrs (floor £6,609.20 → max £13,390)
    // NI: pay £20,000 → £12,570 at £7,430; IT: ANI £22,000 → £12,570 at £9,430
    const plan = planSalarySacrifice([job(20000, { bik: [medical(2000)] })], settings(), rules, [], { hoursPerWeek: 10 })!
    expect(plan.breakpoints.find(b => b.id === 'ni-primary-threshold')!.totalSacrifice).toBe(7430)
    expect(plan.breakpoints.find(b => b.id === 'personal-allowance')!.totalSacrifice).toBe(9430)
  })

  it('warns when this job falls below the NI Lower Earnings Limit', () => {
    // £10,000, 10 hrs → max £3,390; pay £6,610 < LEL £6,708
    const sources = [job(10000)]
    const b = getSacrificeBounds(sources, rules, { hoursPerWeek: 10 })!
    expect(b.maxPensionSacrifice).toBe(3390)
    const o = evaluateSacrifice(3390, b, sources, settings(), rules)
    expect(o.warnings).toContain('below-lower-earnings-limit')
    expect(evaluateSacrifice(3000, b, sources, settings(), rules).warnings).not.toContain('below-lower-earnings-limit')
  })

  it('recommends cutting sacrifice back to the Annual Allowance when already over', () => {
    // £150,000, £50,000 sacrifice + £15,000 employer = £65,000 funding vs £60,000 AA
    // (threshold income £150,000 < £200,000, so no taper) → limit at £45,000
    const sources = [job(150000, { sacrifice: [pensionSS(50000)] })]
    const s = settings({ employerPensionContributionValue: 15000 })
    const plan = planSalarySacrifice(sources, s, rules)!
    expect(plan.current.warnings).toContain('annual-allowance-exceeded')
    expect(plan.breakpoints.find(b => b.id === 'annual-allowance')!.totalSacrifice).toBe(45000)
    const max = plan.presets.find(p => p.id === 'max-relief')!
    expect(max.outcome.totalSacrifice).toBe(45000)
    expect(max.outcome.change).toBe(-5000)
    expect(max.outcome.warnings).not.toContain('annual-allowance-exceeded')
  })
})

describe('employer money', () => {
  it('counts NI pass-on as pension added', () => {
    // £50,000 (basic rate), £1,000 sacrifice: relief 20% + 8% → take-home −£720
    // Employer passes on 15% → pension +£1,150; cost per £1 = 720 / 1,150
    const sources = [job(50000)]
    const s = settings({ employerNiPassOnPercent: 100 })
    const b = getSacrificeBounds(sources, rules)!
    const o = evaluateSacrifice(1000, b, sources, s, rules)
    expect(o.takeHomeChange).toBeCloseTo(-720, 2)
    expect(o.pensionAdded).toBeCloseTo(1150, 2)
    expect(o.employerAdded).toBeCloseTo(150, 2)
    expect(o.costPerPound).toBeCloseTo(720 / 1150, 6)
  })

  it('adds a breakpoint at the employer match cap', () => {
    // 100% match up to 5% of £60,000 = £3,000
    const plan = planSalarySacrifice(
      [job(60000)], settings({ employerMatchRate: 100, employerMatchCapPercent: 5 }), rules)!
    const bp = plan.breakpoints.find(b => b.id === 'employer-match')!
    expect(bp.totalSacrifice).toBe(3000)
    expect(bp.outcome.employerAdded).toBeCloseTo(3000, 2)
    expect(bp.outcome.pensionAdded).toBeCloseTo(6000, 2)
  })
})

describe('fit my budget', () => {
  // £60,000: net at £5,000 sacrifice = £60,000 − £5,000 − (IT £9,432 + NI £3,110.60) = £42,457.40
  it('finds the largest sacrifice that keeps take-home at the floor', () => {
    const sources = [job(60000)]
    const b = getSacrificeBounds(sources, rules)!
    expect(solveSacrificeForTakeHome(42457.39, b, sources, settings(), rules)).toBe(5000)
    const plan = planSalarySacrifice(sources, settings(), rules, [], { minAnnualTakeHome: 42457.39 })!
    expect(plan.presets.find(p => p.id === 'fit-budget')!.outcome.totalSacrifice).toBe(5000)
  })

  it('returns null when even no sacrifice misses the floor', () => {
    // Net with no sacrifice = £45,357.40
    const sources = [job(60000)]
    const b = getSacrificeBounds(sources, rules)!
    expect(solveSacrificeForTakeHome(50000, b, sources, settings(), rules)).toBeNull()
  })
})

describe('compareJobsForSacrifice', () => {
  it('prefers the job below the Upper Earnings Limit (8% NI vs 2%)', () => {
    // £60k + £20k jobs, higher-rate overall: £1,000 costs £520 from the £20k
    // job (40% + 8%) and £580 from the £60k job (40% + 2%)
    const sources = [job(60000, { id: 'a' }), job(20000, { id: 'b' })]
    const cmp = compareJobsForSacrifice(1000, sources, settings(), rules, [], { hoursPerWeek: 10 })
    expect(cmp.map(c => c.sourceId)).toEqual(['b', 'a'])
    expect(cmp[0].takeHomeChange).toBeCloseTo(-520, 2)
    expect(cmp[1].takeHomeChange).toBeCloseTo(-580, 2)
  })
})
