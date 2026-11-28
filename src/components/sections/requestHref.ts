import { KIND_PARAM } from '@/lib/constants'
import { homeFor } from '@/lib/routes'
import type { RequestKind, Role } from '@/lib/types'

/**
 * Where a "start a request" link for this kind should go. Same rule as the Hero / CtaBand
 * buttons: guests register, customers open the wizard, admins and companies go to their dashboard.
 */
export function requestHref(kind: RequestKind, role: Role | null | undefined): string {
  if (!role) return `/register?${KIND_PARAM}=${kind}`
  if (role === 'customer') return `/app/inquiries/new?${KIND_PARAM}=${kind}`
  return homeFor(role)
}
