// In-year salary sacrifice schedule: how to reach an annual pension sacrifice
// target from where you are part-way through the tax year.
//
// Income Tax under PAYE is cumulative, so only the annual total matters for it
// (and the main engine handles that). Employee NI and student loan repayments
// are worked out per pay period, non-cumulatively — so WHEN you sacrifice
// matters: £1 sacrificed from a bonus month that's already above the period's
// Upper Earnings Limit saves 2% NI, the same £1 from an ordinary month below it
// saves 8%. The options here are compared on that per-period basis.

import type { TaxRules } from '@/taxRules/types'
import type { StudentLoanPlan, PayFrequency } from '@/types'

export type { PayFrequency }

export const PERIODS_PER_YEAR: Record<PayFrequency, number> = { monthly: 12, fourWeekly: 13, weekly: 52 }

export const PERIOD_NOUN: Record<PayFrequency, string> = { monthly: 'month', fourWeekly: '4 weeks', weekly: 'week' }

/** Pay periods already paid in `taxYear` as of `today` — tax months (6th to
 *  5th) for monthly pay, whole weeks / 4-week blocks from 6 April otherwise.
 *  0 before the year starts, all of them after it ends. */
export function defaultPeriodsElapsed(taxYear: string, frequency: PayFrequency, today: Date = new Date()): number {
  const startYear = parseInt(taxYear.split('-')[0], 10)
  const periods = PERIODS_PER_YEAR[frequency]
  const start = new Date(startYear, 3, 6)
  if (today < start) return 0
  let elapsed: number
  if (frequency === 'monthly') {
    elapsed = (today.getFullYear() - startYear) * 12 + (today.getMonth() - 3) - (today.getDate() < 6 ? 1 : 0)
  } else {
    // Whole days since 6 April (date-only, so DST shifts don't matter)
    const days = Math.round(
      (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(startYear, 3, 6)) / 86400000,
    )
    elapsed = Math.floor(days / (frequency === 'weekly' ? 7 : 28))
  }
  return Math.max(0, Math.min(periods, elapsed))
}

export interface ScheduleInputs {
  /** Annual pension sacrifice to end the year on */
  targetAnnual: number
  /** Annual pension sacrifice currently set up */
  currentAnnual: number
  frequency: PayFrequency
  periodsElapsed: number
  /** Pension sacrifice already made this tax year */
  sacrificedSoFar: number
  /** Regular annual salary on this job, excluding bonus */
  salary: number
  /** This year's bonus on this job */
  bonus: number
  /** The bonus has already been paid (so can't be sacrificed) */
  bonusPaid: boolean
  /** Other (non-pension) sacrifice on this job, £/yr */
  otherSacrificeAnnual: number
  /** Annual pay the minimum wage requires */
  minimumWageFloor: number
  studentLoanPlan: StudentLoanPlan
  hasPostgradLoan: boolean
}

export type ScheduleStatus = 'on-track' | 'increase' | 'decrease' | 'stop' | 'year-ended'

export interface ScheduleOption {
  id: 'spread' | 'bonus'
  /** Pension sacrifice per regular pay period for the rest of the year */
  perPeriod: number
  /** One-off sacrifice from the bonus (bonus option only) */
  bonusSacrifice: number
  /** Total pension sacrifice for the year on this option */
  endOfYearTotal: number
  reachesTarget: boolean
  /** Employee NI saved over the remaining periods vs continuing as now */
  niSaved: number
  /** Student / postgraduate loan repayments saved vs continuing as now */
  loanSaved: number
}

export interface SacrificeSchedule {
  periods: number
  remainingPeriods: number
  currentPerPeriod: number
  /** Year-end total if nothing changes */
  projectedAtCurrent: number
  status: ScheduleStatus
  /** Most you can still reach by year end (regular pay room + unpaid bonus) */
  maxReachable: number
  /** Most you can sacrifice per regular period (minimum-wage room) */
  maxPerPeriod: number
  options: ScheduleOption[]
  /** Period Upper Earnings Limit, for explaining the NI difference */
  periodUpperEarningsLimit: number
}

/** Employee Class 1 NI on one pay period's NI-able pay */
function periodNi(pay: number, periods: number, rules: TaxRules): number {
  const pt = rules.niPrimaryThreshold / periods
  const uel = rules.niUpperEarningsLimit / periods
  return rules.niRateLower * Math.max(0, Math.min(pay, uel) - pt) + rules.niRateUpper * Math.max(0, pay - uel)
}

/** Student + postgraduate loan repayment on one pay period's pay */
function periodLoan(pay: number, periods: number, inputs: ScheduleInputs, rules: TaxRules): number {
  const sl = rules.studentLoan
  const plan: Record<string, [number, number]> = {
    plan1: [sl.plan1Threshold, sl.plan1Rate], plan2: [sl.plan2Threshold, sl.plan2Rate],
    plan4: [sl.plan4Threshold, sl.plan4Rate], plan5: [sl.plan5Threshold, sl.plan5Rate],
    postgrad: [sl.postgradThreshold, sl.postgradRate],
  }
  let total = 0
  const main = plan[inputs.studentLoanPlan]
  if (main && Number.isFinite(main[0])) total += main[1] * Math.max(0, pay - main[0] / periods)
  if (inputs.hasPostgradLoan && inputs.studentLoanPlan !== 'none' && inputs.studentLoanPlan !== 'postgrad') {
    total += sl.postgradRate * Math.max(0, pay - sl.postgradThreshold / periods)
  }
  return total
}

export function buildSacrificeSchedule(inputs: ScheduleInputs, rules: TaxRules): SacrificeSchedule {
  const periods = PERIODS_PER_YEAR[inputs.frequency]
  const elapsed = Math.max(0, Math.min(periods, Math.round(inputs.periodsElapsed)))
  const remaining = periods - elapsed
  const currentPerPeriod = inputs.currentAnnual / periods
  const projectedAtCurrent = inputs.sacrificedSoFar + currentPerPeriod * remaining
  const regularPay = (inputs.salary - inputs.otherSacrificeAnnual) / periods
  const maxPerPeriod = Math.max(0, regularPay - inputs.minimumWageFloor / periods)
  const bonusAvailable = !inputs.bonusPaid && inputs.bonus > 0 && remaining > 0 ? inputs.bonus : 0
  const maxReachable = inputs.sacrificedSoFar + maxPerPeriod * remaining + bonusAvailable
  const target = inputs.targetAnnual

  // NI + loan over the remaining periods for a given schedule. The bonus falls
  // in one of the remaining periods (which one doesn't matter: each period
  // stands alone).
  const remainingCharges = (perPeriod: number, bonusSacrifice: number) => {
    let ni = 0
    let loan = 0
    for (let i = 0; i < remaining; i++) {
      const bonusHere = i === 0 ? bonusAvailable - bonusSacrifice : 0
      const pay = Math.max(0, regularPay + bonusHere - perPeriod)
      ni += periodNi(pay, periods, rules)
      loan += periodLoan(pay, periods, inputs, rules)
    }
    return { ni, loan }
  }
  const asNow = remainingCharges(currentPerPeriod, 0)
  const option = (id: ScheduleOption['id'], perPeriod: number, bonusSacrifice: number): ScheduleOption => {
    const charges = remainingCharges(perPeriod, bonusSacrifice)
    const endOfYearTotal = inputs.sacrificedSoFar + perPeriod * remaining + bonusSacrifice
    return {
      id,
      perPeriod,
      bonusSacrifice,
      endOfYearTotal,
      reachesTarget: Math.abs(endOfYearTotal - target) < 1,
      niSaved: asNow.ni - charges.ni,
      loanSaved: asNow.loan - charges.loan,
    }
  }

  const base = { periods, remainingPeriods: remaining, currentPerPeriod, projectedAtCurrent, maxReachable, maxPerPeriod, periodUpperEarningsLimit: rules.niUpperEarningsLimit / periods }

  if (remaining === 0) return { ...base, status: 'year-ended', options: [] }
  if (Math.abs(projectedAtCurrent - target) < 1) return { ...base, status: 'on-track', options: [] }

  if (target < projectedAtCurrent) {
    // Sacrifice already made can't be undone: stop entirely if the target is
    // below what's been sacrificed so far
    if (target <= inputs.sacrificedSoFar) {
      return { ...base, status: 'stop', options: [option('spread', 0, 0)] }
    }
    return { ...base, status: 'decrease', options: [option('spread', (target - inputs.sacrificedSoFar) / remaining, 0)] }
  }

  // Increase. Spread: raise every remaining payslip evenly (capped by pay room)
  const spreadPer = Math.min(maxPerPeriod, (target - inputs.sacrificedSoFar) / remaining)
  const options = [option('spread', spreadPer, 0)]
  // Bonus: keep the regular amount, top up from the bonus, and spread any
  // shortfall the bonus can't cover
  if (bonusAvailable > 0) {
    const extra = target - projectedAtCurrent
    const fromBonus = Math.min(extra, bonusAvailable)
    const perPeriod = Math.min(maxPerPeriod, currentPerPeriod + (extra - fromBonus) / remaining)
    options.push(option('bonus', perPeriod, fromBonus))
  }
  return { ...base, status: 'increase', options }
}
