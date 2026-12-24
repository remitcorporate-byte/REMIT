export type TeamRole = 'OWNER' | 'ADMIN' | 'HR' | 'VIEWER' | 'EMPLOYEE'

export type AssignableTeamRole = Extract<TeamRole, 'ADMIN' | 'HR' | 'VIEWER'>

export type Permission =
  | 'dashboard.read'
  | 'company.read'
  | 'company.manage'
  | 'system.read'
  | 'team.read'
  | 'team.manage'
  | 'employee.read'
  | 'employee.manage'
  | 'bank.verify'
  | 'wallet.read'
  | 'wallet.fund'
  | 'payroll.read'
  | 'payroll.create'
  | 'payroll.update'
  | 'payroll.submit'
  | 'payroll.approve'
  | 'payroll.cancel'
  | 'payroll.retry'
  | 'payroll.export'
  | 'transaction.read'
  | 'transaction.export'
  | 'notification.read'
  | 'support.read'
  | 'support.create'
  | 'support.reply'
  | 'support.close'
  | 'audit.read'

export type User = {
  id: string
  email: string
  firstName: string
  lastName: string
  role: TeamRole
  permissions: Permission[]
  companyId?: string | null
  companyName?: string
  company?: Company | null
}

export type TeamMember = {
  id: string
  email: string
  firstName: string
  lastName: string
  role: TeamRole
  isActive: boolean
  createdAt: string
  lastActiveAt?: string | null
  temporaryPassword?: string
}

export type Plan = 'STARTER' | 'PLUS'

/** Monthly prices in kobo for companies with `from` to `to` employees. */
export type PriceTier = { from: number; to: number } & Record<Plan, number>

/** UNPAID has never paid. OPEN is Plus with no end date. GRACE is the extra days after the paid time. */
export type PlanStatus = 'UNPAID' | 'OPEN' | 'ACTIVE' | 'GRACE' | 'ENDED'

/** The full price for paying some months at once, after the discount. */
export type PlanOffer = { months: number; percent: number } & Record<Plan, number>

export type CompanyPlan = {
  plan: Plan
  status: PlanStatus
  paidUntil: string | null
  /** When the plan stops working if it is not renewed. */
  locksOn: string | null
  hasPlus: boolean
  employees: number
  /** Null for companies above the last tier, whose price is agreed. */
  tier: PriceTier | null
  tiers: PriceTier[]
  offers: PlanOffer[]
  payments: Array<{ id: string; plan: Plan; amount: number; months: number; paidAt: string; periodStart: string; periodEnd: string }>
}

export type Company = {
  id: string
  ownerId?: string
  isActive?: boolean
  plan?: Plan
  planStatus?: PlanStatus
  planLocksOn?: string | null
  hasPlus?: boolean
  name: string
  email: string
  phone?: string | null
  address?: string | null
  wallet?: Wallet | null
  _count?: {
    employees?: number
    payrolls?: number
  }
}

export type Wallet = {
  id: string
  companyId?: string
  balance: number
  reservedBalance: number
  availableBalance: number
  currency: string
}

export type PayAmounts = {
  gross: number
  paye: number
  employeePension: number
  employerPension: number
  net: number
  serviceFee: number
}

export type PayPreview = PayAmounts & {
  annual: {
    periods: number
    gross: number
    employeePension: number
    rentRelief: number
    taxableIncome: number
    paye: number
    taxExempt: boolean
    bands: Array<{ rate: number; income: number; tax: number }>
  }
}

export type PaySettings = {
  salary: number
  paymentFrequency: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY'
  payeEnabled: boolean
  pensionEnabled: boolean
  annualRent: number
}

export type Employee = {
  id: string
  firstName: string
  lastName: string
  email: string
  phone?: string | null
  bankName: string
  bankCode: string
  accountNumber: string
  accountNumberLast4?: string | null
  accountName?: string
  paystackRecipientCode?: string | null
  /** Before deductions, for one pay period. */
  salary: number
  payeEnabled: boolean
  pensionEnabled: boolean
  annualRent: number
  taxId?: string | null
  pensionProvider?: string | null
  pensionPin?: string | null
  pay: PayAmounts
  department?: string | null
  position?: string | null
  paymentFrequency: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY'
  nextPaymentDate?: string | null
  isActive: boolean
  createdAt?: string
  transactions?: Transaction[]
  payrollEmployees?: Array<{ id: string; payrollId: string; amount: number; status: Transaction['status']; payroll: { scheduledDate: string; status: PayrollStatus } }>
}

export type PayrollStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'SCHEDULED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED'

export type Bank = {
  name: string
  code: string
}

export type BankVerification = {
  account_name: string
  account_number?: string
  bank_id?: number
}

export type PayrollEmployee = {
  id: string
  /** Take-home pay sent to the employee. */
  amount: number
  serviceFee: number
  /** Missing for people who may not see salaries; null on runs made before deductions existed. */
  grossAmount?: number | null
  payeAmount?: number
  employeePension?: number
  employerPension?: number
  status: Transaction['status']
  employee: {
    id: string
    firstName: string
    lastName: string
    email?: string
    bankName: string
    accountName?: string
    salary?: number
    accountNumberLast4?: string | null
    position?: string | null
    department?: string | null
    paymentFrequency?: Employee['paymentFrequency']
    taxId?: string | null
    pensionProvider?: string | null
    pensionPin?: string | null
  }
  transaction?: Pick<Transaction, 'id' | 'status' | 'paystackReference' | 'paystackTransferId' | 'createdAt'> & {
    updatedAt?: string
  } | null
}

export type PayrollActor = {
  id: string
  firstName: string
  lastName: string
  email: string
}

export type Payroll = {
  id: string
  scheduledDate: string
  processedDate?: string | null
  submittedAt?: string | null
  approvedAt?: string | null
  cancelledAt?: string | null
  failureReason?: string | null
  status: PayrollStatus
  totalAmount: number
  serviceFee: number
  /** Salaries plus Paymeo's fee: what the wallet must cover. */
  totalDebit: number
  deductions?: { paye: number; employeePension: number; employerPension: number }
  employeeCount: number
  note?: string | null
  createdById?: string | null
  createdBy?: PayrollActor | null
  approvedBy?: PayrollActor | null
  payrollEmployees?: PayrollEmployee[]
  company?: { name: string; address?: string | null }
  _count?: {
    payrollEmployees: number
  }
}

export type Transaction = {
  id: string
  type: 'DEPOSIT' | 'WITHDRAWAL' | 'PAYROLL_DEBIT' | 'REFUND'
  amount: number
  fee?: number
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REVERSED'
  description?: string | null
  paystackReference?: string | null
  paystackTransferId?: string | null
  createdAt: string
  employee?: {
    firstName: string
    lastName: string
    email?: string
  } | null
}

export type Notification = {
  id: string
  title: string
  message: string
  type: string
  isRead: boolean
  createdAt: string
}

export type SupportTicketCategory =
  | 'PAYMENT_FAILURE'
  | 'WALLET_FUNDING'
  | 'BANK_VERIFICATION'
  | 'PAYROLL_ISSUE'
  | 'ACCOUNT_ACCESS'
  | 'GENERAL'

export type SupportTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_FOR_CUSTOMER' | 'RESOLVED' | 'CLOSED'
export type SupportTicketPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'

export type SupportMessage = {
  id: string
  body: string
  senderType: 'CUSTOMER' | 'SUPPORT' | 'SYSTEM'
  createdAt: string
  author?: Pick<User, 'id' | 'firstName' | 'lastName' | 'email'> | null
}

export type SupportTicket = {
  id: string
  reference: string
  category: SupportTicketCategory
  priority: SupportTicketPriority
  status: SupportTicketStatus
  subject: string
  lastMessageAt: string
  createdAt: string
  resolvedAt?: string | null
  closedAt?: string | null
  createdBy: Pick<User, 'id' | 'firstName' | 'lastName' | 'email'>
  payroll?: Pick<Payroll, 'id' | 'status' | 'scheduledDate' | 'totalAmount'> | null
  transaction?: Pick<Transaction, 'id' | 'type' | 'status' | 'amount' | 'description' | 'createdAt'> | null
  messages: SupportMessage[]
  _count?: { messages: number }
}

export type Dashboard = {
  employeeCount: number
  payrollCount: number
  pendingApprovalCount: number
  walletBalance: number | null
  reservedBalance: number | null
  availableBalance: number | null
  currency: string
  upcomingPayrolls: Payroll[]
  pendingApprovalPayrolls: Payroll[]
  recentTransactions: Transaction[] | null
}

export type Stats = {
  financials: {
    totalDeposited: number | null
    totalPaidOut: number | null
    currentBalance: number | null
    reservedBalance: number | null
    availableBalance: number | null
  }
  employees: {
    total: number
    departmentDistribution: Record<string, { count: number; payroll: number }> | null
  }
  trends: Array<{ month: string; deposits: number; payroll: number }> | null
}

export type SystemStatus = {
  apiConnected: boolean
  databaseConnected: boolean
  schedulerMode: string
  queueMode: 'redis' | 'in-process'
  queueConnected: boolean
  queueWaiting?: number | null
  queueActive?: number | null
  queueFailed?: number | null
  paystackMode: 'mock' | 'live'
  frontendUrl?: string | null
}

export type AuditLog = {
  id: string
  action: string
  entityType: string
  entityId?: string | null
  metadata?: Record<string, unknown> | null
  createdAt: string
  user?: {
    firstName: string
    lastName: string
    email: string
  } | null
}

export type Paginated<T> = {
  success: true
  data: T[]
  pagination: {
    total: number
    page: number
    limit: number
    totalPages?: number
    pages?: number
  }
}
