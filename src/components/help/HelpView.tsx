import {
  LayoutDashboard,
  Wallet,
  ShoppingCart,
  TrendingUp,
  Lightbulb,
  Settings,
  Download,
  Users,
  BookOpen,
  ToggleRight,
  Keyboard,
  Calculator,
} from 'lucide-react'
import { useEmployeeMode } from '@/hooks/useEmployeeMode'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

function Section({
  icon: Icon,
  title,
  children,
  tabHash,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  children: React.ReactNode
  tabHash?: string
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Icon className="h-5 w-5 text-emerald-600" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        {children}
        {tabHash && (
          <p>
            <a
              href={`#${tabHash}`}
              className="text-emerald-600 font-medium hover:underline"
            >
              Go to {title} &rarr;
            </a>
          </p>
        )}
      </CardContent>
    </Card>
  )
}

export function HelpView() {
  const employeeMode = useEmployeeMode()

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">
          UK Budget Tracker &mdash; Help &amp; Guide
        </h1>
        <p className="text-muted-foreground">
          A free UK tax calculator, pension optimiser, and budget planner covering
          the 2025/26 and 2026/27 tax years. Track your income, expenses,
          and capital gains &mdash; and see your tax position update in real time.
        </p>
      </div>

      <Section icon={Download} title="Getting Started">
        <p>
          UK Budget Tracker works in two ways: directly in your browser, or
          installed as an app on your device. Both offer the full set of
          features &mdash; the difference is in the experience.
        </p>
        <p>
          <strong>In the browser:</strong> Simply visit the site and start
          using it. Your data is saved automatically and will be there when you
          return, as long as you use the same browser and don&rsquo;t clear
          your browsing data. However, the browser toolbar and tabs remain
          visible, and if you close all tabs, you&rsquo;ll need to navigate
          back to the site to use it again.
        </p>
        <p>
          <strong>Installed as an app:</strong> UK Budget Tracker is a
          Progressive Web App (PWA), which means you can install it to your
          device for a native app experience. Once installed it gets its own
          window (no browser toolbar or tabs), its own icon in your dock,
          taskbar, or home screen, and it works fully offline. To install:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>Chrome / Edge (desktop):</strong> Click the install icon in
            the address bar, or open the browser menu and select
            &ldquo;Install UK Budget Tracker&rdquo;.
          </li>
          <li>
            <strong>Chrome (Android):</strong> Tap the browser menu and select
            &ldquo;Add to Home screen&rdquo; or &ldquo;Install app&rdquo;.
          </li>
          <li>
            <strong>Safari (iOS / iPadOS):</strong> Tap the Share button, then
            &ldquo;Add to Home Screen&rdquo;.
          </li>
        </ul>
        <p>
          <strong>Your data:</strong> All data is stored locally on your
          device &mdash; nothing is ever sent to a server. There are no
          cookies, no analytics, and no third-party tracking of any kind.
          Your information stays completely private. Data persists
          automatically between sessions whether you use the browser or the
          installed app. The only ways to lose your data are clearing your
          browser&rsquo;s storage, uninstalling the app, or switching to a
          different browser or device.
        </p>
      </Section>

      <Section icon={ToggleRight} title="Employee &amp; Sole Trader Modes">
        <p>
          Use the <strong>Employee / Sole Trader</strong> switch in the
          navigation bar to tailor the app to your situation.
        </p>
        <p>
          <strong>Employee mode</strong> (default) streamlines the interface
          for salaried workers. It hides self-employment income as an income
          type, the Basis Period Reform setting, and the Self-Employment Tax
          Guide.
        </p>
        <p>
          <strong>Sole Trader mode</strong> shows everything &mdash;
          including self-employment income, Class 4 National Insurance,
          allowable business expenses, and the self-employment guide. Sole
          traders who also have employment income will see both sets of features.
        </p>
        <p>
          Your choice is saved automatically and persists between sessions.
          Switching modes does not delete any data &mdash; it only controls
          which options are visible.
        </p>
      </Section>

      <Section icon={Users} title="Profiles">
        <p>
          Use profiles to maintain separate sets of data. For example, create one
          profile for the current tax year and another to model a different income
          scenario. Each profile has its own income, expenses, and settings.
          Switch profiles using the profile button in the header.
        </p>
      </Section>

      <Section icon={LayoutDashboard} title="Summary Dashboard" tabHash="summary">
        <p>
          The Summary tab is your dashboard. It shows your gross income, total
          tax liability, net income, and leftover budget at a glance. Below the
          headline figures you&rsquo;ll find a detailed breakdown of each tax
          component &mdash; Income Tax, National Insurance, Student Loan
          repayments, and more &mdash; along with interactive charts.
        </p>
        <p>
          Toggle between monthly and annual views to see figures in the format
          that&rsquo;s most useful to you.
        </p>
      </Section>

      <Section icon={Wallet} title="Income Tracking" tabHash="income">
        <p>
          Track all your UK income sources: employment (PAYE), self-employment,
          rental income, dividends, and savings interest. Each income type has
          its own set of allowable deductions and reliefs.
        </p>
        <p>
          <strong>Employment income</strong> supports salary sacrifice (pension,
          cycle-to-work, electric vehicle schemes) and benefits in kind.{' '}
          <strong>Self-employment income</strong> lets you enter allowable
          business expenses. The app automatically calculates Class 4 National
          Insurance (compulsory Class 2 was abolished from April 2024).
        </p>
        <p>
          Click &ldquo;Add Income&rdquo; to record a new source. The form adapts
          based on the income type you select.
        </p>
      </Section>

      <Section icon={ShoppingCart} title="Expenses &amp; Budgeting" tabHash="expenses">
        <p>
          Log your regular outgoings by category &mdash; housing, transport,
          food, utilities, and more. Enter amounts as weekly, monthly, or annual
          figures and the app converts them automatically. You can also create
          custom categories and set contract renewal dates to get reminders
          when bills are coming up for renewal.
        </p>
        <p>
          If you use multiple profiles, expense splitting lets you share costs
          across profiles with customisable percentage splits.
        </p>
        <p>
          The expenses view also includes tools to model energy and broadband
          switching, helping you find potential savings on household bills.
        </p>
      </Section>

      <Section icon={Lightbulb} title="Tax Planning &amp; Pension Optimiser" tabHash="planning">
        <p>
          The Planning tab unlocks powerful UK tax optimisation tools once you
          have added income. Features include:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>Threshold warnings</strong> &mdash; alerts when you&rsquo;re
            approaching the Personal Allowance taper (£100k), Higher Rate band,
            or High Income Child Benefit Charge, with pension contribution
            suggestions to stay below each threshold.
          </li>
          <li>
            <strong>Annual Allowance panel</strong> &mdash; checks your pension
            contributions against the Annual Allowance (including tapered AA
            for high earners) with carry-forward from up to three prior years.
          </li>
          <li>
            <strong>Pension optimiser chart</strong> &mdash; shows how increasing
            pension contributions affects your take-home pay, highlighting where
            contributions unlock extra tax relief.
          </li>
          <li>
            <strong>Salary sacrifice optimiser</strong> &mdash; works out how much
            pay to sacrifice into your pension this tax year, counting taxable
            benefits (company car, private medical) toward your thresholds and
            keeping your cash pay above the minimum wage. It suggests targets
            &mdash; leaving the 60% zone, keeping Child Benefit, getting the most
            relief per £1, or staying within a take-home budget &mdash; and turns
            the yearly figure into an amount per payslip, or a bonus sacrifice,
            for the rest of the year.
          </li>
          <li>
            <strong>Tax year comparison</strong> &mdash; side-by-side comparison
            of your tax position under current and next year&rsquo;s rules.
          </li>
          <li>
            <strong>Payslip reconciliation</strong> &mdash; enter your tax code
            and actual take-home pay to check them against the app&rsquo;s
            calculations.
          </li>
          <li>
            <strong>Partner &amp; household panel</strong> &mdash; add your
            partner&rsquo;s income for a combined household view, Marriage
            Allowance recommendations, and Child Benefit optimal-claimer
            suggestions.
          </li>
          <li>
            <strong>What-If calculator</strong> &mdash; experiment with pay
            rises, bonus scenarios, Scottish taxpayer status, or different
            pension contribution levels and see the real-time impact on your
            tax and net income.
          </li>
          <li>
            <strong>Pension pot projection</strong> &mdash; forecast your
            pension pot to retirement based on current contributions, employer
            match, and expected growth rate.
          </li>
        </ul>
      </Section>

      <Section icon={TrendingUp} title="Capital Gains Tax" tabHash="gains">
        <p>
          Record disposals of shares, property, or business assets. The app
          automatically applies the £3,000 Annual Exempt Amount,
          carry-forward losses, and the correct Capital Gains Tax
          rate based on your total taxable income.
        </p>
        <p>
          Business Asset Disposal Relief (BADR), formerly Entrepreneurs&rsquo;
          Relief, is supported for qualifying disposals at the reduced rate
          (14% in 2025/26, 18% in 2026/27).
        </p>
        <p>
          The Gains tab also includes an <strong>ISA Allowance Tracker</strong>{' '}
          &mdash; record contributions across Cash ISA, Stocks &amp; Shares ISA,
          Lifetime ISA (with the 25% government bonus), and Innovative Finance
          ISA against the £20,000 annual limit.
        </p>
      </Section>

      <Section icon={Settings} title="Settings &amp; Configuration" tabHash="settings">
        <p>
          Configure your personal tax details: tax year, Scottish taxpayer
          status, all pension contributions (salary sacrifice, workplace net pay,
          SIPP, and employer), student
          loan plan, Gift Aid donations, Marriage Allowance, Child Benefit, and
          more. All settings feed directly into the tax calculations across
          every tab.
        </p>
        <p>
          Additional settings include EIS/SEIS/VCT investment tax relief,
          Blind Person&rsquo;s Allowance, PAYE tax code, BADR lifetime
          allowance, Basis Period Reform transitional profit, partner income,
          and Payments on Account.
        </p>
        <p>
          <strong>Data management:</strong> Export your data as JSON (full
          backup) or CSV (spreadsheet-friendly) and import it back at any
          time. Your data never leaves your device.
        </p>
      </Section>

      <Section icon={Keyboard} title="Tips &amp; Shortcuts">
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>Search (⌘K / Ctrl+K)</strong> &mdash; quickly jump to any
            feature, setting, or guide from anywhere in the app.
          </li>
          <li>
            <strong>Undo (⌘Z / Ctrl+Z)</strong> &mdash; undo your last change
            across income, expenses, gains, and settings.
          </li>
          <li>
            <strong>Dark mode</strong> &mdash; toggle between light and dark
            themes using the button in the header.
          </li>
          <li>
            <strong>Budgeting mode</strong> &mdash; simplify the interface by
            hiding the Planning and Gains tabs. Toggle it in the navigation bar.
          </li>
        </ul>
      </Section>

      <Section icon={BookOpen} title="Tax Guides" tabHash="guide">
        <p>
          In-depth guides to help you understand and optimise your UK tax position:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <a href="#guide/uk-income-tax-rates" className="text-emerald-600 font-medium hover:underline">
              UK Income Tax Rates &amp; Bands 2025&ndash;27
            </a>{' '}
            &mdash; full rate tables, personal allowance, Scottish rates, and worked examples.
          </li>
          <li>
            <a href="#guide/salary-sacrifice-guide" className="text-emerald-600 font-medium hover:underline">
              Salary Sacrifice: Is It Worth It?
            </a>{' '}
            &mdash; NI savings, pension vs other schemes, and who benefits most.
          </li>
          <li>
            <a href="#guide/reduce-tax-above-100k" className="text-emerald-600 font-medium hover:underline">
              How to Reduce Tax Above &pound;100k
            </a>{' '}
            &mdash; the 60% tax trap explained and strategies to avoid it.
          </li>
          <li>
            <a href="#guide/capital-gains-tax-guide" className="text-emerald-600 font-medium hover:underline">
              Capital Gains Tax Guide UK
            </a>{' '}
            &mdash; CGT rates, annual exempt amount, loss relief, and examples.
          </li>
          <li>
            <a href="#guide/student-loan-guide" className="text-emerald-600 font-medium hover:underline">
              Student Loan Repayment Guide
            </a>{' '}
            &mdash; thresholds, rates, and write-off rules for all plan types.
          </li>
          <li>
            <a href="#guide/isa-guide" className="text-emerald-600 font-medium hover:underline">
              ISA Guide
            </a>{' '}
            &mdash; types, allowances, LISA rules, and tax benefits.
          </li>
          <li>
            <a href="#guide/dividend-tax-guide" className="text-emerald-600 font-medium hover:underline">
              Dividend Tax Guide
            </a>{' '}
            &mdash; rates, allowances, and strategies for company directors.
          </li>
          <li>
            <a href="#guide/marriage-allowance-guide" className="text-emerald-600 font-medium hover:underline">
              Marriage Allowance
            </a>{' '}
            &mdash; eligibility, how to claim, and when it is not worth it.
          </li>
          <li>
            <a href="#guide/child-benefit-guide" className="text-emerald-600 font-medium hover:underline">
              Child Benefit &amp; HICBC
            </a>{' '}
            &mdash; payment rates, the income taper, and whether to claim or opt out.
          </li>
          {!employeeMode && (
            <li>
              <a href="#guide/self-employment-tax-guide" className="text-emerald-600 font-medium hover:underline">
                Self-Employment Tax Guide
              </a>{' '}
              &mdash; expenses, NI, payments on account, and tips to reduce your bill.
            </li>
          )}
          <li>
            <a href="#guide/eis-seis-vct-guide" className="text-emerald-600 font-medium hover:underline">
              EIS, SEIS &amp; VCT Tax Relief
            </a>{' '}
            &mdash; income tax relief, CGT exemptions, and key risks.
          </li>
          <li>
            <a href="#guide/tax-dates-guide" className="text-emerald-600 font-medium hover:underline">
              UK Tax Year Dates &amp; Deadlines
            </a>{' '}
            &mdash; Self Assessment calendar, penalties, and year-end planning.
          </li>
          <li>
            <a href="#guide/pension-annual-allowance-guide" className="text-emerald-600 font-medium hover:underline">
              Pension Annual Allowance
            </a>{' '}
            &mdash; limits, tapered allowance, MPAA, carry-forward, and the AA tax charge.
          </li>
          <li>
            <a href="#guide/inheritance-tax-guide" className="text-emerald-600 font-medium hover:underline">
              Inheritance Tax
            </a>{' '}
            &mdash; IHT rates, nil-rate band, the 7-year rule, and planning strategies.
          </li>
          <li>
            <a href="#guide/rental-income-tax-guide" className="text-emerald-600 font-medium hover:underline">
              Rental Income Tax
            </a>{' '}
            &mdash; Section 24 mortgage interest restriction, allowable expenses, and Rent-a-Room relief.
          </li>
          <li>
            <a href="#guide/crypto-tax-guide" className="text-emerald-600 font-medium hover:underline">
              Crypto Tax
            </a>{' '}
            &mdash; HMRC rules on disposals, staking, mining, and record-keeping.
          </li>
          <li>
            <a href="#guide/national-insurance-guide" className="text-emerald-600 font-medium hover:underline">
              National Insurance Rates
            </a>{' '}
            &mdash; employee, employer, and self-employed NI rates and State Pension qualification.
          </li>
        </ul>
      </Section>

      <Section icon={Calculator} title="How Calculations Work">
        <p>
          The tax engine follows HMRC&rsquo;s ordering: non-savings income is taxed
          first (on Scottish bands if you are a Scottish taxpayer), then savings
          income &mdash; including onshore bond gains &mdash; and finally dividends, both
          always on UK-wide bands. The personal allowance is allocated to
          non-savings income first, then savings, then dividends. The starting rate
          for savings, Personal Savings Allowance, and dividend allowance are
          applied before band rates. Gift Aid and SIPP contributions (relief at
          source) extend the basic-rate band rather than reducing taxable income,
          and both reduce adjusted net income for the personal allowance taper and
          High Income Child Benefit Charge.
        </p>
        <p>
          The calculator is a planning estimate, not a tax return. Known
          simplifications, which usually differ from HMRC by at most a few pounds
          at band boundaries:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            The Personal Savings Allowance and dividend allowance are treated as
            exemptions rather than 0%-rate bands, so they do not consume band space.
          </li>
          <li>
            The personal allowance is allocated in the standard order rather than
            the rare HMRC-optimal split across income types.
          </li>
          <li>
            National Insurance is calculated annually, not per pay period &mdash;
            irregular pay or one-off bonuses can give slightly different real-world NI.
          </li>
          <li>
            Percentage-based salary sacrifice and employer pension contributions are
            calculated on base salary, excluding one-off bonuses.
          </li>
          <li>
            Top-slicing relief on investment bonds uses a simplified calculation that
            does not recompute allowances within the relief.
          </li>
          <li>
            All pension contributions are entered in Settings → Pension Contributions.
            Contributions taken from gross pay are treated as net pay arrangements
            (deducted before tax, no NI saving); contributions from take-home pay as
            relief at source (this includes NEST, most group personal pensions and all
            SIPPs); salary sacrifice reduces both Income Tax and NI on the selected job.
          </li>
        </ul>
      </Section>

      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground space-y-2">
          <p>
            <strong>Interactive tour:</strong> Click the{' '}
            <span className="inline-flex items-center justify-center rounded-full border w-5 h-5 text-xs align-text-bottom">?</span>{' '}
            button in the header at any time for a guided walkthrough of the app.
          </p>
          <p>
            UK Budget Tracker is free and open source.{' '}
            <a
              href="https://github.com/cobbo14/uk-budget-tracker"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-600 font-medium hover:underline"
            >
              View on GitHub
            </a>
          </p>
          <p>
            If you find this tool useful, consider{' '}
            <a
              href="https://ko-fi.com/cobbo14"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-600 font-medium hover:underline"
            >
              supporting the project on Ko-fi
            </a>
            . It helps keep the app free and maintained.
          </p>
          <p>
            Found a bug or have a suggestion?{' '}
            <a
              href="https://github.com/cobbo14/uk-budget-tracker/issues/new"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-600 font-medium hover:underline"
            >
              Give Feedback
            </a>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
