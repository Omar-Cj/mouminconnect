import { useSyncExternalStore } from 'react'
import type { InquiryStatus, ProjectType, RequestKind } from '@/lib/types'

/**
 * Chart colours, mapped from the brand tokens in src/index.css (navy-500,
 * navy-800, gold-500). SVG fills set by Recharts are presentation attributes,
 * where var() support is unreliable, so the token hex values are mirrored here.
 * Keep them in sync with @theme in index.css.
 *
 * Categorical slots were checked with the dataviz palette validator on the
 * white card surface: lightness band, chroma floor, CVD and normal-vision
 * separation all pass for adjacent pairs (incl. the donut's wrap-around).
 * Gold sits below 3:1 contrast, so every chart that uses it ships visible
 * values (legend counts, tooltips) and a screen-reader table.
 */
export const C = {
  navy: '#3a63a3', // navy-500
  navyDeep: '#0f2b5b', // navy-800
  gold: '#c9a227', // gold-500
  violet: '#7c5cc4',
  teal: '#0f9d8a',
  terracotta: '#c2410c',
  muted: '#64748b', // slate-500, axis text
  grid: '#eef2f7', // hairline grid, one step off white
  axis: '#cbd5e1', // slate-300
  surface: '#ffffff',
  cancelled: '#cbd5e1',
} as const

/** Colour follows the entity (project type), never its rank. Ring order validated. */
export const PROJECT_TYPE_COLOR: Record<ProjectType, string> = {
  villa: C.navy,
  apartment: C.gold,
  commercial: C.violet,
  renovation: C.teal,
  design: C.terracotta,
}

/**
 * Colour per request kind (construction / land / rent). Validated as a 3-slot
 * ring on white: all checks pass, including 3:1 contrast, so no gold here.
 */
export const KIND_COLOR: Record<RequestKind, string> = {
  construction: C.navy,
  land: C.terracotta,
  rent: C.teal,
}

/** Workflow order for the funnel (cancelled is shown separately, last). */
export const WORKFLOW: InquiryStatus[] = ['submitted', 'under_review', 'assigned', 'budget_proposed', 'approved', 'in_progress', 'completed']

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-06" -> "Jun" (or "Jun 2026" when long). */
export function monthLabel(month: string, long = false): string {
  const [y, m] = month.split('-')
  const name = MONTHS[Number(m) - 1] ?? month
  return long ? `${name} ${y}` : name
}

/** Compact number: 950, 1.2K, 3.4M. */
export function fmtCompact(n: number): string {
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
}

/** Compact money: $950, $12K, $1.4M. */
export function fmtCompactMoney(n: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(n)
}

export interface Delta {
  /** Percent change, or null when the previous period was zero. */
  pct: number | null
  direction: 'up' | 'down' | 'flat'
}

export function computeDelta(current: number, previous: number): Delta {
  if (current === previous) return { pct: 0, direction: 'flat' }
  if (previous === 0) return { pct: null, direction: current > 0 ? 'up' : 'down' }
  const pct = ((current - previous) / Math.abs(previous)) * 100
  return { pct, direction: pct > 0 ? 'up' : 'down' }
}

/** Last two values of a monthly series, or undefined when there are fewer than two. */
export function lastTwo<T>(rows: T[], pick: (r: T) => number): { current: number; previous: number } | undefined {
  if (rows.length < 2) return undefined
  return { current: pick(rows[rows.length - 1]!), previous: pick(rows[rows.length - 2]!) }
}

const REDUCED = '(prefers-reduced-motion: reduce)'
function subscribe(cb: () => void) {
  const mql = window.matchMedia(REDUCED)
  mql.addEventListener('change', cb)
  return () => mql.removeEventListener('change', cb)
}

/** True when the user asked the OS for reduced motion; charts then skip animation. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  )
}
