import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table } from '@/components/guide/GuideTable'


export function SalarySacrificeGuide() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">
          Salary Sacrifice: Is It Worth It?
        </h1>
        <p className="text-muted-foreground">
          Salary sacrifice is one of the most effective ways to boost your pension and reduce
          your tax bill in the UK. This guide explains how it works, how much you can save,
          and when it makes sense to use it.
        </p>
      </div>

      {/* How it works */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">How Salary Sacrifice Works</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            In a salary sacrifice arrangement, you agree to give up part of your contractual
            salary in exchange for a non-cash benefit &mdash; most commonly an employer
            pension contribution. Because your gross salary is reduced <em>before</em> tax
            and National Insurance are calculated, you pay less of both.
          </p>
          <p>
            Unlike relief-at-source pension contributions (where you contribute from net pay
            and the pension provider reclaims 20% basic rate tax), salary sacrifice also
            saves you <strong>employee National Insurance</strong> (8%, or 2% above £50,270) and
            saves your employer 15% employer NI too &mdash; some employers pass part or all of
            that saving into your pension.
          </p>
          <p>
            Your employer pays the sacrificed amount directly into your pension. The total
            contribution is treated as an employer contribution for tax purposes.
          </p>
        </CardContent>
      </Card>

      {/* Tax & NI savings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Tax &amp; NI Savings Compared</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            The savings depend on your marginal tax rate. Here&rsquo;s what you save for every
            £1,000 sacrificed into a pension:
          </p>
          <Table
            headers={['Tax band', 'Income Tax saved', 'Employee NI saved', 'Total saved', 'Cost to you']}
            rows={[
              ['Basic Rate (20%)', '£200', '£80', '£280', '£720'],
              ['Higher Rate (40%)', '£400', '£20*', '£420', '£580'],
              ['£100,000–£125,140 (60% zone)', '£600', '£20*', '£620', '£380'],
              ['Additional Rate (45%)', '£450', '£20*', '£470', '£530'],
            ]}
          />
          <p className="text-xs">
            * Higher-rate tax starts at £50,270 &mdash; the same point employee NI drops from 8% to
            2% (the Upper Earnings Limit). Scottish taxpayers pay 42% from £43,663, so between there
            and £50,270 they save 42% tax + 8% NI.
          </p>
          <p>
            Compare this with a personal pension contribution (relief at source): you get
            income tax relief but <strong>no NI saving</strong>. Salary sacrifice consistently
            delivers better value, especially for higher-rate taxpayers.
          </p>
        </CardContent>
      </Card>

      {/* Worked example */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Worked Example: £50,000 Salary</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            A basic-rate taxpayer on £50,000 sacrifices £5,000 into their pension:
          </p>
          <Table
            headers={['', 'Without sacrifice', 'With £5k sacrifice']}
            rows={[
              ['Gross salary', '£50,000', '£45,000'],
              ['Income Tax', '£7,486', '£6,486'],
              ['Employee NI', '£2,994', '£2,594'],
              ['Take-home pay', '£39,520', '£35,920'],
              ['Pension contribution', '£0', '£5,000'],
              ['Take-home + pension', '£39,520', '£40,920'],
            ]}
          />
          <p>
            The sacrifice costs £3,600 in reduced take-home pay but adds £5,000 to the
            pension &mdash; an effective gain of <strong>£1,400</strong> (£1,000 income tax
            + £400 NI saved).
          </p>
        </CardContent>
      </Card>

      {/* Types of sacrifice */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Which Schemes Save Tax?</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            Every salary sacrifice saves National Insurance. Whether it also saves Income Tax depends
            on what you get in return:
          </p>
          <Table
            headers={['Scheme', 'Saves Income Tax?', 'Saves NI?', 'Notes']}
            rows={[
              ['Pension', 'Yes', 'Yes', 'Counts toward your Annual Allowance'],
              ['Cycle to work', 'Yes', 'Yes', 'Bike and safety kit, usually over 12 months'],
              ['Electric car (zero emission)', 'Yes, but the car is a taxable benefit', 'Yes', 'Benefit-in-kind of 3% of list price (2025/26), 4% (2026/27), 5% (2027/28)'],
              ['Buying extra holiday', 'Yes', 'Yes', 'A genuine pay cut in exchange for leave'],
              ['Childcare vouchers', 'Yes', 'Yes', 'Only schemes joined before October 2018; tax-free up to £55, £28 or £25 a week by tax band'],
              ['Most other benefits', 'No', 'Yes', 'Gym, tech, health plans, cars over 75g/km — see below'],
            ]}
          />
          <p>
            Since April 2017 the <strong>optional remuneration rules</strong> (OpRA) mean most benefits
            taken in exchange for salary are taxed on whichever is higher: the salary you give up, or
            the benefit&rsquo;s normal taxable value. So sacrificing £1,000 for a gym membership still
            leaves you paying Income Tax on £1,000 &mdash; you only save the NI. Pensions, pension
            advice, cycle to work, workplace childcare and cars emitting 75g/km or less are exempt.
          </p>
          <p>
            An electric car is good value because its benefit-in-kind rate is low: a £40,000 car at
            4% adds £1,600 to your taxable income in 2026/27, while the whole lease is paid from
            pre-tax, pre-NI salary.
          </p>
        </CardContent>
      </Card>

      {/* Who benefits most */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Who Benefits Most?</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong>Higher and additional rate taxpayers</strong> &mdash; the combined
              tax and NI saving is largest. At 40% tax + 2% NI, you save 42p for every £1
              sacrificed (47p at the additional rate).
            </li>
            <li>
              <strong>Earners between £100,000 and £125,140</strong> &mdash; salary sacrifice
              can bring adjusted net income below £100,000, restoring the Personal Allowance
              and avoiding the{' '}
              <a href="#guide/reduce-tax-above-100k" className="text-emerald-600 font-medium hover:underline">
                60% tax trap
              </a>.
            </li>
            <li>
              <strong>Earners near £60,000</strong> &mdash; sacrificing enough to stay below
              £60,000 can avoid the High Income Child Benefit Charge if you or your partner
              claim Child Benefit.
            </li>
            <li>
              <strong>People with taxable benefits</strong> &mdash; a company car or private medical
              insurance counts toward the £60,000 and £100,000 thresholds without adding any cash, so
              you may need to sacrifice more than your salary alone suggests to get below them.
            </li>
          </ul>
        </CardContent>
      </Card>

      {/* Watch outs */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Things to Watch Out For</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong>National Minimum Wage</strong> &mdash; your post-sacrifice cash pay
              must not fall below the minimum wage (£12.71 an hour for those 21 and over in
              2026/27). Your employer should prevent this automatically.
            </li>
            <li>
              <strong>Your State Pension record</strong> &mdash; if sacrifice takes a job&rsquo;s pay
              below the Lower Earnings Limit (£6,708 in 2026/27), that job may stop giving you a
              qualifying year.
            </li>
            <li>
              <strong>When changes take effect</strong> &mdash; a new sacrifice only affects pay you
              haven&rsquo;t received yet, and some schemes only allow changes at set times or after
              a life event. To sacrifice a bonus, agree it before the bonus is paid.
            </li>
            <li>
              <strong>The NI cap from April 2029</strong> &mdash; only the first £2,000 a year of
              pension salary sacrifice will be free of NI. Income Tax relief is unaffected.
            </li>
            <li>
              <strong>Pension Annual Allowance</strong> &mdash; total pension contributions
              (including employer contributions) are limited to £60,000 per year (or 100%
              of earnings, whichever is lower). Unused allowance can be carried forward up
              to 3 years.
            </li>
            <li>
              <strong>Mortgage applications</strong> &mdash; some lenders use contractual
              salary (post-sacrifice) rather than original salary when assessing affordability.
              Check with your lender before making large sacrifices.
            </li>
            <li>
              <strong>Salary-linked benefits</strong> &mdash; life insurance, income
              protection, and redundancy pay may be based on your reduced salary. Check your
              employer&rsquo;s policy.
            </li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground space-y-2">
          <p>
            Work out how much to sacrifice this tax year, with your taxable benefits included.{' '}
            <a href="#planning" className="text-emerald-600 font-medium hover:underline">
              Open the Salary Sacrifice Optimiser &rarr;
            </a>
          </p>
          <p>
            <strong>Related guide:</strong>{' '}
            <a href="#guide/uk-income-tax-rates" className="text-emerald-600 font-medium hover:underline">
              UK Income Tax Rates &amp; Bands 2025&ndash;27 &rarr;
            </a>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
