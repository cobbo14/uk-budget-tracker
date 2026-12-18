// Salary sacrifice optimiser — pure functions behind the Planning panel.
//
// The decision variable is the TOTAL annual pension salary sacrifice on one
// employment ("the target job"). Non-pension sacrifice (EV, cycle, OpRA
// benefits…) and taxable benefits stay fixed: they shape the answer — benefits
// raise adjusted net income without adding cash, so thresholds arrive sooner
// and less pay is available to sacrifice — but are not themselves optimised.
//
// Every outcome is a full calculateTax() run, so all interactions (PA taper,
// HICBC, student loans, NI per job, employer match / NI pass-on, CGT banding,
// Annual Allowance) come from the engine rather than being re-derived here.

import type { IncomeSource, GainSource, AppSettings, TaxSummary } from '@/types'
import type { TaxRules } from '@/taxRules/types'
import { getHigherRateThreshold } from '@/taxRules'
import { calculateTax, resolveSalarySacrificeItem, sacrificeItemTaxableBenefit } from '@/utils/taxCalculations'
import { applyExtraSacrifice } from '@/utils/planningUtils'

/** Full-time hours assumed for the minimum-wage floor unless the user says otherwise */
export const DEFAULT_HOURS_PER_WEEK = 37.5

/** Width (£) of the slice used to measure marginal relief either side of a breakpoint */
const RELIEF_WINDOW = 1000
/** A breakpoint "drops" relief when the rate after it falls this far below the starting rate */
const RELIEF_DROP = 0.05

export interface SacrificeOptions {
  /** Employment to sacrifice from; defaults to the highest-paid job */
  targetSourceId?: string
  /** Contracted hours, for the National Living Wage floor */
  hoursPerWeek?: number
  /** Annual take-home floor for the 'fit-budget' preset */
  minAnnualTakeHome?: number
}

export interface SacrificeBounds {
  sourceId: string
  sourceName: string
  /** Pre-sacrifice pay on the target job (salary + bonus) */
  cashPay: number
  /** Non-pension sacrifice on the target job (fixed) */
  otherSacrifice: number
  /** Current annual pension sacrifice on the target job */
  currentPensionSacrifice: number
  /** Annual pay the minimum wage requires (hours × NLW × 52) */
  minimumWageFloor: number
  /** Largest pension sacrifice that keeps cash pay at or above the floor */
  maxPensionSacrifice: number
}

export type SacrificeWarning =
  | 'annual-allowance-exceeded'
  | 'below-lower-earnings-limit'
  | 'below-take-home-floor'

export interface SacrificeOutcome {
  /** Annual pension sacrifice on the target job */
  totalSacrifice: number
  /** Change vs the current pension sacrifice (negative = sacrifice less) */
  change: number
  /** totalSacrifice / 12 */
  monthly: number
  /** Fall in total tax (IT, NI, student loan, HICBC, CGT…) vs current; positive = saving */
  taxSaved: number
  /** Change in annual take-home vs current (negative = less cash) */
  takeHomeChange: number
  /** Change in total pension funding vs current, incl. employer match and NI pass-on */
  pensionAdded: number
  /** Employer money within pensionAdded (match + NI pass-on) */
  employerAdded: number
  /** Take-home given up per £1 added to the pension (0 when nothing is added) */
  costPerPound: number
  adjustedNetIncome: number
  summary: TaxSummary
  warnings: SacrificeWarning[]
}

export type SacrificeBreakpointId =
  | 'employer-match'
  | 'leave-60-zone'
  | 'keep-childcare'
  | 'keep-child-benefit'
  | 'stay-basic-rate'
  | 'student-loan-threshold'
  | 'postgrad-loan-threshold'
  | 'personal-allowance'
  | 'ni-primary-threshold'
  | 'annual-allowance'
  | 'minimum-wage'

export interface SacrificeBreakpoint {
  id: SacrificeBreakpointId
  label: string
  reason: string
  totalSacrifice: number
  outcome: SacrificeOutcome
  /** Tax relief per £1 on the slice just below / above this point (null at an edge) */
  reliefBefore: number | null
  reliefAfter: number | null
  /** Crossing this point keeps Tax-Free Childcare and 30 free hours (a cliff the
   *  tax figures don't show) */
  keepsChildcareSupport?: boolean
}

export type SacrificePresetId = 'clear-traps' | 'max-relief' | 'fit-budget'

export interface SacrificePreset {
  id: SacrificePresetId
  title: string
  description: string
  outcome: SacrificeOutcome
  /** The current sacrifice already achieves this preset */
  alreadyThere: boolean
}

export interface ReliefCurvePoint {
  /** Total pension sacrifice at the top of the slice */
  totalSacrifice: number
  /** Tax relief per £1 on the slice ending here */
  reliefRate: number
}

export interface SacrificePlan {
  bounds: SacrificeBounds
  current: SacrificeOutcome
  breakpoints: SacrificeBreakpoint[]
  presets: SacrificePreset[]
  curve: ReliefCurvePoint[]
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Round up to whole pounds, after rounding to pennies so floating-point noise
 *  (e.g. 505.35 / 0.09 = 5615.000000001) doesn't add a pound */
const ceilPounds = (x: number) => Math.ceil(Math.round(x * 100) / 100)

const gbp = (n: number) => n.toLocaleString('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 })

function pensionSacrificeOf(source: IncomeSource, rules: TaxRules): number {
  return (source.salarySacrificeItems ?? [])
    .filter(i => i.type === 'pension')
    .reduce((a, i) => a + resolveSalarySacrificeItem(i, source, rules), 0)
}

function otherSacrificeOf(source: IncomeSource, rules: TaxRules): number {
  return (source.salarySacrificeItems ?? [])
    .filter(i => i.type !== 'pension')
    .reduce((a, i) => a + resolveSalarySacrificeItem(i, source, rules), 0)
}

/** Income sources with the target job's pension sacrifice set to `total` */
function withPensionSacrifice(
  incomeSources: IncomeSource[],
  sourceId: string,
  total: number,
  rules: TaxRules,
): IncomeSource[] {
  return incomeSources.map(s => s.id !== sourceId ? s : {
    ...s,
    salarySacrificeItems: applyExtraSacrifice(s, total - pensionSacrificeOf(s, rules), rules),
  })
}

/** Default target: the highest-paid job (salary + bonus) */
function defaultTarget(incomeSources: IncomeSource[]): IncomeSource | undefined {
  return incomeSources
    .filter(s => s.type === 'employment')
    .reduce<IncomeSource | undefined>(
      (best, s) => (!best || s.grossAmount + (s.bonus ?? 0) > best.grossAmount + (best.bonus ?? 0) ? s : best),
      undefined,
    )
}

/** Largest integer x in [lo, hi] with pred(x) true, given pred is true at lo and
 *  monotone (true…true false…false). */
function largestWhere(lo: number, hi: number, pred: (x: number) => boolean): number {
  let a = Math.ceil(lo)
  let b = Math.floor(hi)
  if (pred(b)) return b
  while (b - a > 1) {
    const mid = Math.floor((a + b) / 2)
    if (pred(mid)) a = mid
    else b = mid
  }
  return a
}

// ─── Core ────────────────────────────────────────────────────────────────────

export function getSacrificeBounds(
  incomeSources: IncomeSource[],
  rules: TaxRules,
  options: SacrificeOptions = {},
): SacrificeBounds | null {
  const target = options.targetSourceId
    ? incomeSources.find(s => s.id === options.targetSourceId && s.type === 'employment')
    : defaultTarget(incomeSources)
  if (!target) return null
  const hours = Math.max(0, options.hoursPerWeek ?? DEFAULT_HOURS_PER_WEEK)
  const cashPay = target.grossAmount + (target.bonus ?? 0)
  const otherSacrifice = otherSacrificeOf(target, rules)
  const minimumWageFloor = hours * rules.nationalLivingWageHourly * 52
  // Whole pounds, rounded down so cash pay stays at or above the floor
  const maxPensionSacrifice = Math.max(0, Math.floor(cashPay - otherSacrifice - minimumWageFloor))
  return {
    sourceId: target.id,
    sourceName: target.name,
    cashPay,
    otherSacrifice,
    currentPensionSacrifice: pensionSacrificeOf(target, rules),
    minimumWageFloor,
    maxPensionSacrifice,
  }
}

/** Outcome of setting the target job's pension sacrifice to `totalSacrifice`,
 *  measured against the current position. */
export function evaluateSacrifice(
  totalSacrifice: number,
  bounds: SacrificeBounds,
  incomeSources: IncomeSource[],
  settings: AppSettings,
  rules: TaxRules,
  gainSources: GainSource[] = [],
  options: SacrificeOptions = {},
): SacrificeOutcome {
  const baseline = calculateTax(incomeSources, settings, rules, gainSources)
  const summary = calculateTax(
    withPensionSacrifice(incomeSources, bounds.sourceId, totalSacrifice, rules),
    settings, rules, gainSources,
  )
  const takeHomeChange = summary.netIncome - baseline.netIncome
  const pensionAdded = summary.totalPensionFunding - baseline.totalPensionFunding
  const employerAdded = (summary.employerMatchAmount + summary.employerNiPassOn)
    - (baseline.employerMatchAmount + baseline.employerNiPassOn)

  const warnings: SacrificeWarning[] = []
  if (summary.annualAllowanceExcess > 0) warnings.push('annual-allowance-exceeded')
  const niablePay = bounds.cashPay - bounds.otherSacrifice
    - Math.min(totalSacrifice, rules.pensionSacrificeNicCap)
  const niablePayNow = bounds.cashPay - bounds.otherSacrifice
    - Math.min(bounds.currentPensionSacrifice, rules.pensionSacrificeNicCap)
  if (niablePay < rules.niLowerEarningsLimit && niablePayNow >= rules.niLowerEarningsLimit) {
    warnings.push('below-lower-earnings-limit')
  }
  if (options.minAnnualTakeHome != null && summary.netIncome < options.minAnnualTakeHome) {
    warnings.push('below-take-home-floor')
  }

  return {
    totalSacrifice,
    change: totalSacrifice - bounds.currentPensionSacrifice,
    monthly: totalSacrifice / 12,
    taxSaved: baseline.totalTax - summary.totalTax,
    takeHomeChange,
    pensionAdded,
    employerAdded,
    costPerPound: pensionAdded > 0 ? -takeHomeChange / pensionAdded : 0,
    adjustedNetIncome: summary.adjustedNetIncome,
    summary,
    warnings,
  }
}

/** Tax relief per £1 of extra sacrifice between totals a < b */
function reliefRate(
  a: number,
  b: number,
  bounds: SacrificeBounds,
  incomeSources: IncomeSource[],
  settings: AppSettings,
  rules: TaxRules,
  gainSources: GainSource[],
): number | null {
  if (b - a < 1) return null
  const taxAt = (t: number) => calculateTax(
    withPensionSacrifice(incomeSources, bounds.sourceId, t, rules), settings, rules, gainSources,
  ).totalTax
  return (taxAt(a) - taxAt(b)) / (b - a)
}

/** Marginal relief across the whole feasible range, for charting. Steps are
 *  multiples of £200 so the HICBC's whole-1% steps don't make the line jagged. */
export function getReliefCurve(
  bounds: SacrificeBounds,
  incomeSources: IncomeSource[],
  settings: AppSettings,
  rules: TaxRules,
  gainSources: GainSource[] = [],
  maxPoints = 150,
): ReliefCurvePoint[] {
  const max = bounds.maxPensionSacrifice
  if (max <= 0) return []
  const step = Math.max(200, Math.ceil(max / maxPoints / 200) * 200)
  const points: ReliefCurvePoint[] = []
  for (let t = step; t <= max; t += step) {
    const rate = reliefRate(t - step, t, bounds, incomeSources, settings, rules, gainSources)
    if (rate != null) points.push({ totalSacrifice: t, reliefRate: rate })
  }
  return points
}

/** Named points where the value of sacrificing changes. Each is a total pension
 *  sacrifice on the target job, within [0, max]. */
export function getSacrificeBreakpoints(
  bounds: SacrificeBounds,
  incomeSources: IncomeSource[],
  settings: AppSettings,
  rules: TaxRules,
  gainSources: GainSource[] = [],
  options: SacrificeOptions = {},
): SacrificeBreakpoint[] {
  const baseline = calculateTax(incomeSources, settings, rules, gainSources)
  const t0 = bounds.currentPensionSacrifice
  const max = bounds.maxPensionSacrifice
  const ani = baseline.adjustedNetIncome
  const hasChildren = (settings.numberOfChildren ?? 0) > 0
  const at = (t: number) => calculateTax(
    withPensionSacrifice(incomeSources, bounds.sourceId, t, rules), settings, rules, gainSources,
  )

  type Raw = Omit<SacrificeBreakpoint, 'outcome' | 'reliefBefore' | 'reliefAfter'>
  const raw: Raw[] = []
  // Sacrifice reduces adjusted net income £1 for £1, so ANI targets are exact.
  // Round up to whole pounds so the threshold is actually reached.
  const toAni = (target: number) => ceilPounds(t0 + (ani - target))

  // Employer match: sacrifice up to the match cap
  if ((settings.employerMatchRate ?? 0) > 0 && (settings.employerMatchCapPercent ?? 0) > 0) {
    const capBase = baseline.employmentGross * ((settings.employerMatchCapPercent ?? 0) / 100)
    const workplace = baseline.salarySacrificePension + (baseline.totalDeductions - baseline.sippNetContribution)
    if (capBase > workplace) {
      raw.push({
        id: 'employer-match',
        label: 'Full employer match',
        reason: `Contributing up to your employer's match cap unlocks their full matching contribution.`,
        totalSacrifice: ceilPounds(t0 + capBase - workplace),
      })
    }
  }

  // Child Benefit: ANI → HICBC threshold
  if ((settings.childBenefitClaiming ?? false) && hasChildren && ani > rules.hicbcThreshold) {
    raw.push({
      id: 'keep-child-benefit',
      label: 'Keep all your Child Benefit',
      reason: `Brings adjusted net income to ${gbp(rules.hicbcThreshold)}, removing the High Income Child Benefit Charge.`,
      totalSacrifice: toAni(rules.hicbcThreshold),
    })
  }

  // Personal Allowance taper / childcare cliff: ANI → £100,000
  if (ani > rules.personalAllowanceTaperThreshold) {
    raw.push({
      id: hasChildren ? 'keep-childcare' : 'leave-60-zone',
      label: hasChildren ? 'Keep childcare support' : 'Leave the 60% zone',
      reason: hasChildren
        ? `Brings adjusted net income to ${gbp(rules.personalAllowanceTaperThreshold)}: restores your Personal Allowance and keeps Tax-Free Childcare and 30 free hours.`
        : `Brings adjusted net income to ${gbp(rules.personalAllowanceTaperThreshold)}, restoring your Personal Allowance and ending the 60% marginal rate.`,
      totalSacrifice: toAni(rules.personalAllowanceTaperThreshold),
      keepsChildcareSupport: hasChildren || undefined,
    })
  }

  // Higher rate threshold (Scotland-aware)
  const higherRate = getHigherRateThreshold(rules, settings.scottishTaxpayer)
  if (ani > higherRate) {
    raw.push({
      id: 'stay-basic-rate',
      label: settings.scottishTaxpayer ? 'Stay below the Scottish higher rate' : 'Stay a basic-rate taxpayer',
      reason: `Brings adjusted net income to ${gbp(higherRate)}, so none of your income is taxed at the higher rate.`,
      totalSacrifice: toAni(higherRate),
    })
  }

  // Student loans: repayment income falls £1 for £1, so the distance to the
  // threshold is repayment ÷ rate
  const planRates: Record<string, number> = {
    plan1: rules.studentLoan.plan1Rate, plan2: rules.studentLoan.plan2Rate,
    plan4: rules.studentLoan.plan4Rate, plan5: rules.studentLoan.plan5Rate,
    postgrad: rules.studentLoan.postgradRate,
  }
  const planRate = planRates[settings.studentLoanPlan]
  if (planRate && baseline.studentLoan > 0) {
    raw.push({
      id: 'student-loan-threshold',
      label: 'Below your student loan threshold',
      reason: 'Brings your repayment income to the threshold — no student loan repayments are due below it.',
      totalSacrifice: ceilPounds(t0 + baseline.studentLoan / planRate),
    })
  }
  if (baseline.postgradLoanRepayment > 0) {
    raw.push({
      id: 'postgrad-loan-threshold',
      label: 'Below the Postgraduate Loan threshold',
      reason: 'Brings your repayment income to the Postgraduate Loan threshold.',
      totalSacrifice: ceilPounds(t0 + baseline.postgradLoanRepayment / rules.studentLoan.postgradRate),
    })
  }

  // Personal Allowance: past here sacrifice gets no Income Tax relief. The PA
  // itself grows as ANI falls through the taper, so solve rather than derive.
  if (baseline.taxableNonDividendIncome > 0 && max > t0 && at(max).taxableNonDividendIncome === 0) {
    const t = largestWhere(t0, max, x => at(x).taxableNonDividendIncome > 0) + 1
    raw.push({
      id: 'personal-allowance',
      label: 'All income-tax relief used',
      reason: 'Your taxable pay reaches your Personal Allowance — further sacrifice saves no Income Tax.',
      totalSacrifice: t,
    })
  }

  // Primary Threshold on the target job: past here sacrifice saves no NI
  const niablePay = bounds.cashPay - bounds.otherSacrifice - Math.min(t0, rules.pensionSacrificeNicCap)
  if (niablePay > rules.niPrimaryThreshold) {
    raw.push({
      id: 'ni-primary-threshold',
      label: 'All NI relief used',
      reason: `This job's pay reaches the NI Primary Threshold (${gbp(rules.niPrimaryThreshold)}) — further sacrifice saves no National Insurance.`,
      totalSacrifice: ceilPounds(t0 + niablePay - rules.niPrimaryThreshold),
    })
  }

  // Annual Allowance: the largest sacrifice with no tax charge (may be below
  // the current level when you are already over)
  if (at(max).annualAllowanceExcess > 0) {
    const zeroExcess = (x: number) => at(x).annualAllowanceExcess <= 0
    if (zeroExcess(0)) {
      raw.push({
        id: 'annual-allowance',
        label: 'Annual Allowance limit',
        reason: 'The most you can sacrifice without an Annual Allowance tax charge (including carry-forward).',
        totalSacrifice: largestWhere(0, max, zeroExcess),
      })
    }
  }

  // Minimum wage: the hard ceiling
  if (max > t0) {
    raw.push({
      id: 'minimum-wage',
      label: 'Minimum wage limit',
      reason: `Your cash pay can't go below the National Living Wage (${gbp(bounds.minimumWageFloor)}/yr at your hours).`,
      totalSacrifice: max,
    })
  }

  // Keep reachable, distinct points (not the current level), ascending
  const kept = raw
    .filter(b => b.totalSacrifice >= 0 && b.totalSacrifice <= max && Math.abs(b.totalSacrifice - t0) >= 1)
    .sort((a, b) => a.totalSacrifice - b.totalSacrifice)

  const anchors = [0, ...kept.map(b => b.totalSacrifice), max]
  return kept.map(b => {
    const t = b.totalSacrifice
    // Measure relief either side, without straddling a neighbouring breakpoint
    const prev = Math.max(...anchors.filter(x => x < t), 0)
    const next = Math.min(...anchors.filter(x => x > t), max)
    const before = reliefRate(Math.max(prev, t - RELIEF_WINDOW), t, bounds, incomeSources, settings, rules, gainSources)
    const after = reliefRate(t, Math.min(next, t + RELIEF_WINDOW), bounds, incomeSources, settings, rules, gainSources)
    return {
      ...b,
      outcome: evaluateSacrifice(t, bounds, incomeSources, settings, rules, gainSources, options),
      reliefBefore: before,
      reliefAfter: after,
    }
  })
}

/** The whole plan: bounds, the current position, breakpoints, presets and curve. */
export function planSalarySacrifice(
  incomeSources: IncomeSource[],
  settings: AppSettings,
  rules: TaxRules,
  gainSources: GainSource[] = [],
  options: SacrificeOptions = {},
): SacrificePlan | null {
  const bounds = getSacrificeBounds(incomeSources, rules, options)
  if (!bounds) return null
  const evaluate = (t: number) => evaluateSacrifice(t, bounds, incomeSources, settings, rules, gainSources, options)
  const t0 = bounds.currentPensionSacrifice
  const max = bounds.maxPensionSacrifice
  const current = evaluate(t0)
  const breakpoints = getSacrificeBreakpoints(bounds, incomeSources, settings, rules, gainSources, options)
  const presets: SacrificePreset[] = []
  const above = breakpoints.filter(b => b.totalSacrifice > t0)
  const aaLimit = breakpoints.find(b => b.id === 'annual-allowance')?.totalSacrifice

  // 1. Clear the trap you're in: the 60%/childcare zone first, else the HICBC zone
  const ani = current.summary.adjustedNetIncome
  const trapId = ani > rules.personalAllowanceTaperThreshold
    ? ((settings.numberOfChildren ?? 0) > 0 ? 'keep-childcare' : 'leave-60-zone')
    : ((settings.childBenefitClaiming ?? false) && (settings.numberOfChildren ?? 0) > 0 && ani > rules.hicbcThreshold)
      ? 'keep-child-benefit'
      : null
  const trap = trapId ? above.find(b => b.id === trapId) : undefined
  if (trap) {
    presets.push({
      id: 'clear-traps',
      title: 'Clear the trap',
      description: trap.reason,
      outcome: trap.outcome,
      alreadyThere: false,
    })
  }

  // 2. Max relief: keep sacrificing until the first point where relief per £1
  // drops (e.g. leaving the 60% zone, the HICBC zone or the higher rate);
  // never past the Annual Allowance limit
  if (max > t0) {
    const drop = above.find(b => b.reliefBefore != null && b.reliefAfter != null
      && b.reliefAfter < b.reliefBefore - RELIEF_DROP)
    let stop = drop?.totalSacrifice ?? max
    if (aaLimit != null) stop = Math.min(stop, aaLimit)
    const outcome = evaluate(stop)
    const avg = outcome.change > 0 ? outcome.taxSaved / outcome.change : 0
    presets.push({
      id: 'max-relief',
      title: 'Most relief per £1',
      description: stop < t0
        ? 'You are over your Annual Allowance: cutting your sacrifice to the limit avoids the tax charge.'
        : drop && stop === drop.totalSacrifice && drop.reliefAfter != null
        ? `Each extra £1 sacrificed up to here saves ${Math.round(avg * 100)}p on average; beyond it the saving drops to ${Math.round(drop.reliefAfter * 100)}p.`
        : `Saves ${Math.round(avg * 100)}p per £1 on average — as much as ${stop === aaLimit ? 'your Annual Allowance' : 'your pay'} allows.`,
      outcome,
      alreadyThere: stop === t0,
    })
  }

  // 3. Fit my budget: the most you can sacrifice while keeping take-home ≥ floor
  if (options.minAnnualTakeHome != null) {
    const fit = solveSacrificeForTakeHome(options.minAnnualTakeHome, bounds, incomeSources, settings, rules, gainSources)
    if (fit != null) {
      presets.push({
        id: 'fit-budget',
        title: 'Fit my budget',
        description: `The most you can sacrifice while taking home at least ${gbp(options.minAnnualTakeHome)} a year.`,
        outcome: evaluate(fit),
        alreadyThere: fit === t0,
      })
    }
  }

  return {
    bounds,
    current,
    breakpoints,
    presets,
    curve: getReliefCurve(bounds, incomeSources, settings, rules, gainSources),
  }
}

/** Largest whole-pound pension sacrifice on the target job keeping annual
 *  take-home at or above `minAnnualTakeHome`; null if even no sacrifice misses
 *  it. Take-home falls as sacrifice rises (relief is always below 100%). */
export function solveSacrificeForTakeHome(
  minAnnualTakeHome: number,
  bounds: SacrificeBounds,
  incomeSources: IncomeSource[],
  settings: AppSettings,
  rules: TaxRules,
  gainSources: GainSource[] = [],
): number | null {
  const net = (t: number) => calculateTax(
    withPensionSacrifice(incomeSources, bounds.sourceId, t, rules), settings, rules, gainSources,
  ).netIncome
  if (net(0) < minAnnualTakeHome) return null
  return largestWhere(0, bounds.maxPensionSacrifice, t => net(t) >= minAnnualTakeHome)
}

// ─── Job choice ──────────────────────────────────────────────────────────────

export interface JobComparison {
  sourceId: string
  sourceName: string
  /** Extra sacrifice actually possible on this job (capped by its minimum-wage room) */
  extra: number
  takeHomeChange: number
  taxSaved: number
}

/** Cost of sacrificing an extra £`extra` from each job. NI is per job, so a job
 *  below the Upper Earnings Limit saves 8% NI where one above it saves 2%.
 *  Sorted cheapest first. */
export function compareJobsForSacrifice(
  extra: number,
  incomeSources: IncomeSource[],
  settings: AppSettings,
  rules: TaxRules,
  gainSources: GainSource[] = [],
  options: Omit<SacrificeOptions, 'targetSourceId'> = {},
): JobComparison[] {
  return incomeSources
    .filter(s => s.type === 'employment')
    .map(s => {
      const bounds = getSacrificeBounds(incomeSources, rules, { ...options, targetSourceId: s.id })!
      const room = Math.max(0, bounds.maxPensionSacrifice - bounds.currentPensionSacrifice)
      const amount = Math.min(extra, room)
      const o = evaluateSacrifice(bounds.currentPensionSacrifice + amount, bounds, incomeSources, settings, rules, gainSources)
      return { sourceId: s.id, sourceName: s.name, extra: amount, takeHomeChange: o.takeHomeChange, taxSaved: o.taxSaved }
    })
    .sort((a, b) => (b.takeHomeChange / Math.max(1, b.extra)) - (a.takeHomeChange / Math.max(1, a.extra)))
}

// ─── Taxable benefits ────────────────────────────────────────────────────────

export interface BenefitTaxCost {
  sourceId: string
  itemId: string
  name: string
  /** 'bik' = entered Benefit in Kind; 'sacrifice' = created by a sacrifice
   *  arrangement (EV car benefit, OpRA) */
  origin: 'bik' | 'sacrifice'
  taxableValue: number
  /** Extra total tax (all charges, incl. taper and HICBC effects) this benefit causes */
  taxCost: number
  /** taxCost / taxableValue */
  effectiveRate: number
}

export interface BenefitThresholdCrossing {
  id: 'higher-rate' | 'child-benefit' | 'personal-allowance-taper' | 'additional-rate'
  label: string
  threshold: number
}

export interface BenefitAnalysis {
  totalTaxableBenefits: number
  adjustedNetIncome: number
  adjustedNetIncomeWithoutBenefits: number
  /** Thresholds your benefits alone push you over */
  thresholdsCrossed: BenefitThresholdCrossing[]
  items: BenefitTaxCost[]
}

/** How taxable benefits affect you: the thresholds they push you over, and what
 *  each one really costs in tax at your marginal rates. */
export function analyseBenefits(
  incomeSources: IncomeSource[],
  settings: AppSettings,
  rules: TaxRules,
  gainSources: GainSource[] = [],
): BenefitAnalysis {
  const baseline = calculateTax(incomeSources, settings, rules, gainSources)
  const items: BenefitTaxCost[] = []
  const costOf = (variant: IncomeSource[]) =>
    baseline.totalTax - calculateTax(variant, settings, rules, gainSources).totalTax
  const replace = (id: string, next: IncomeSource) => incomeSources.map(s => s.id === id ? next : s)

  for (const s of incomeSources.filter(x => x.type === 'employment')) {
    for (const b of s.benefitsInKind ?? []) {
      const taxableValue = b.type === 'companyCar' && b.bikRate != null ? b.annualValue * (b.bikRate / 100) : b.annualValue
      if (taxableValue <= 0) continue
      const taxCost = costOf(replace(s.id, { ...s, benefitsInKind: (s.benefitsInKind ?? []).filter(x => x.id !== b.id) }))
      items.push({ sourceId: s.id, itemId: b.id, name: b.name, origin: 'bik', taxableValue, taxCost, effectiveRate: taxCost / taxableValue })
    }
    for (const i of s.salarySacrificeItems ?? []) {
      const taxableValue = sacrificeItemTaxableBenefit(i, s, rules)
      if (taxableValue <= 0) continue
      // Same sacrifice, minus the taxable benefit it creates
      const untaxed = i.type === 'electricVehicle'
        ? { ...i, p11dValue: undefined }
        : { ...i, type: 'holidayPurchase' as const, benefitValue: undefined }
      const taxCost = costOf(replace(s.id, {
        ...s,
        salarySacrificeItems: (s.salarySacrificeItems ?? []).map(x => x.id === i.id ? untaxed : x),
      }))
      items.push({ sourceId: s.id, itemId: i.id, name: i.name, origin: 'sacrifice', taxableValue, taxCost, effectiveRate: taxCost / taxableValue })
    }
  }

  const totalTaxableBenefits = baseline.bikTotal
  const ani = baseline.adjustedNetIncome
  const without = Math.max(0, ani - totalTaxableBenefits)
  const candidates: BenefitThresholdCrossing[] = [
    { id: 'higher-rate', label: 'higher rate of Income Tax', threshold: getHigherRateThreshold(rules, settings.scottishTaxpayer) },
    ...((settings.childBenefitClaiming ?? false) && (settings.numberOfChildren ?? 0) > 0
      ? [{ id: 'child-benefit' as const, label: 'High Income Child Benefit Charge', threshold: rules.hicbcThreshold }]
      : []),
    {
      id: 'personal-allowance-taper',
      label: (settings.numberOfChildren ?? 0) > 0 ? 'Personal Allowance taper and childcare cliff' : 'Personal Allowance taper (60% zone)',
      threshold: rules.personalAllowanceTaperThreshold,
    },
    { id: 'additional-rate', label: 'additional rate of Income Tax', threshold: rules.incomeTaxBands[1].to },
  ]
  return {
    totalTaxableBenefits,
    adjustedNetIncome: ani,
    adjustedNetIncomeWithoutBenefits: without,
    thresholdsCrossed: candidates.filter(c => without <= c.threshold && ani > c.threshold),
    items,
  }
}
