import { createContext, useContext } from 'react'
import type {
  Company,
  CompanyInput,
  CompanyLoginInput,
  CustomerRow,
  FeeSettings,
  Inquiry,
  MessageChannel,
  NewInquiryInput,
  ProgressStage,
  User,
} from '@/lib/types'

export interface RegisterInput {
  name: string
  email: string
  phone: string
  city: string
  password: string
}

export type DecisionAction = 'approve' | 'adjust' | 'reject'
export type CommissionSide = 'customer' | 'company'

export interface ProgressInput {
  stage: ProgressStage
  title: string
  note: string
  files: File[]
}

/**
 * Every action calls the Flask API (backend/API.md). Actions resolve with the
 * updated object returned by the server (and update `inquiries` / `companies`
 * in place) or reject with an `ApiError`.
 */
export interface StoreValue {
  /** Signed-in user, null when signed out. */
  user: User | null
  /** Role-scoped list from GET /api/inquiries (admin: all, customer: own, company: assigned). */
  inquiries: Inquiry[]
  /** Admin only (empty for other roles). */
  companies: Company[]
  /** Admin only (empty for other roles). */
  customers: CustomerRow[]
  /** Commission and service fees as the admin configured them (defaults until the first load). */
  fees: FeeSettings
  /** True while the role-scoped data for the signed-in user is being loaded for the first time. */
  loading: boolean
  /** Re-fetch everything for the current role (silent: does not flip `loading`). */
  refresh: () => Promise<void>
  /** Fetch one inquiry (GET /inquiries/:id) and upsert it into `inquiries`. */
  loadInquiry: (id: string) => Promise<Inquiry>

  // auth
  login: (email: string, password: string) => Promise<User>
  register: (input: RegisterInput) => Promise<User>
  logout: () => Promise<void>
  updateProfile: (patch: Partial<Pick<User, 'name' | 'phone' | 'city'>>) => Promise<User>
  changePassword: (current: string, next: string) => Promise<void>
  /** Customer, before approval: report how the registration fee was paid. */
  submitFeePayment: (reference: string) => Promise<User>
  /** Re-read the signed-in user (e.g. to see whether the admin has approved the account). */
  refreshUser: () => Promise<User | null>

  // inquiries — customer
  createInquiry: (input: NewInquiryInput) => Promise<Inquiry>
  cancelInquiry: (id: string, reason?: string) => Promise<Inquiry>
  respondToBudget: (id: string, accept: boolean, reason?: string) => Promise<Inquiry>
  /** `channel` is required for admin, ignored for customer / company. */
  sendMessage: (id: string, text: string, channel?: MessageChannel) => Promise<Inquiry>

  // inquiries — admin
  startReview: (id: string) => Promise<Inquiry>
  assignCompany: (id: string, companyId: string, messageToCustomer?: string, messageToCompany?: string) => Promise<Inquiry>
  /** `amount` is the purchase price of a land request (needed while land has a commission); ignored otherwise. */
  completeInquiry: (id: string, note?: string, amount?: number) => Promise<Inquiry>
  reopenInquiry: (id: string, note?: string) => Promise<Inquiry>
  addNote: (id: string, text: string) => Promise<Inquiry>
  setCommissionPaid: (id: string, side: CommissionSide, paid: boolean) => Promise<Inquiry>

  // inquiries — company
  decide: (id: string, action: DecisionAction, amount?: number, reason?: string) => Promise<Inquiry>
  postProgress: (id: string, input: ProgressInput) => Promise<Inquiry>

  // customers — admin
  /** Confirm (or withdraw) a customer's registration fee, which opens (or closes) the portal for them. */
  setCustomerApproved: (id: string, approved: boolean) => Promise<CustomerRow>

  // settings — admin
  /** Change commission rates and service fees. Applies to what is charged from now on. */
  updateFees: (patch: Partial<FeeSettings>) => Promise<FeeSettings>

  // companies — admin
  addCompany: (input: CompanyInput, login?: CompanyLoginInput) => Promise<Company>
  updateCompany: (id: string, patch: Partial<CompanyInput>) => Promise<Company>
  deleteCompany: (id: string) => Promise<void>
  setCompanyLogin: (id: string, email: string, password?: string) => Promise<Company>
}

export const StoreContext = createContext<StoreValue | null>(null)

export function useStore(): StoreValue {
  const v = useContext(StoreContext)
  if (!v) throw new Error('useStore must be used inside <StoreProvider>')
  return v
}

export function useAuth() {
  const { user, login, register, logout, updateProfile, changePassword, submitFeePayment, refreshUser } = useStore()
  return { user, login, register, logout, updateProfile, changePassword, submitFeePayment, refreshUser }
}

/** Commission rates and service fees set by the admin. Never hardcode a percentage or a price: read it here. */
export function useFees(): FeeSettings {
  return useStore().fees
}
