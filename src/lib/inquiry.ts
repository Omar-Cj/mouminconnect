/**
 * Kind-aware helpers for inquiries. Anything that would otherwise read
 * `PROJECT_TYPES[inquiry.projectType]` or `STATUS[...]` directly should go
 * through here, because land and rent requests have no project type and use a
 * shorter workflow (see RequestKind in types.ts).
 */
import {
  DIRECT_KINDS,
  LAND_USES,
  PROJECT_TYPES,
  RENT_PROPERTY_TYPES,
  REQUEST_KINDS,
  STATUS,
  STATUS_FLOW,
  STATUS_FLOW_DIRECT,
} from './constants'
import { fmtMoneyExact, fmtPct, fmtRange } from './format'
import type { FeeSettings, Inquiry, InquiryStatus, RequestKind } from './types'

type KindFields = Pick<Inquiry, 'kind' | 'projectType' | 'landUse' | 'propertyType'>

export function isDirectKind(kind: RequestKind): boolean {
  return DIRECT_KINDS.includes(kind)
}

/** True for land and rent: handled by the MBC admin, no company. Their service fee is charged on completion. */
export function isDirect(inquiry: Pick<Inquiry, 'kind'>): boolean {
  return isDirectKind(inquiry.kind)
}

/** "Villa / private home", "Land · Residential", "Rent · House". Never throws on a null project type. */
export function typeLabel(inquiry: KindFields): string {
  if (inquiry.kind === 'land') {
    return inquiry.landUse ? `Land · ${LAND_USES[inquiry.landUse]}` : 'Land'
  }
  if (inquiry.kind === 'rent') {
    return inquiry.propertyType ? `Rent · ${RENT_PROPERTY_TYPES[inquiry.propertyType]}` : 'Rent'
  }
  return inquiry.projectType ? PROJECT_TYPES[inquiry.projectType].label : REQUEST_KINDS.construction.short
}

/** Steps shown in the status stepper for this kind. */
export function statusFlow(kind: RequestKind): InquiryStatus[] {
  return isDirectKind(kind) ? STATUS_FLOW_DIRECT : STATUS_FLOW
}

/** 0-100 for progress bars. Completed is 100, cancelled is 0. */
export function progressPct(inquiry: Pick<Inquiry, 'kind' | 'status'>): number {
  if (inquiry.status === 'completed') return 100
  if (inquiry.status === 'cancelled') return 0
  const flow = statusFlow(inquiry.kind)
  const at = flow.indexOf(inquiry.status === 'budget_proposed' ? 'assigned' : inquiry.status)
  return Math.round((Math.max(at, 0) / (flow.length - 1)) * 100)
}

const DIRECT_NOUN: Record<RequestKind, string> = { construction: 'project', land: 'land', rent: 'house' }

const DIRECT_HINTS: Partial<Record<InquiryStatus, { customer: (noun: string) => string; admin: (noun: string) => string }>> = {
  submitted: {
    customer: () => 'We have received your request. Our team usually responds within one working day.',
    admin: () => 'The request has been received and is waiting for review. It is handled by the MBC team directly.',
  },
  under_review: {
    customer: (noun) => `Our team is looking for ${noun === 'land' ? 'land' : 'a house'} that fits your request and will message you here with options.`,
    admin: (noun) => `Find ${noun === 'land' ? 'land' : 'a house'} that fits, message the customer with options, then mark the request completed.`,
  },
  completed: {
    customer: () => 'This request is completed. Thank you for using Mumin Build Connect.',
    admin: () => 'The request is closed.',
  },
  cancelled: {
    customer: () => 'This request was cancelled. You can always start a new one.',
    admin: () => 'The request was cancelled.',
  },
}

/** The sentence under the status stepper. Land and rent get wording without builders or budgets. */
export function statusHint(inquiry: Pick<Inquiry, 'kind' | 'status'>, viewer: 'customer' | 'admin'): string {
  if (isDirect(inquiry)) {
    const hint = DIRECT_HINTS[inquiry.status]
    if (hint) return hint[viewer](DIRECT_NOUN[inquiry.kind])
  }
  return viewer === 'customer' ? STATUS[inquiry.status].customerHint : STATUS[inquiry.status].description
}

/** "Budget range", "Price range" or "Monthly rent". */
export function budgetLabel(kind: RequestKind): string {
  if (kind === 'land') return 'Price range'
  if (kind === 'rent') return 'Monthly rent'
  return 'Budget range'
}

/** The customer's range; rent is per month. */
export function fmtBudget(inquiry: Pick<Inquiry, 'kind' | 'budgetMin' | 'budgetMax'>): string {
  const range = fmtRange(inquiry.budgetMin, inquiry.budgetMax)
  return inquiry.kind === 'rent' ? `${range} / month` : range
}

/** Reads a `?kind=` value; null when missing or not a known kind. */
export function parseKind(value: string | null | undefined): RequestKind | null {
  return value === 'construction' || value === 'land' || value === 'rent' ? value : null
}

/** Short fee label for a kind of request, from the admin's settings: "3% service fee", "$50 service fee", "no commission". */
export function feeLabel(kind: RequestKind, fees: FeeSettings): string {
  if (kind === 'land') return fees.landCommissionRate > 0 ? `${fmtPct(fees.landCommissionRate)} commission on the purchase price` : 'no commission'
  if (kind === 'rent') return fees.rentServiceFee > 0 ? `${fmtMoneyExact(fees.rentServiceFee)} service fee` : 'no service fee'
  return fees.customerCommissionRate > 0 ? `${fmtPct(fees.customerCommissionRate)} service fee` : 'no service fee'
}

/** One full sentence telling a customer what MBC charges for a kind of request. */
export function feeSentence(kind: RequestKind, fees: FeeSettings): string {
  if (kind === 'land') {
    return fees.landCommissionRate > 0
      ? `For land, our commission is ${fmtPct(fees.landCommissionRate)} of the purchase price, charged when your request is completed.`
      : 'There is no commission on land requests.'
  }
  if (kind === 'rent') {
    return fees.rentServiceFee > 0
      ? `For a house to rent, there is a fixed ${fmtMoneyExact(fees.rentServiceFee)} service fee, charged when your request is completed.`
      : 'There is no service fee on rent requests.'
  }
  return fees.customerCommissionRate > 0
    ? `For construction, our service fee is ${fmtPct(fees.customerCommissionRate)} of the agreed budget, shown to you before work begins.`
    : 'There is no service fee on construction projects.'
}

/** "Registration has a one-off $75 service fee." or "Registration is free." */
export function registrationSentence(fees: FeeSettings): string {
  return fees.registrationFee > 0 ? `Registration has a one-off ${fmtMoneyExact(fees.registrationFee)} service fee.` : 'Registration is free.'
}
