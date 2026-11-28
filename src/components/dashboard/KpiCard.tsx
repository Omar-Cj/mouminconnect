import { useId, type ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { cx } from '@/lib/format'
import { C, computeDelta } from './theme'

export type KpiTone = 'navy' | 'gold' | 'green' | 'amber' | 'slate'

const CHIP: Record<KpiTone, string> = {
  navy: 'bg-navy-50 text-navy-700 ring-navy-100',
  gold: 'bg-gold-50 text-gold-700 ring-gold-100',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  amber: 'bg-amber-50 text-amber-700 ring-amber-100',
  slate: 'bg-slate-50 text-slate-600 ring-slate-100',
}

const GLOW: Record<KpiTone, string> = {
  navy: 'from-navy-100/70',
  gold: 'from-gold-100/80',
  green: 'from-emerald-100/70',
  amber: 'from-amber-100/70',
  slate: 'from-slate-100/70',
}

export interface KpiDelta {
  current: number
  previous: number
  /** Set when a rise is bad news (e.g. outstanding money). */
  invert?: boolean
  /** Comparison period, shown after the change. Default "vs last month". */
  label?: string
}

export interface KpiCardProps {
  label: string
  value: ReactNode
  icon?: ReactNode
  tone?: KpiTone
  hint?: ReactNode
  delta?: KpiDelta
  /** Monthly values, oldest first; the last point is the current period. */
  trend?: number[]
  loading?: boolean
  className?: string
}

/** Stat tile: label, big value, change vs last month, sparkline, icon chip, hint. */
export function KpiCard({ label, value, icon, tone = 'navy', hint, delta, trend, loading, className }: KpiCardProps) {
  if (loading) return <KpiCardSkeleton className={className} />
  return (
    <div
      className={cx(
        'group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft ring-1 ring-transparent transition duration-300',
        'motion-safe:hover:-translate-y-0.5 hover:shadow-lift hover:ring-navy-100',
        className,
      )}
    >
      <div aria-hidden className={cx('pointer-events-none absolute -top-16 -right-16 size-40 rounded-full bg-gradient-to-br to-transparent opacity-70 blur-2xl', GLOW[tone])} />
      <div className="relative flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        {icon && <span className={cx('flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset [&>svg]:size-5', CHIP[tone])}>{icon}</span>}
      </div>
      <div className="relative mt-2 flex items-end justify-between gap-3">
        <p className="min-w-0 truncate font-display text-3xl font-extrabold tracking-tight text-navy-900">{value}</p>
        {trend && trend.length > 1 && <Sparkline values={trend} className="mb-1 shrink-0" />}
      </div>
      {(delta || hint) && (
        <div className="relative mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {delta && <DeltaPill {...delta} />}
          {hint && <span className="text-slate-500">{hint}</span>}
        </div>
      )}
    </div>
  )
}

function DeltaPill({ current, previous, invert, label = 'vs last month' }: KpiDelta) {
  const d = computeDelta(current, previous)
  const good = d.direction === 'flat' ? null : (d.direction === 'up') !== !!invert
  const Icon = d.direction === 'up' ? ArrowUpRight : d.direction === 'down' ? ArrowDownRight : Minus
  const text = d.pct === null ? 'New' : `${d.pct > 0 ? '+' : ''}${Math.round(d.pct)}%`
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={cx(
          'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold ring-1 ring-inset',
          good === null ? 'bg-slate-50 text-slate-600 ring-slate-200' : good ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-red-50 text-red-700 ring-red-200',
        )}
      >
        <Icon className="size-3.5" aria-hidden />
        <span>{text}</span>
      </span>
      <span className="text-slate-400">{label}</span>
    </span>
  )
}

/** 12-point sparkline: de-emphasised line, current period marked in gold. */
function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const id = useId()
  const w = 84
  const h = 32
  const pad = 4
  const max = Math.max(...values)
  const min = Math.min(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => [pad + (i / (values.length - 1)) * (w - pad * 2), h - pad - ((v - min) / span) * (h - pad * 2)] as const)
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `${line} L${pts[pts.length - 1]![0].toFixed(1)},${h} L${pts[0]![0].toFixed(1)},${h} Z`
  const [lx, ly] = pts[pts.length - 1]!
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={C.navy} stopOpacity={0.18} />
          <stop offset="100%" stopColor={C.navy} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={C.navy} strokeOpacity={0.55} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r={3.5} fill={C.gold} stroke={C.surface} strokeWidth={2} />
    </svg>
  )
}

export function KpiCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cx('rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft', className)} aria-hidden>
      <div className="motion-safe:animate-pulse">
        <div className="flex items-start justify-between">
          <div className="h-3.5 w-24 rounded-full bg-slate-100" />
          <div className="size-10 rounded-xl bg-slate-100" />
        </div>
        <div className="mt-3 h-8 w-28 rounded-lg bg-slate-100" />
        <div className="mt-3 h-3 w-36 rounded-full bg-slate-100" />
      </div>
    </div>
  )
}
