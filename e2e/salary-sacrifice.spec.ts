import { test, expect } from '@playwright/test'
import { seedApp, baseState, readProfileState } from './helpers'

// All figures hand-calculated for 2026/27 (England). The tax year is seeded
// explicitly and the schedule's "pay periods already paid" is entered, so the
// results don't depend on today's date.

test('optimiser counts taxable benefits, applies a preset and undoes it', async ({ page }) => {
  // £105,000 salary + £1,500 private medical → adjusted net income £106,500.
  // Leaving the 60% zone needs £6,500 (not £5,000): saves IT £3,900 + NI £130
  // = £4,030, take-home −£2,470 → 38p per £1 in the pension.
  await seedApp(page, {
    states: {
      default: baseState({
        incomeSources: [{
          id: 'job', name: 'Acme Ltd', type: 'employment', grossAmount: 105000,
          benefitsInKind: [{ id: 'pmi', type: 'privateHealthcare', name: 'Private medical', annualValue: 1500 }],
        }],
        settings: { taxYear: '2026-27' },
      }),
    },
  })
  await page.goto('/#planning')

  const panel = page.locator('[data-search="salary-sacrifice-optimiser"]')
  await expect(panel.getByRole('heading', { name: 'Salary Sacrifice Optimiser' })).toBeVisible()
  await expect(panel.getByTestId('ss-benefits')).toContainText('adjusted net income is £106,500 rather than £105,000')
  // The benefit costs £900 at the 60% marginal rate
  await expect(panel.getByTestId('ss-benefits')).toContainText('£900')

  await expect(panel).toContainText('Clear the trap')
  await expect(panel).toContainText('Tax & NI saved: +£4,030')
  await expect(panel).toContainText('Costs 38p of take-home per £1 in your pension')

  await panel.getByRole('button', { name: 'Apply £6,500/yr' }).click()
  await expect(panel).toContainText('Set pension sacrifice to £6,500/yr')
  let state = await readProfileState(page, 'default') as { incomeSources: { salarySacrificeItems?: { type: string; annualAmount: number }[] }[] }
  expect(state.incomeSources[0].salarySacrificeItems).toEqual([
    expect.objectContaining({ type: 'pension', annualAmount: 6500 }),
  ])

  await panel.getByRole('button', { name: 'Undo' }).click()
  state = await readProfileState(page, 'default') as typeof state
  expect(state.incomeSources[0].salarySacrificeItems ?? []).toEqual([])
})

test('schedule compares spreading a top-up with sacrificing the bonus', async ({ page }) => {
  // £45,000 salary (£3,750/month, below the £4,189 monthly UEL) + £20,000 unpaid
  // bonus. 8 months paid, £6,000 target: £1,500/month saves £390 NI
  // (3 × £120 + £30 in the bonus month); sacrificing the bonus saves £120 (2%)
  await seedApp(page, {
    states: {
      default: baseState({
        incomeSources: [{ id: 'job', name: 'Acme Ltd', type: 'employment', grossAmount: 45000, bonus: 20000 }],
        settings: { taxYear: '2026-27' },
      }),
    },
  })
  await page.goto('/#planning')

  const schedule = page.getByTestId('ss-schedule')
  await schedule.getByRole('spinbutton', { name: 'Pay periods already paid' }).fill('8')
  await schedule.getByRole('spinbutton', { name: 'Custom yearly target (£)' }).fill('6000')

  await expect(schedule).toContainText('Raise your sacrifice to £1,500.00 per month for the remaining 4 pay periods')
  await expect(schedule).toContainText('Saves £390 NI')
  await expect(schedule).toContainText('sacrifice £6,000 of your £20,000 bonus')
  await expect(schedule).toContainText('Saves £120 NI')
  await expect(schedule).toContainText('Spreading it saves £270 more in NI')

  // Once the bonus is paid, only spreading is left
  await schedule.getByRole('switch').click()
  await expect(schedule).not.toContainText('Or use your bonus')
})

test('a legacy "other" sacrifice migrates and saves NI but not Income Tax', async ({ page }) => {
  // £40,000 with £2,000 sacrificed for a gym: OpRA taxes the £2,000 anyway.
  // Income Tax (£40,000 − £12,570) × 20% = £5,486 — same as without the sacrifice.
  await seedApp(page, {
    states: {
      default: baseState({
        incomeSources: [{
          id: 'job', name: 'Acme Ltd', type: 'employment', grossAmount: 40000,
          salarySacrificeItems: [{ id: 'gym', type: 'other', name: 'Gym membership', annualAmount: 2000, amountType: 'flat' }],
        }],
        settings: { taxYear: '2026-27' },
      }),
    },
    extra: { showMonthly: 'false' },
  })
  await page.goto('/#summary')

  await expect(page.getByText('Benefits in Kind (P11D)')).toBeVisible()
  const incomeTax = await page.evaluate(() =>
    document.querySelector('main')?.innerText.match(/\nIncome Tax\n(£[\d,]+)/)?.[1] ?? null)
  expect(incomeTax).toBe('£5,486')

  const state = await readProfileState(page, 'default') as { incomeSources: { salarySacrificeItems: { type: string }[] }[] }
  expect(state.incomeSources[0].salarySacrificeItems[0].type).toBe('otherBenefit')
})
