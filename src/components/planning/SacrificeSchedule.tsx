import { useMemo, useState, type ReactNode } from 'react'
import { useBudget } from '@/hooks/useBudget'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { HelpTooltip } from '@/components/ui/tooltip'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatCurrency, formatCurrencyDecimal } from '@/utils/formatting'
import {
  buildSacrificeSchedule, defaultPeriodsElapsed, PERIODS_PER_YEAR, PERIOD_NOUN,
  type ScheduleOption, type PayFrequency,
} from '@/utils/sacrificeSchedule'
import type { SacrificeBounds } from '@/utils/sacrificeOptimiser'
import { UPDATE_SETTINGS } from '@/store/actions'
import { formatTaxYearLabel } from '@/taxRules'
import { cn } from '@/lib/utils'

export interface ScheduleTarget {
  label: string
  total: number
}

const FREQUENCY_LABELS: Record<PayFrequency, string> = {
  monthly: 'Monthly',
  fourWeekly: 'Every 4 weeks',
  weekly: 'Weekly',
}

export function SacrificeSchedule({ bounds, targets, onApply }: {
  bounds: SacrificeBounds
  /** Suggested year-end totals (presets and milestones), in display order */
  targets: ScheduleTarget[]
  onApply: (total: number, label: string) => void
}) {
  const { incomeSources, settings, rules, dispatch } = useBudget()
  const planner = settings.sacrificePlanner ?? {}
  const frequency: PayFrequency = planner.payFrequency ?? 'monthly'
  const periods = PERIODS_PER_YEAR[frequency]
  const noun = PERIOD_NOUN[frequency]
  const source = incomeSources.find(s => s.id === bounds.sourceId)
  const bonus = source?.bonus ?? 0

  // Session-only overrides: a saved "periods paid" would go stale as the year moves on
  const [elapsedInput, setElapsedInput] = useState('')
  const [soFarInput, setSoFarInput] = useState('')
  const [customInput, setCustomInput] = useState('')
  const [picked, setPicked] = useState<number | null>(null)

  const autoElapsed = defaultPeriodsElapsed(settings.taxYear, frequency)
  const elapsed = elapsedInput !== '' && !isNaN(parseInt(elapsedInput))
    ? Math.max(0, Math.min(periods, parseInt(elapsedInput)))
    : autoElapsed
  const autoSoFar = bounds.currentPensionSacrifice * (elapsed / periods)
  const soFar = soFarInput !== '' && parseFloat(soFarInput) >= 0 ? parseFloat(soFarInput) : autoSoFar

  const custom = parseFloat(customInput)
  const target = customInput !== '' && custom >= 0
    ? custom
    : (picked ?? targets[0]?.total ?? bounds.currentPensionSacrifice)
  const targetLabel = customInput !== '' && custom >= 0
    ? 'custom target'
    : (targets.find(t => t.total === target)?.label.toLowerCase() ?? 'target')

  const schedule = useMemo(() => buildSacrificeSchedule({
    targetAnnual: target,
    currentAnnual: bounds.currentPensionSacrifice,
    frequency,
    periodsElapsed: elapsed,
    sacrificedSoFar: soFar,
    salary: source?.grossAmount ?? 0,
    bonus,
    bonusPaid: planner.bonusPaid ?? false,
    otherSacrificeAnnual: bounds.otherSacrifice,
    minimumWageFloor: bounds.minimumWageFloor,
    studentLoanPlan: settings.studentLoanPlan,
    hasPostgradLoan: settings.hasPostgradLoan ?? false,
  }, rules), [target, bounds, frequency, elapsed, soFar, source, bonus, planner.bonusPaid,
    settings.studentLoanPlan, settings.hasPostgradLoan, rules])

  function updatePlanner(patch: Partial<typeof planner>) {
    dispatch({ type: UPDATE_SETTINGS, payload: { sacrificePlanner: { ...planner, ...patch } } })
  }

  const yearLabel = formatTaxYearLabel(settings.taxYear)
  const per = (n: number) => `${formatCurrencyDecimal(n)} per ${noun}`
  const [spread, viaBonus] = [
    schedule.options.find(o => o.id === 'spread'),
    schedule.options.find(o => o.id === 'bonus'),
  ]

  return (
    <Card data-testid="ss-schedule">
      <CardContent className="pt-4 space-y-3">
        <div>
          <p className="text-sm font-medium">Your plan for the rest of {yearLabel}</p>
          <p className="text-xs text-muted-foreground">
            Changes only affect pay you haven&rsquo;t received yet, so this turns a yearly target into what to
            ask your employer for from your next payslip.
          </p>
        </div>

        {/* Target */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground mr-1">End the year on:</span>
          {targets.map(t => (
            <button
              key={`${t.label}-${t.total}`}
              type="button"
              onClick={() => { setPicked(t.total); setCustomInput('') }}
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-xs transition-colors hover:border-emerald-300',
                customInput === '' && target === t.total && 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30',
              )}
            >
              {t.label} · {formatCurrency(t.total)}
            </button>
          ))}
          <Input
            aria-label="Custom yearly target (£)"
            type="number"
            min="0"
            step="100"
            className="h-7 w-28 text-xs"
            placeholder="or £ / yr"
            value={customInput}
            onChange={e => setCustomInput(e.target.value)}
          />
        </div>

        {/* Pay details */}
        <div className="flex flex-wrap items-end gap-4">
          <div className="grid gap-1.5">
            <Label className="text-xs">Paid</Label>
            <Select value={frequency} onValueChange={v => updatePlanner({ payFrequency: v as PayFrequency })}>
              <SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(FREQUENCY_LABELS) as PayFrequency[]).map(f => (
                  <SelectItem key={f} value={f}>{FREQUENCY_LABELS[f]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ss-elapsed" className="text-xs">
              Pay periods already paid
              <HelpTooltip content={`Worked out from today's date (${autoElapsed} of ${periods}). Change it if your payroll runs differently.`} />
            </Label>
            <Input
              id="ss-elapsed"
              type="number"
              min="0"
              max={periods}
              className="h-8 w-24"
              placeholder={String(autoElapsed)}
              value={elapsedInput}
              onChange={e => setElapsedInput(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ss-sofar" className="text-xs">
              Pension sacrificed so far (£)
              <HelpTooltip content="From your latest payslip's year-to-date figures. Defaults to your current yearly amount × the share of the year already paid." />
            </Label>
            <Input
              id="ss-sofar"
              type="number"
              min="0"
              step="10"
              className="h-8 w-32"
              placeholder={String(Math.round(autoSoFar))}
              value={soFarInput}
              onChange={e => setSoFarInput(e.target.value)}
            />
          </div>
          {bonus > 0 && (
            <div className="flex items-center gap-2 pb-1.5">
              <Switch
                id="ss-bonus-paid"
                checked={planner.bonusPaid ?? false}
                onCheckedChange={v => updatePlanner({ bonusPaid: v })}
              />
              <Label htmlFor="ss-bonus-paid" className="text-xs">
                {formatCurrency(bonus)} bonus already paid
              </Label>
            </div>
          )}
        </div>

        {/* Result */}
        <div className="rounded-md bg-muted/50 px-3 py-2 text-sm space-y-2">
          {schedule.status === 'year-ended' && (
            <p>Every pay period in {yearLabel} has been paid, so changes now apply from next tax year.</p>
          )}
          {schedule.status === 'on-track' && (
            <p>
              You&rsquo;re on track: your figures already end the year on {formatCurrency(Math.round(target))} of
              pension sacrifice. If your payslips don&rsquo;t match yet, enter your year-to-date sacrifice above.
            </p>
          )}
          {schedule.status === 'stop' && spread && (
            <ScheduleOptionRow
              text={<>You&rsquo;ve already sacrificed {formatCurrency(Math.round(soFar))} this year — more than {formatCurrency(Math.round(target))}. Stop sacrificing for the remaining {schedule.remainingPeriods} pay periods to end on {formatCurrency(Math.round(spread.endOfYearTotal))}.</>}
              option={spread}
              onApply={() => onApply(spread.endOfYearTotal, targetLabel)}
            />
          )}
          {schedule.status === 'decrease' && spread && (
            <ScheduleOptionRow
              text={<>Lower your sacrifice to <strong>{per(spread.perPeriod)}</strong> for the remaining {schedule.remainingPeriods} pay periods (now {per(schedule.currentPerPeriod)}).</>}
              option={spread}
              onApply={() => onApply(spread.endOfYearTotal, targetLabel)}
            />
          )}
          {schedule.status === 'increase' && spread && (
            <ScheduleOptionRow
              text={spread.reachesTarget
                ? <>Raise your sacrifice to <strong>{per(spread.perPeriod)}</strong> for the remaining {schedule.remainingPeriods} pay periods (now {per(schedule.currentPerPeriod)}).</>
                : <>Your pay only has room for <strong>{per(spread.perPeriod)}</strong> above the minimum wage — over the remaining {schedule.remainingPeriods} pay periods that ends the year on {formatCurrency(Math.round(spread.endOfYearTotal))}, short of {formatCurrency(Math.round(target))}.</>}
              option={spread}
              onApply={() => onApply(spread.endOfYearTotal, targetLabel)}
            />
          )}
          {schedule.status === 'increase' && viaBonus && (
            <ScheduleOptionRow
              text={<>
                <span className="font-medium">Or use your bonus:</span> sacrifice <strong>{formatCurrency(Math.round(viaBonus.bonusSacrifice))}</strong> of
                your {formatCurrency(bonus)} bonus
                {viaBonus.perPeriod > schedule.currentPerPeriod + 0.005
                  ? <> and raise your regular sacrifice to {per(viaBonus.perPeriod)}</>
                  : schedule.currentPerPeriod > 0.005
                    ? <> and keep your regular {per(schedule.currentPerPeriod)}</>
                    : <>, with no change to your regular pay</>}.
                {' '}Agree it with your employer before the bonus is paid.
              </>}
              option={viaBonus}
              onApply={() => onApply(viaBonus.endOfYearTotal, targetLabel)}
            />
          )}
          {schedule.status === 'increase' && spread && viaBonus && (() => {
            const spreadSaves = spread.niSaved + spread.loanSaved
            const bonusSaves = viaBonus.niSaved + viaBonus.loanSaved
            const diff = Math.abs(spreadSaves - bonusSaves)
            if (diff < 1 || !spread.reachesTarget || !viaBonus.reachesTarget) return null
            return (
              <p className="text-xs text-muted-foreground">
                {spreadSaves > bonusSaves ? 'Spreading it' : 'Using your bonus'} saves {formatCurrency(Math.round(diff))} more
                in NI{settings.studentLoanPlan !== 'none' ? ' and loan repayments' : ''}. Both are worked out each pay
                period: pay above {formatCurrency(Math.round(schedule.periodUpperEarningsLimit))} a {noun} only
                saves {Math.round(rules.niRateUpper * 100)}% NI, against {Math.round(rules.niRateLower * 100)}% below it.
              </p>
            )
          })()}
        </div>
      </CardContent>
    </Card>
  )
}

function ScheduleOptionRow({ text, option, onApply }: {
  text: ReactNode
  option: ScheduleOption
  onApply: () => void
}) {
  const saves = option.niSaved + option.loanSaved
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0 flex-1 basis-64">
        <p>{text}</p>
        {Math.abs(saves) >= 1 && (
          <p className="text-xs text-muted-foreground">
            {saves > 0 ? 'Saves' : 'Costs'} {formatCurrency(Math.round(Math.abs(option.niSaved)))} NI
            {Math.abs(option.loanSaved) >= 1 && <> and {formatCurrency(Math.round(Math.abs(option.loanSaved)))} student loan</>}
            {' '}on your remaining pay, compared with carrying on as now. Income Tax follows the yearly total.
          </p>
        )}
      </div>
      <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={onApply}>
        Use {formatCurrency(Math.round(option.endOfYearTotal))}/yr in my figures
      </Button>
    </div>
  )
}
