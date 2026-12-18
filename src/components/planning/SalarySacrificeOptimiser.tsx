import { useMemo, useState } from 'react'
import { useBudget } from '@/hooks/useBudget'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { HelpTooltip } from '@/components/ui/tooltip'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatCurrency, formatPercent } from '@/utils/formatting'
import { applyExtraSacrifice } from '@/utils/planningUtils'
import {
  planSalarySacrifice, analyseBenefits, compareJobsForSacrifice, DEFAULT_HOURS_PER_WEEK,
  type SacrificeOutcome, type SacrificeWarning, type SacrificeBreakpointId,
} from '@/utils/sacrificeOptimiser'
import { UPDATE_INCOME, UPDATE_SETTINGS } from '@/store/actions'
import type { SacrificePlannerSettings } from '@/types'
import { SacrificeSchedule, type ScheduleTarget } from './SacrificeSchedule'
import { cn } from '@/lib/utils'
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, ReferenceLine,
} from 'recharts'

/** Short chart labels for breakpoints */
const SHORT_LABELS: Record<SacrificeBreakpointId, string> = {
  'employer-match': 'match',
  'keep-child-benefit': 'Child Benefit',
  'leave-60-zone': '£100k',
  'keep-childcare': '£100k',
  'stay-basic-rate': 'higher rate',
  'student-loan-threshold': 'loan',
  'postgrad-loan-threshold': 'PG loan',
  'personal-allowance': 'PA',
  'ni-primary-threshold': 'NI',
  'annual-allowance': 'AA',
  'minimum-wage': 'min wage',
}

const pence = (rate: number) => `${Math.round(rate * 100)}p`
const perMonth = (annual: number) => formatCurrency(Math.round(annual / 12))
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${formatCurrency(Math.abs(Math.round(n)))}`

function warningText(w: SacrificeWarning, lel: number): string {
  switch (w) {
    case 'annual-allowance-exceeded':
      return 'Over your Annual Allowance — a tax charge applies to the excess'
    case 'below-lower-earnings-limit':
      return `This job's pay falls below the NI Lower Earnings Limit (${formatCurrency(lel)}) — it may stop counting toward your State Pension`
    case 'below-take-home-floor':
      return 'Takes your take-home below the floor you set'
  }
}

export function SalarySacrificeOptimiser() {
  const { incomeSources, gainSources, settings, rules, dispatch, undo, canUndo } = useBudget()
  const [applied, setApplied] = useState<{ label: string; total: number } | null>(null)

  const planner: SacrificePlannerSettings = settings.sacrificePlanner ?? {}
  const employments = incomeSources.filter(s => s.type === 'employment')
  const targetSourceId = employments.some(s => s.id === planner.targetSourceId) ? planner.targetSourceId : undefined
  const hoursPerWeek = planner.hoursPerWeek ?? DEFAULT_HOURS_PER_WEEK
  const minAnnualTakeHome = planner.minMonthlyTakeHome ? planner.minMonthlyTakeHome * 12 : undefined

  const plan = useMemo(
    () => planSalarySacrifice(incomeSources, settings, rules, gainSources,
      { targetSourceId, hoursPerWeek, minAnnualTakeHome }),
    [incomeSources, settings, rules, gainSources, targetSourceId, hoursPerWeek, minAnnualTakeHome],
  )
  const benefits = useMemo(
    () => analyseBenefits(incomeSources, settings, rules, gainSources),
    [incomeSources, settings, rules, gainSources],
  )
  const jobs = useMemo(
    () => incomeSources.filter(s => s.type === 'employment').length > 1
      ? compareJobsForSacrifice(1000, incomeSources, settings, rules, gainSources, { hoursPerWeek })
      : [],
    [incomeSources, settings, rules, gainSources, hoursPerWeek],
  )

  if (!plan) return null
  const { bounds, current, breakpoints, presets, curve } = plan

  function updatePlanner(patch: Partial<SacrificePlannerSettings>) {
    dispatch({ type: UPDATE_SETTINGS, payload: { sacrificePlanner: { ...planner, ...patch } } })
  }

  function applyTotal(total: number, label: string) {
    const source = incomeSources.find(s => s.id === bounds.sourceId)
    if (!source) return
    dispatch({
      type: UPDATE_INCOME,
      payload: {
        ...source,
        salarySacrificeItems: applyExtraSacrifice(source, total - bounds.currentPensionSacrifice, rules),
      },
    })
    setApplied({ label, total })
  }

  const noRoom = bounds.maxPensionSacrifice <= 0 && bounds.currentPensionSacrifice <= 0
  // When clearing the trap is also the max-relief point, show one card
  const clearTrap = presets.find(p => p.id === 'clear-traps')
  const mergedMaxRelief = clearTrap != null && presets.some(p =>
    p.id === 'max-relief' && p.outcome.totalSacrifice === clearTrap.outcome.totalSacrifice)
  const shownPresets = presets.filter(p => !(mergedMaxRelief && p.id === 'max-relief'))
  // Year-end targets for the schedule: presets first, then milestones, one per amount
  const scheduleTargets: ScheduleTarget[] = []
  for (const t of [
    ...shownPresets.map(p => ({ label: p.title, total: p.outcome.totalSacrifice })),
    ...breakpoints.map(b => ({ label: b.label, total: b.totalSacrifice })),
  ]) {
    if (!scheduleTargets.some(x => x.total === t.total)) scheduleTargets.push(t)
  }
  // Label chart lines only when they're not crowded by the previous label
  const minLabelGap = bounds.maxPensionSacrifice * 0.08
  const labelled = new Set<string>()
  let lastLabelX = -Infinity
  for (const b of breakpoints) {
    if (b.totalSacrifice - lastLabelX >= minLabelGap) {
      labelled.add(b.id)
      lastLabelX = b.totalSacrifice
    }
  }
  const cheapestJob = jobs.find(j => j.extra > 0)

  return (
    <div data-tour="salary-sacrifice-optimiser" className="space-y-3">
      <div>
        <h3 className="text-base font-semibold">Salary Sacrifice Optimiser</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          How much pay to sacrifice into your pension this tax year, with your taxable benefits
          included. Figures are annual; &ldquo;take-home&rdquo; is the change in what you actually receive.
        </p>
      </div>

      {/* Inputs */}
      <Card>
        <CardContent className="pt-4">
          <div className="flex flex-wrap items-end gap-4">
            {employments.length > 1 && (
              <div className="grid gap-1.5 min-w-44">
                <Label className="text-xs">Sacrifice from</Label>
                <Select
                  value={bounds.sourceId}
                  onValueChange={v => updatePlanner({ targetSourceId: v })}
                >
                  <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {employments.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="ss-hours" className="text-xs">
                Contracted hours / week
                <HelpTooltip content={`Salary sacrifice can't take your cash pay below the National Living Wage (£${rules.nationalLivingWageHourly.toFixed(2)}/hr for 21+ in ${rules.label}). Your hours set that floor.`} />
              </Label>
              <Input
                id="ss-hours"
                type="number"
                min="1"
                max="60"
                step="0.5"
                className="h-8 w-24"
                placeholder={String(DEFAULT_HOURS_PER_WEEK)}
                value={planner.hoursPerWeek ?? ''}
                onChange={e => updatePlanner({ hoursPerWeek: parseFloat(e.target.value) > 0 ? parseFloat(e.target.value) : undefined })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ss-floor" className="text-xs">
                Keep take-home of at least (£/month, optional)
              </Label>
              <Input
                id="ss-floor"
                type="number"
                min="0"
                step="50"
                className="h-8 w-36"
                placeholder="e.g. 3500"
                value={planner.minMonthlyTakeHome ?? ''}
                onChange={e => updatePlanner({ minMonthlyTakeHome: parseFloat(e.target.value) > 0 ? parseFloat(e.target.value) : undefined })}
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Sacrificing from <span className="font-medium text-foreground">{bounds.sourceName}</span>:
            currently {formatCurrency(Math.round(bounds.currentPensionSacrifice))}/yr
            ({perMonth(bounds.currentPensionSacrifice)}/mo) into your pension. The most you can sacrifice
            is {formatCurrency(bounds.maxPensionSacrifice)}/yr, keeping cash pay above the minimum wage
            of {formatCurrency(Math.round(bounds.minimumWageFloor))}/yr at {hoursPerWeek} hours.
          </p>
          {cheapestJob && cheapestJob.sourceId !== bounds.sourceId && (
            <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
              Sacrificing from {cheapestJob.sourceName} is cheaper — each extra £1,000 costs
              {' '}{formatCurrency(Math.round(-cheapestJob.takeHomeChange))} of take-home there vs
              {' '}{formatCurrency(Math.round(-(jobs.find(j => j.sourceId === bounds.sourceId)?.takeHomeChange ?? 0)))} here,
              because NI is worked out per job.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Taxable benefits */}
      {benefits.totalTaxableBenefits > 0 && (
        <Card data-testid="ss-benefits">
          <CardContent className="pt-4 space-y-2">
            <p className="text-sm">
              Your taxable benefits add <span className="font-semibold">{formatCurrency(Math.round(benefits.totalTaxableBenefits))}</span> to
              your income: adjusted net income is {formatCurrency(Math.round(benefits.adjustedNetIncome))} rather
              than {formatCurrency(Math.round(benefits.adjustedNetIncomeWithoutBenefits))} — so every threshold
              below arrives sooner, without any extra cash to sacrifice.
            </p>
            {benefits.thresholdsCrossed.map(c => (
              <p key={c.id} className="text-xs text-amber-600 dark:text-amber-400">
                ⚠ Your benefits alone take you over the {c.label} ({formatCurrency(c.threshold)}).
              </p>
            ))}
            {benefits.items.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-muted-foreground text-left">
                      <th className="py-1 pr-3 font-medium">Benefit</th>
                      <th className="py-1 pr-3 font-medium text-right">Taxable value</th>
                      <th className="py-1 pr-3 font-medium text-right">Tax it costs you</th>
                      <th className="py-1 font-medium text-right">Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {benefits.items.map(b => (
                      <tr key={`${b.sourceId}-${b.itemId}`} className="border-t">
                        <td className="py-1 pr-3">
                          {b.name}
                          {b.origin === 'sacrifice' && <span className="text-muted-foreground"> (via sacrifice)</span>}
                        </td>
                        <td className="py-1 pr-3 text-right">{formatCurrency(Math.round(b.taxableValue))}</td>
                        <td className="py-1 pr-3 text-right">{formatCurrency(Math.round(b.taxCost))}</td>
                        <td className="py-1 text-right">{formatPercent(b.effectiveRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Applied confirmation */}
      {applied && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/20 px-3 py-2 text-xs">
          <span className="text-emerald-700 dark:text-emerald-300 font-medium">
            ✓ Set pension sacrifice to {formatCurrency(Math.round(applied.total))}/yr ({applied.label})
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-6 text-xs"
            disabled={!canUndo}
            onClick={() => { undo(); setApplied(null) }}
          >
            Undo
          </Button>
          <a href="#settings" className="underline underline-offset-2 text-muted-foreground hover:text-foreground">
            View in Settings
          </a>
        </div>
      )}

      {noRoom ? (
        <p className="text-sm text-muted-foreground">
          Your pay from {bounds.sourceName} is at or near the minimum wage for {hoursPerWeek} hours a week,
          so there&rsquo;s no room to sacrifice.
        </p>
      ) : (
        <>
          {current.warnings.length > 0 && (
            <div className="rounded-md border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/20 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              Your current sacrifice: {current.warnings.map(w => warningText(w, rules.niLowerEarningsLimit)).join('; ')}.
            </div>
          )}

          {/* Presets */}
          {shownPresets.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-3">
              {shownPresets.map(p => (
                <PresetCard
                  key={p.id}
                  title={p.title}
                  description={p.id === 'clear-traps' && mergedMaxRelief
                    ? `${p.description} This is also where each £1 sacrificed gets the most relief.`
                    : p.description}
                  outcome={p.outcome}
                  alreadyThere={p.alreadyThere}
                  lel={rules.niLowerEarningsLimit}
                  onApply={() => applyTotal(p.outcome.totalSacrifice, p.title.toLowerCase())}
                />
              ))}
            </div>
          )}

          {/* Relief curve */}
          {curve.length > 1 && (
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-muted-foreground mb-3">
                  Tax relief on each extra £1 sacrificed (Income Tax, NI, student loan and Child Benefit charge),
                  by total yearly sacrifice
                </p>
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={curve} margin={{ top: 14, right: 8, bottom: 4, left: 0 }}>
                    <XAxis
                      dataKey="totalSacrifice"
                      type="number"
                      domain={[0, bounds.maxPensionSacrifice]}
                      tickFormatter={(v: number) => `£${(v / 1000).toFixed(0)}k`}
                      tick={{ fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      tickFormatter={(v: number) => `${Math.round(v * 100)}p`}
                      tick={{ fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={40}
                      domain={[0, (dataMax: number) => Math.max(0.7, Math.ceil(dataMax * 10) / 10)]}
                    />
                    <Tooltip
                      formatter={(value: number | undefined) => [pence(value ?? 0), 'Relief per £1']}
                      labelFormatter={(label: unknown) => `Sacrifice: ${formatCurrency(typeof label === 'number' ? label : 0)}/yr`}
                    />
                    {bounds.currentPensionSacrifice > 0 && (
                      <ReferenceLine
                        x={bounds.currentPensionSacrifice}
                        stroke="#64748b"
                        strokeWidth={1.5}
                        label={{ value: 'now', position: 'top', fill: '#64748b', fontSize: 10 }}
                      />
                    )}
                    {breakpoints.map(b => (
                      <ReferenceLine
                        key={b.id}
                        x={b.totalSacrifice}
                        stroke={b.keepsChildcareSupport ? '#f59e0b' : '#10b981'}
                        strokeDasharray="4 2"
                        strokeWidth={1}
                        label={labelled.has(b.id)
                          ? { value: SHORT_LABELS[b.id], position: 'insideTopRight', fill: '#64748b', fontSize: 9 }
                          : undefined}
                      />
                    ))}
                    <Line type="stepAfter" dataKey="reliefRate" stroke="#059669" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Milestones */}
          {breakpoints.length > 0 && (
            <Card>
              <CardContent className="pt-4">
                <p className="text-sm font-medium mb-2">Milestones</p>
                <div className="divide-y">
                  {breakpoints.map(b => (
                    <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div className="min-w-0 flex-1 basis-64">
                        <p className="text-sm font-medium">
                          {b.label}
                          {b.keepsChildcareSupport && (
                            <Badge variant="outline" className="ml-2 text-amber-600 border-amber-300">childcare cliff</Badge>
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground">{b.reason}</p>
                        {b.outcome.warnings.length > 0 && (
                          <p className="text-xs text-amber-600 dark:text-amber-400">
                            ⚠ {b.outcome.warnings.map(w => warningText(w, rules.niLowerEarningsLimit)).join('; ')}
                          </p>
                        )}
                      </div>
                      <div className="text-xs text-right tabular-nums">
                        <p>
                          <span className="font-medium">{formatCurrency(b.totalSacrifice)}/yr</span>
                          <span className="text-muted-foreground"> ({signed(b.outcome.change)})</span>
                        </p>
                        <p className="text-muted-foreground">
                          take-home {signed(b.outcome.takeHomeChange)}
                          {b.reliefBefore != null && b.reliefAfter != null && (
                            <> · relief {pence(b.reliefBefore)} → {pence(b.reliefAfter)}</>
                          )}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => applyTotal(b.totalSacrifice, b.label.toLowerCase())}
                      >
                        Apply
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <SacrificeSchedule bounds={bounds} targets={scheduleTargets} onApply={applyTotal} />

          <p className="text-xs text-muted-foreground">
            Applying changes your pension salary sacrifice in this app only — ask your employer to make the
            change. Most schemes let you change pension sacrifice at any time, but it only affects pay from
            the next payroll.
          </p>
        </>
      )}
    </div>
  )
}

function PresetCard({ title, description, outcome, alreadyThere, lel, onApply }: {
  title: string
  description: string
  outcome: SacrificeOutcome
  alreadyThere: boolean
  lel: number
  onApply: () => void
}) {
  return (
    <div className={cn('rounded-lg border bg-card p-3 flex flex-col', alreadyThere && 'border-emerald-300')}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold">{title}</p>
        {alreadyThere && <Badge variant="outline" className="shrink-0 text-emerald-600 border-emerald-300">You&rsquo;re here</Badge>}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      <p className="mt-2 text-lg font-semibold tabular-nums">
        {formatCurrency(outcome.totalSacrifice)}<span className="text-xs font-normal text-muted-foreground">/yr · {perMonth(outcome.totalSacrifice)}/mo</span>
      </p>
      {!alreadyThere && (
        <ul className="mt-1 space-y-0.5 text-xs tabular-nums">
          <li>Change: <span className="font-medium">{signed(outcome.change)}/yr</span></li>
          <li>Tax &amp; NI saved: <span className="font-medium">{signed(outcome.taxSaved)}</span></li>
          <li>Take-home: <span className="font-medium">{signed(outcome.takeHomeChange)}</span> ({signed(outcome.takeHomeChange / 12)}/mo)</li>
          <li>
            Pension: <span className="font-medium">{signed(outcome.pensionAdded)}</span>
            {outcome.employerAdded > 0 && <span className="text-muted-foreground"> incl. {formatCurrency(Math.round(outcome.employerAdded))} employer</span>}
          </li>
          {outcome.pensionAdded > 0 && (
            <li className="text-emerald-700 dark:text-emerald-400">
              Costs {pence(outcome.costPerPound)} of take-home per £1 in your pension
            </li>
          )}
        </ul>
      )}
      {outcome.warnings.map(w => (
        <p key={w} className="mt-1 text-xs text-amber-600 dark:text-amber-400">⚠ {warningText(w, lel)}</p>
      ))}
      <div className="mt-auto pt-2">
        {!alreadyThere && (
          <Button type="button" size="sm" className="h-7 text-xs" onClick={onApply}>
            Apply {formatCurrency(outcome.totalSacrifice)}/yr
          </Button>
        )}
      </div>
    </div>
  )
}
