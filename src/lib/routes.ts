import type { Role } from './types'

export function homeFor(role: Role | undefined | null): string {
  if (role === 'admin') return '/admin'
  if (role === 'company') return '/company'
  return '/app'
}
