export type IncomeType = 'employment' | 'self-employment' | 'dividend' | 'rental' | 'bond' | 'savings' | 'pension'

/** How each sacrifice type is taxed:
 *  - pension, cycleToWork, electricVehicle (≤75g/km), childcareVouchers (legacy
 *    schemes) are exempt from the optional remuneration (OpRA) rules — the
 *    sacrifice saves Income Tax and NI
 *  - holidayPurchase is a genuine pay reduction (buying extra leave) — saves both
 *  - otherBenefit (gym, tech, health plans, cars >75g/km…) is caught by OpRA:
 *    Income Tax is charged on the higher of the salary given up and the benefit's
 *    taxable value, so only employee NI is saved
 *  - 'other' is the pre-OpRA-modelling legacy type, migrated on load (see
 *    mergeWithDefaults) and treated like otherBenefit if it ever reaches the engine */
export type SalarySacrificeType =
  | 'pension' | 'cycleToWork' | 'electricVehicle' | 'childcareVouchers'
  | 'holidayPurchase' | 'otherBenefit' | 'other'

export interface SalarySacrificeItem {
  id: string
  type: SalarySacrificeType
  name: string
  annualAmount: number
  /** 'flat' (default) = fixed £ amount, 'percentage' = % of gross salary,
   *  'qualifying' = % of the job's auto-enrolment qualifying earnings
   *  (the £6,240–£50,270 band of gross pay incl. bonus, pre-sacrifice) */
  amountType?: 'flat' | 'percentage' | 'qualifying'
  /** electricVehicle: the car's P11D value (list price incl. options). When set,
   *  the engine adds the car benefit (P11D × BIK rate) to taxable income. */
  p11dValue?: number
  /** electricVehicle: BIK appropriate percentage override (%). Defaults to the
   *  tax year's zero-emission rate (rules.evBikRate). */
  bikRate?: number
  /** otherBenefit: the benefit's own annual taxable (cash equivalent) value.
   *  OpRA taxes the higher of this and the salary given up. */
  benefitValue?: number
}

export type BenefitInKindType = 'companyCar' | 'privateHealthcare' | 'accommodation' | 'other'

export interface BenefitInKindItem {
  id: string
  type: BenefitInKindType
  name: string
  annualValue: number
  /** Company car BIK rate (%) based on CO2 emissions. Only used when type is 'companyCar'. */
  bikRate?: number
}

export type ExpenseCategory = string

export interface CustomExpenseCategory {
  id: string
  label: string
}

export type ExpenseFrequency = 'weekly' | 'monthly' | 'annual'

export type StudentLoanPlan = 'none' | 'plan1' | 'plan2' | 'plan4' | 'plan5' | 'postgrad'

export interface ISAContributions {
  cashISA: number
  stocksAndSharesISA: number
  lisaISA: number           // counts towards £20k but max £4k
  innovativeFinanceISA: number
}

export interface IncomeSource {
  id: string
  name: string
  type: IncomeType
  grossAmount: number // Annual gross
  // Self-employment
  allowableExpenses?: number
  usesTradingAllowance?: boolean
  // Self-employment: YTD income projection
  isProjection?: boolean   // true = grossAmount was projected from partial-year data
  ytdAmount?: number       // income earned so far this tax year
  ytdMonths?: number       // number of complete months of data (1–12)
  // Rental
  mortgageInterestAnnual?: number
  rentalExpenses?: number
  // Rental: Rent-a-Room relief (lodger in your own home) — replaces expenses
  // and the mortgage-interest credit for this source
  usesRentARoom?: boolean
  // Dividend / savings: income held inside an ISA (excluded from all tax)
  fromISA?: boolean
  // Bond gains: complete years held (for top-slicing relief)
  yearsHeld?: number
  // Bond gains: onshore UK bonds carry a non-refundable 20% basic-rate credit
  // (tax paid within the fund); offshore bonds do not. Defaults to onshore.
  bondType?: 'onshore' | 'offshore'
  // Employment: one-off bonus (annual, on top of base salary)
  bonus?: number
  // Employment: salary sacrifice
  salarySacrificeItems?: SalarySacrificeItem[]
  // Employment: benefits in kind (P11D)
  benefitsInKind?: BenefitInKindItem[]
  // Employment: employer pension contribution (per-source)
  // DEPRECATED — folded into the global employer setting by mergeWithDefaults;
  // kept so old exports still calculate correctly before migration runs
  employerPensionAmount?: number
  employerPensionAmountType?: 'flat' | 'percentage'
}

export interface GainSource {
  id: string
  name: string
  gainAmount: number       // gross proceeds minus original cost
  allowableCosts: number   // buying/selling costs, improvement costs
  isResidentialProperty: boolean
  isBADR?: boolean         // qualifies for Business Asset Disposal Relief
}

export type UtilityType = 'electricity' | 'gas' | 'water' | 'broadband' | 'mobile' | 'landline' | 'other'

export interface UtilityRate {
  label: string
  value: number
  unit: string
}

export interface UtilityDetails {
  type?: UtilityType
  provider: string
  rates: UtilityRate[]
}

export interface SplitParticipant {
  profileId: string
  percentage: number  // 0-100
}

export interface Expense {
  id: string
  name: string
  category: ExpenseCategory
  amount: number
  frequency: ExpenseFrequency
  utilityDetails?: UtilityDetails
  contractStartDate?: string        // ISO date (YYYY-MM-DD)
  renewalDate?: string              // ISO date (YYYY-MM-DD)
  splitGroupId?: string             // links copies across profiles
  splitPercentage?: number          // this profile's share (absent = 100%)
  splitOriginProfileId?: string     // which profile owns the split config
  splitConfig?: SplitParticipant[]  // full breakdown (only on origin copy)
}

export interface PensionCarryForward {
  threeYearsAgo: number
  twoYearsAgo: number
  oneYearAgo: number
}

export interface PensionPot {
  id: string
  name: string
  value: number
  growthRateOverride?: number  // if undefined, uses the global assumedGrowthRate
}

export type ISAPotType = 'cash' | 'stocksAndShares' | 'lifetime'

export interface ISAPot {
  id: string
  name: string
  type: ISAPotType
  currentValue: number
  annualContribution: number
  growthRateOverride?: number  // if undefined, uses global rate (or type default for cash)
}

export type ISADrawdownStrategy = 'pension-first' | 'isa-first' | 'tax-optimised'

export interface PensionProjectionSettings {
  currentAge: number
  currentPotValue: number              // kept for backward compat (single-pot mode)
  pensionPots?: PensionPot[]           // multiple pots (if present, overrides currentPotValue)
  pensionAccessAge: number             // default 57
  assumedGrowthRate: number            // annual growth rate, e.g. 4 for 4%
  annualIncomeNeeded: number           // pre-tax annual income needed in retirement (today's £)
  inflationRate: number                // e.g. 3 for 3%
  annualFeeRate?: number               // platform/fund fee %, e.g. 0.5 for 0.5%
  salaryGrowthRate?: number            // real salary growth above inflation %, e.g. 1 for 1%
  // State Pension
  qualifyingNIYears?: number           // 0-35
  statePensionAge?: number             // override for State Pension age (default from rules)
  // DB Pension
  dbPensionAnnualIncome?: number       // guaranteed DB income in retirement (today's £)
  dbPensionStartAge?: number           // age DB pension starts paying (default = access age)
  dbInflationRate?: number             // annual inflation rate for DB pension (default = global inflation)
  // Lump Sum Allowance
  lumpSumAllowanceOverride?: number    // for people with protections giving higher LSA
  // Drawdown strategy
  drawdownTaxFreeFirst?: boolean       // use tax-free allowance gradually instead of upfront lump sum
  // ISA savings
  isaPots?: ISAPot[]
  isaDrawdownStrategy?: ISADrawdownStrategy  // default: 'tax-optimised'
}

export interface AppSettings {
  taxYear: string
  scottishTaxpayer: boolean
  // 'qualifying' = percentage of auto-enrolment qualifying earnings
  pensionContributionType: 'none' | 'percentage' | 'flat' | 'qualifying'
  pensionContributionValue: number
  // Employer pension contributions (not salary sacrifice — recorded separately)
  // 'qualifying' = percentage of auto-enrolment qualifying earnings
  // (the £6,240–£50,270 band of each job's pay)
  employerPensionContributionType: 'flat' | 'percentage' | 'qualifying'
  employerPensionContributionValue: number
  // Employer matching: employer adds matchRate% of the employee's
  // workplace-route contributions (salary sacrifice + net pay), capped at
  // matchCapPercent% of pre-sacrifice employment pay. SIPPs are not matched.
  employerMatchRate?: number        // 100 = £1 for £1
  employerMatchCapPercent?: number  // e.g. 5 = matches up to 5% of pay
  // Share (0–100%) of the employer's NI saving on pension salary sacrifice
  // that the employer adds to your pension
  employerNiPassOnPercent?: number
  // SIPP (Self-Invested Personal Pension) — the amount you actually pay (net).
  // With 'percentage'/'qualifying' the value is a % that resolves to the net
  // amount paid; 'flat' (default) is a £ figure
  sippContribution: number
  sippContributionType?: 'flat' | 'percentage' | 'qualifying'
  // Unused pension Annual Allowance carried forward from prior 3 years
  pensionCarryForward: PensionCarryForward
  studentLoanPlan: StudentLoanPlan
  hasPostgradLoan: boolean
  giftAidDonations: number
  marriageAllowance: 'none' | 'transferring' | 'receiving'
  // Child Benefit / HICBC
  childBenefitClaiming: boolean
  numberOfChildren: number
  // ISA Allowance Tracker
  isaContributions: ISAContributions
  // EIS / SEIS / VCT investment relief
  seisInvestment: number
  eisInvestment: number
  vctInvestment: number
  // Blind Person's Allowance
  hasBlindPersonsAllowance: boolean
  // Capital Gains: prior-year capital losses carried forward
  capitalLossCarryForward: number
  // Payments on Account: last year's self-assessment tax bill (for current PoA amounts)
  previousYearSaTaxBill: number
  // Business Asset Disposal Relief
  badrLifetimeUsed: number           // prior BADR claimed (default 0)
  // Tax code (e.g. "1257L") — used for payslip reconciliation display
  taxCode?: string
  // Basis period reform: extra transitional profit spread over tax years
  transitionalProfitSpread?: number
  // Include pension Annual Allowance charge in tax total (default true)
  includeAnnualAllowanceCharge?: boolean
  // Money Purchase Annual Allowance — if true, DC annual allowance drops to £10,000
  hasMPAA?: boolean
  // Household / partner income (for household panel)
  partnerIncome: number
  // Pension pot projection settings
  pensionProjection?: PensionProjectionSettings
  // Salary Sacrifice Optimiser inputs (planning only — never affect the tax result)
  sacrificePlanner?: SacrificePlannerSettings
}

export interface UIState {
  incomeDialogMode: 'none' | 'add' | 'edit'
  editingIncomeId: string | null
  expenseDialogMode: 'none' | 'add' | 'edit'
  editingExpenseId: string | null
  gainDialogMode: 'none' | 'add' | 'edit'
  editingGainId: string | null
}

export interface AppState {
  version: number
  incomeSources: IncomeSource[]
  gainSources: GainSource[]
  expenses: Expense[]
  customExpenseCategories: CustomExpenseCategory[]
  settings: AppSettings
  ui: UIState
}

export interface Profile {
  id: string
  name: string
}

export type PayFrequency = 'monthly' | 'fourWeekly' | 'weekly'

export interface SacrificePlannerSettings {
  /** Employment to sacrifice from (defaults to the highest-paid job) */
  targetSourceId?: string
  /** Contracted hours, for the National Living Wage floor */
  hoursPerWeek?: number
  /** Optional take-home floor, £/month */
  minMonthlyTakeHome?: number
  /** How often the target job pays (for the in-year schedule) */
  payFrequency?: PayFrequency
  /** This year's bonus has already been paid (so can't be sacrificed) */
  bonusPaid?: boolean
}

export interface TaxSummary {
  grossIncome: number
  totalDeductions: number // pension
  adjustedNetIncome: number
  taxableNonDividendIncome: number
  dividendIncome: number
  effectivePersonalAllowance: number
  incomeTax: number
  nationalInsurance: number
  dividendTax: number
  mortgageTaxCredit: number
  studentLoan: number
  postgradLoanRepayment: number
  giftAidRelief: number
  marriageAllowanceCredit: number
  marriageAllowanceTransferApplied: boolean // false when the transferor is above basic rate (transfer skipped)
  capitalGainsTax: number
  taxableGain: number
  totalGains: number
  totalTax: number
  netIncome: number
  effectiveTaxRate: number
  // Breakdown by income type
  employmentGross: number
  bonusTotal: number
  selfEmploymentGross: number
  selfEmploymentAllowableExpenses: number
  rentalGross: number
  rentalAllowableExpenses: number
  rentalNetBeforeMortgage: number
  rentalMortgageInterest: number // annual mortgage interest cash cost (subtracted from netIncome)
  dividendGross: number
  dividendsCoveredByPA: number // dividends absorbed by leftover personal allowance
  taxableDividends: number // dividends actually taxed (after PA remainder and dividend allowance)
  class2NI: number
  class4NI: number
  class1NI: number
  class1NILowerBandTax: number // Class 1 NI charged at the main rate, summed across employments
  class1NIUpperBandTax: number // Class 1 NI charged at the upper rate, summed across employments
  salarySacrificeTotal: number
  salarySacrificePension: number
  bikTotal: number
  // Child Benefit / HICBC
  childBenefitAnnual: number
  hicbc: number
  hicbcMarginalRate: number  // additional marginal rate from HICBC taper (e.g. 0.12 for 12%)
  // EIS / SEIS / VCT investment relief
  seisRelief: number
  eisRelief: number
  vctRelief: number
  // Blind Person's Allowance applied
  blindPersonsAllowanceApplied: number
  // Pension Annual Allowance
  employerPensionFunding: number
  employerNiPassOn: number           // employer NI saving on pension sacrifice paid into the pension
  employerMatchAmount: number        // resolved employer contribution (flat or % of eligible income)
  totalPensionFunding: number           // employee + employer contributions
  effectiveAnnualAllowance: number      // AA after taper (£60k → £10k)
  totalAnnualAllowanceAvailable: number // effectiveAA + carry-forward
  annualAllowanceExcess: number         // amount over total available (0 = compliant)
  annualAllowanceCharge: number         // tax charge on excess at marginal rate(s)
  annualAllowanceRemaining: number      // unused AA this year (before carry-forward)
  carryForwardUsedByYear: PensionCarryForward // consumed oldest-first from prior years' unused allowance
  carryForwardExpiringUnused: number    // oldest year's unused allowance lapsing on 5 April this tax year
  // Capital Gains: losses applied
  carryForwardLossesApplied: number
  // Self-assessment tax estimate (for Payments on Account)
  selfAssessmentTaxEstimate: number
  // POA "relevant amount": income tax + Class 4 + HICBC + AA charge,
  // excluding CGT and student loans (those are balancing-payment only)
  poaRelevantTax: number
  // BADR
  badrGains: number
  badrTax: number
  // Bond income top-slicing
  bondIncome: number
  bondTopSlicingRelief: number
  bondBasicRateCredit: number
  // Personal Savings Allowance
  savingsIncome: number
  pensionIncomeGross: number
  savingsTax: number
  savingsAllowanceApplied: number
  // Starting rate for savings (0% on up to £5,000, eroded by non-savings income)
  startingSavingsRateApplied: number
  // Non-savings income after net-pay pension deductions (before personal allowance)
  nonSavingsIncomeAfterDeductions: number
  // Gross (grossed-up) SIPP contribution — relief at source
  sippGrossContribution: number
  sippNetContribution: number
}
