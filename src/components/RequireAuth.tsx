import { Navigate, Outlet, useLocation } from 'react-router'
import type { Role } from '@/lib/types'
import { KIND_PARAM } from '@/lib/constants'
import { parseKind } from '@/lib/inquiry'
import { homeFor } from '@/lib/routes'
import { useAuth } from '@/store/store-context'

const ACTIVATE_PATH = '/activate'

export function RequireAuth({ role }: { role?: Role }) {
  const { user } = useAuth()
  const location = useLocation()
  if (!user) return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />
  if (role && user.role !== role) return <Navigate to={homeFor(user.role)} replace />
  // a customer whose registration fee is not confirmed yet only sees the activation page
  if (user.role === 'customer' && !user.approved && location.pathname !== ACTIVATE_PATH) return <Navigate to={ACTIVATE_PATH} replace />
  if (user.approved && location.pathname === ACTIVATE_PATH) return <Navigate to={homeFor(user.role)} replace />
  return <Outlet />
}

/**
 * Redirects signed-in users away from auth pages. This runs as soon as the
 * user is set, before the auth page's own navigate(), so it has to pick the
 * same destination: the return path handed to Login, or the request wizard
 * (with the chosen kind) straight after registering.
 */
export function GuestOnly() {
  const { user } = useAuth()
  const location = useLocation()
  if (user) {
    const home = homeFor(user.role)
    const from = (location.state as { from?: string } | null)?.from
    if (from && from.startsWith(home)) return <Navigate to={from} replace />
    if (user.role === 'customer' && location.pathname === '/register') {
      const kind = parseKind(new URLSearchParams(location.search).get(KIND_PARAM))
      return <Navigate to={kind ? `/app/inquiries/new?${KIND_PARAM}=${kind}` : '/app/inquiries/new'} replace />
    }
    return <Navigate to={home} replace />
  }
  return <Outlet />
}
