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
  /**
   * Registration fee. A customer who signs up starts with approved = false and
   * cannot use the portal until the admin confirms the payment. Always true for
   * admin and company users.
   */
  approved: boolean
  approvedAt: string | null
  /** Fee owed at sign-up (USD); null for accounts created before the fee existed. */
  feeAmount: number | null
  /** What the customer entered as proof of payment, waiting for the admin. */
  feeReference: string | null
  feeSubmittedAt: string | null
}

/**
 * What the customer is asking for. `construction` goes through the company
 * workflow (assignment, budget, commission, progress). `land` and `rent` are
 * handled by the MBC admin directly: never assigned, no budget agreement, no
 * commission, and they only move submitted -> under_review -> completed.
 */
export type RequestKind = 'construction' | 'land' | 'rent'

/** Construction only. */
export type ProjectType = 'villa' | 'apartment' | 'commercial' | 'renovation' | 'design'
/** Land only. */
export type LandUse = 'residential' | 'commercial' | 'agricultural' | 'mixed'
/** Rent only. */
export type RentPropertyType = 'house' | 'villa' | 'apartment' | 'room'
/** Rent only. */
export type Furnishing = 'furnished' | 'unfurnished' | 'any'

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
  kind: RequestKind
  title: string
  /** Construction only; null for land and rent. */
  projectType: ProjectType | null
  description: string
  city: string
  district: string
  /** Construction: the plot. Land: the area the customer wants. Null for rent. */
  plotSize: number | null
  floors: number | null
  hasLand: boolean
  hasDesign: boolean
  /** Land only. */
  landUse: LandUse | null
  /** Rent only. */
  propertyType: RentPropertyType | null
  bedrooms: number | null
  bathrooms: number | null
  furnishing: Furnishing | null
  /** Construction: project budget. Land: purchase price. Rent: USD per month. */
  budgetMin: number
  budgetMax: number
  timeline: Timeline
  /** Rent: the move-in date. */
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
  /**
   * Land and rent (customer + admin). Their service fee is charged to the customer
   * when the request is completed and is carried in `customerCommission`
   * (land: `dealAmount` x `customerCommissionRate`; rent: a fixed fee, rate null).
   * `dealAmount` is the land purchase price; `feeChargedAt` is when the fee was set.
   */
  dealAmount: number | null
  feeChargedAt: string | null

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
  | 'kind'
  | 'title'
  | 'projectType'
  | 'description'
  | 'city'
  | 'district'
  | 'plotSize'
  | 'floors'
  | 'hasLand'
  | 'hasDesign'
  | 'landUse'
  | 'propertyType'
  | 'bedrooms'
  | 'bathrooms'
  | 'furnishing'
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
  /**
   * Registration fee. A customer who signs up starts with approved = false and
   * cannot use the portal until the admin confirms the payment. Always true for
   * admin and company users.
   */
  approved: boolean
  approvedAt: string | null
  /** Fee owed at sign-up (USD); null for accounts created before the fee existed. */
  feeAmount: number | null
  /** What the customer entered as proof of payment, waiting for the admin. */
  feeReference: string | null
  feeSubmittedAt: string | null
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
    /** Registration fees of approved customers (USD), and how many customers are in each state. */
    registrationFees: number
    registrationFeesPaid: number
    registrationFeesToConfirm: number
    registrationFeesUnpaid: number
    customers: number
    companies: number
    activeCompanies: number
  }
  byStatus: Record<InquiryStatus, number>
  /** Every kind present, in construction/land/rent order (zeros allowed). */
  byKind: Array<{ kind: RequestKind; count: number }>
  /** Construction inquiries only. */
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

/**
 * Commission and service fees, set by the admin (GET /fees, PATCH /settings/fees).
 * Rates are fractions (0.03 = 3%), fees are USD. A change applies to what is
 * charged afterwards; earlier inquiries and customers keep what they were charged.
 */
export interface FeeSettings {
  /** Construction: share of the approved budget paid by the customer. */
  customerCommissionRate: number
  /** Construction: share of the approved budget paid by the company. Null for customers and guests. */
  companyCommissionRate: number | null
  /** Land: share of the purchase price paid by the customer. 0 = no commission. */
  landCommissionRate: number
  /** Rent: fixed fee paid by the customer when the request is completed. 0 = no fee. */
  rentServiceFee: number
  /** One-off fee a new customer pays before the account opens. 0 = free registration. */
  registrationFee: number
}
