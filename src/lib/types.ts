/**
 * Shared data shapes. These mirror the JSON returned by the Flask API exactly
 * (see backend/API.md). All dates are ISO 8601 strings in UTC; all money is a
 * plain number in USD.
 */

export type Role = 'customer' | 'admin' | 'company'

export interface User {
  id: string
  name: string
  email: string
  phone: string
  city: string
  role: Role
  /** Only set for company users. */
  companyId: string | null
  createdAt: string
}

export type ProjectType = 'villa' | 'apartment' | 'commercial' | 'renovation' | 'design'

export type InquiryStatus =
  | 'submitted'
  | 'under_review'
  | 'assigned'
  | 'budget_proposed'
  | 'approved'
  | 'in_progress'
  | 'completed'
  | 'cancelled'

export type Timeline = 'asap' | '1_3_months' | '3_6_months' | '6_12_months' | 'flexible'

export type ActivityType =
  | 'created'
  | 'status'
  | 'assigned'
  | 'decision'
  | 'budget'
  | 'progress'
  | 'message'
  | 'commission'
  | 'cancelled'

export interface Activity {
  id: string
  type: ActivityType
  /** Already anonymised for the viewer's role. */
  text: string
  /** Admin only: extra detail such as company names. Null for other roles. */
  detail: string | null
  at: string
  /** Already anonymised: customers see "Your construction team", companies see "Client". */
  byName: string
}

export type MessageChannel = 'customer' | 'company'

export interface Message {
  id: string
  /** customer = customer <-> MBC admin, company = company <-> MBC admin. */
  channel: MessageChannel
  fromRole: Role
  /** Already anonymised for the viewer. */
  fromName: string
  text: string
  at: string
  /** True when the signed-in user wrote it. */
  mine: boolean
}

export interface Note {
  id: string
  text: string
  at: string
  byName: string
}

export type ProgressStage = 'site_preparation' | 'foundation' | 'structure' | 'roofing' | 'finishing' | 'handover' | 'other'

export interface ProgressMedia {
  id: string
  kind: 'image' | 'video'
  /** Relative URL, e.g. /api/media/abc. Access-checked by the server. */
  url: string
  mime: string
  size: number
  name: string
}

export interface ProgressUpdate {
  id: string
  stage: ProgressStage
  title: string
  note: string
  createdAt: string
  /** "Your construction team" for customers, the company name for admin, "You" for the company. */
  authorLabel: string
  media: ProgressMedia[]
}

export type AssignmentOutcome = 'pending' | 'approved' | 'adjusted' | 'rejected' | 'accepted' | 'declined' | 'withdrawn'

export interface Assignment {
  id: string
  companyId: string
  companyName: string
  outcome: AssignmentOutcome
  /** Amount the company approved or proposed. */
  amount: number | null
  reason: string | null
  createdAt: string
  decidedAt: string | null
}

export interface InquiryCustomerSummary {
  id: string
  name: string
  email: string
  phone: string
  city: string
}

export interface InquiryCompanySummary {
  id: string
  name: string
  accent: string
  city: string
  phone: string
  email: string
  verified: boolean
}

/**
 * One inquiry. Fields marked "admin" are null/empty for other roles; the
 * server never sends company identity to customers or customer identity to
 * companies.
 */
export interface Inquiry {
  id: string
  ref: string
  title: string
  projectType: ProjectType
  description: string
  city: string
  district: string
  plotSize: number | null
  floors: number | null
  hasLand: boolean
  hasDesign: boolean
  budgetMin: number
  budgetMax: number
  timeline: Timeline
  preferredStart: string | null
  status: InquiryStatus

  /** Amount the company proposed outside the customer's range, waiting for the customer. */
  proposedBudget: number | null
  proposedReason: string | null
  approvedBudget: number | null
  approvedAt: string | null

  /** Customer + admin. Null for company. */
  customerCommission: number | null
  customerCommissionRate: number | null
  customerCommissionPaidAt: string | null
  /** Company + admin. Null for customer. */
  companyCommission: number | null
  companyCommissionRate: number | null
  companyCommissionPaidAt: string | null
  /** Admin only: customerCommission + companyCommission. */
  totalCommission: number | null

  /** Admin only. */
  customerId: string | null
  customer: InquiryCustomerSummary | null
  companyId: string | null
  company: InquiryCompanySummary | null
  assignments: Assignment[]
  notes: Note[]
  /** Company ids that already rejected / were declined for this inquiry (admin only). */
  excludedCompanyIds: string[]

  createdAt: string
  updatedAt: string
  activity: Activity[]
  /** Customer: customer channel only. Company: company channel only. Admin: both. */
  messages: Message[]
  progress: ProgressUpdate[]
}

export type NewInquiryInput = Pick<
  Inquiry,
  | 'title'
  | 'projectType'
  | 'description'
  | 'city'
  | 'district'
  | 'plotSize'
  | 'floors'
  | 'hasLand'
  | 'hasDesign'
  | 'budgetMin'
  | 'budgetMax'
  | 'timeline'
  | 'preferredStart'
>

export interface PortfolioItem {
  title: string
  type: ProjectType
  year: number
  location: string
}

/** Admin only. */
export interface Company {
  id: string
  slug: string
  name: string
  tagline: string
  description: string
  specialties: ProjectType[]
  services: string[]
  city: string
  address: string
  phone: string
  email: string
  founded: number
  projectsCompleted: number
  teamSize: number
  rating: number
  reviewsCount: number
  verified: boolean
  active: boolean
  accent: string
  portfolio: PortfolioItem[]
  createdAt: string
  /** Email of the company's login account, or null if none yet. */
  loginEmail: string | null
  /** Counts for the admin list. */
  assignedCount: number
  approvedCount: number
}

export type CompanyInput = Omit<Company, 'id' | 'slug' | 'createdAt' | 'loginEmail' | 'assignedCount' | 'approvedCount'>

export interface CompanyLoginInput {
  email: string
  /** Required when creating the login; optional when only changing the email. */
  password?: string
}

export interface CustomerRow {
  id: string
  name: string
  email: string
  phone: string
  city: string
  createdAt: string
  inquiryCount: number
  openCount: number
}

export interface ContactMessage {
  id: string
  name: string
  email: string
  phone: string
  message: string
  at: string
}

// ---------- dashboard stats (GET /api/stats, shape depends on role) ----------

export interface MonthlyPoint {
  /** "2026-06" */
  month: string
  inquiries: number
  approved: number
  approvedValue: number
  customerCommission: number
  companyCommission: number
}

export interface AdminStats {
  role: 'admin'
  totals: {
    inquiries: number
    awaitingAction: number
    inProgress: number
    completed: number
    cancelled: number
    approvedValue: number
    commissionEarned: number
    commissionCollected: number
    commissionOutstanding: number
    customers: number
    companies: number
    activeCompanies: number
  }
  byStatus: Record<InquiryStatus, number>
  byProjectType: Array<{ projectType: ProjectType; count: number }>
  /** Last 12 months, oldest first, every month present (zeros allowed). */
  monthly: MonthlyPoint[]
}

export interface CompanyStats {
  role: 'company'
  totals: {
    awaitingDecision: number
    active: number
    completed: number
    approvedValue: number
    commissionDue: number
    commissionPaid: number
  }
  byStatus: Record<InquiryStatus, number>
  monthly: Array<{ month: string; assigned: number; approved: number; approvedValue: number }>
}

export interface CustomerStats {
  role: 'customer'
  totals: {
    total: number
    open: number
    approved: number
    completed: number
    approvedValue: number
    feesDue: number
  }
  byStatus: Record<InquiryStatus, number>
}

export type Stats = AdminStats | CompanyStats | CustomerStats
