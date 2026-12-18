import { describe, it, expect } from 'vitest'
import { buildSacrificeSchedule, defaultPeriodsElapsed, type ScheduleInputs } from './sacrificeSchedule'
import rules from '@/taxRules/2026-27'

// 2026/27 monthly thresholds: NI PT £12,570/12 = £1,047.50, UEL £50,270/12 =
// £4,189.17; Plan 2 £29,385/12 = £2,448.75. Minimum-wage floor at 37.5 hrs:
// £24,784.50/yr = £2,065.375/month.

const inputs = (o: Partial<ScheduleInputs> = {}): ScheduleInputs => ({
  targetAnnual: 10000,
  currentAnnual: 0,
  frequency: 'monthly',
  periodsElapsed: 6,
  sacrificedSoFar: 0,
  salary: 45000,
  bonus: 0,
  bonusPaid: false,
  otherSacrificeAnnual: 0,
  minimumWageFloor: 24784.5,
  studentLoanPlan: 'none',
  hasPostgradLoan: false,
  ...o,
})

describe('defaultPeriodsElapsed', () => {
  it('counts completed tax months (6th to 5th) for monthly pay', () => {
    expect(defaultPeriodsElapsed('2026-27', 'monthly', new Date(2026, 11, 18))).toBe(8) // 6 Apr – 5 Dec
    expect(defaultPeriodsElapsed('2026-27', 'monthly', new Date(2026, 11, 5))).toBe(7)
    expect(defaultPeriodsElapsed('2026-27', 'monthly', new Date(2026, 11, 6))).toBe(8)
  })

  it('counts whole weeks and 4-week blocks from 6 April', () => {
    // 6 Apr → 18 Dec 2026 = 256 days
    expect(defaultPeriodsElapsed('2026-27', 'weekly', new Date(2026, 11, 18))).toBe(36)
    expect(defaultPeriodsElapsed('2026-27', 'fourWeekly', new Date(2026, 11, 18))).toBe(9)
  })

  it('is 0 before the year and every period after it', () => {
    expect(defaultPeriodsElapsed('2026-27', 'monthly', new Date(2026, 3, 1))).toBe(0)
    expect(defaultPeriodsElapsed('2026-27', 'monthly', new Date(2027, 4, 1))).toBe(12)
    expect(defaultPeriodsElapsed('2026-27', 'weekly', new Date(2027, 4, 1))).toBe(52)
  })
})

describe('buildSacrificeSchedule — increasing', () => {
  it('spreads the top-up over the remaining months', () => {
    // £10,000 over 6 months = £1,666.67/month (room £3,750 − £2,065.38 = £1,684.63)
    const s = buildSacrificeSchedule(inputs(), rules)
    expect(s.status).toBe('increase')
    expect(s.remainingPeriods).toBe(6)
    expect(s.maxPerPeriod).toBeCloseTo(1684.625, 3)
    expect(s.options).toHaveLength(1)
    expect(s.options[0].perPeriod).toBeCloseTo(1666.667, 2)
    expect(s.options[0].reachesTarget).toBe(true)
  })

  it('compares spreading with sacrificing an unpaid bonus, NI period by period', () => {
    // £45k salary (£3,750/month, below the monthly UEL) + £20k bonus in one month
    // Spread: 5 ordinary months save 8% × £1,666.67 = £133.33 each (£666.67);
    //   the bonus month is above the UEL either way, so saves 2% = £33.33 → £700
    // Bonus: £10,000 off a £23,750 month that stays above the UEL → 2% = £200
    const s = buildSacrificeSchedule(inputs({ bonus: 20000 }), rules)
    const [spread, bonus] = s.options
    expect(spread.id).toBe('spread')
    expect(spread.niSaved).toBeCloseTo(700, 2)
    expect(bonus.id).toBe('bonus')
    expect(bonus.perPeriod).toBe(0)
    expect(bonus.bonusSacrifice).toBe(10000)
    expect(bonus.reachesTarget).toBe(true)
    expect(bonus.niSaved).toBeCloseTo(200, 2)
    // Max reachable: £1,684.625 × 6 + £20,000 bonus
    expect(s.maxReachable).toBeCloseTo(30107.75, 2)
  })

  it('weighs student loan repayments per period too', () => {
    // Plan 2 at £2,448.75/month. Spread: ordinary months fall from £3,750 to
    // £2,083.33, below the threshold, so save only 9% × £1,301.25 = £117.11
    // each (£585.56); the bonus month saves 9% × £1,666.67 = £150 → £735.56
    // Bonus: 9% × £10,000 = £900
    const s = buildSacrificeSchedule(inputs({ bonus: 20000, studentLoanPlan: 'plan2' }), rules)
    expect(s.options[0].loanSaved).toBeCloseTo(735.5625, 3)
    expect(s.options[1].loanSaved).toBeCloseTo(900, 2)
  })

  it('spreads what the bonus cannot cover', () => {
    // Need £9,000; bonus £3,000 → remaining £6,000 over 6 months = £1,000
    const s = buildSacrificeSchedule(inputs({ targetAnnual: 9000, bonus: 3000 }), rules)
    const bonus = s.options.find(o => o.id === 'bonus')!
    expect(bonus.bonusSacrifice).toBe(3000)
    expect(bonus.perPeriod).toBeCloseTo(1000, 2)
    expect(bonus.endOfYearTotal).toBeCloseTo(9000, 2)
  })

  it('offers no bonus option once the bonus is paid', () => {
    const s = buildSacrificeSchedule(inputs({ bonus: 20000, bonusPaid: true }), rules)
    expect(s.options.map(o => o.id)).toEqual(['spread'])
  })

  it('caps the spread at minimum-wage room and reports the shortfall', () => {
    // £30k: room £2,500 − £2,065.375 = £434.625/month × 3 months = £1,303.875
    const s = buildSacrificeSchedule(inputs({ salary: 30000, periodsElapsed: 9, targetAnnual: 5000 }), rules)
    expect(s.options[0].perPeriod).toBeCloseTo(434.625, 3)
    expect(s.options[0].endOfYearTotal).toBeCloseTo(1303.875, 3)
    expect(s.options[0].reachesTarget).toBe(false)
    expect(s.maxReachable).toBeCloseTo(1303.875, 3)
  })
})

describe('buildSacrificeSchedule — reducing and edges', () => {
  // £12,000/yr set up = £1,000/month
  it('lowers the monthly amount to land on a smaller target', () => {
    // 6 months done (£6,000); £9,000 target → £500/month for 6 months
    const s = buildSacrificeSchedule(
      inputs({ currentAnnual: 12000, sacrificedSoFar: 6000, targetAnnual: 9000, salary: 50000 }), rules)
    expect(s.status).toBe('decrease')
    expect(s.options[0].perPeriod).toBeCloseTo(500, 2)
    expect(s.options[0].reachesTarget).toBe(true)
  })

  it('stops sacrificing when the target is below what is already sacrificed', () => {
    const s = buildSacrificeSchedule(
      inputs({ currentAnnual: 12000, periodsElapsed: 9, sacrificedSoFar: 9000, targetAnnual: 6000 }), rules)
    expect(s.status).toBe('stop')
    expect(s.options[0].perPeriod).toBe(0)
    expect(s.options[0].endOfYearTotal).toBe(9000)
    expect(s.options[0].reachesTarget).toBe(false)
  })

  it('reports on track when the current amount already lands on the target', () => {
    const s = buildSacrificeSchedule(
      inputs({ currentAnnual: 12000, sacrificedSoFar: 6000, targetAnnual: 12000 }), rules)
    expect(s.status).toBe('on-track')
    expect(s.options).toEqual([])
  })

  it('has nothing to change once every pay period is paid', () => {
    expect(buildSacrificeSchedule(inputs({ periodsElapsed: 12 }), rules).status).toBe('year-ended')
  })
})
