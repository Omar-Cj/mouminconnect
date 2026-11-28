import type { ReactNode } from 'react'
import { AlertCircle, RotateCw } from 'lucide-react'
import { cx } from '@/lib/format'

/** Page heading for the three dashboards. */
export function DashboardHeader({ eyebrow, title, description, actions }: { eyebrow?: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.16em] text-gold-600">{eyebrow}</p>}
        <h1 className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-slate-500 sm:text-base">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

/** Card with a header row and a flush list body. */
export function ListCard({ title, description, action, className, children }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cx('overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-soft', className)}>
      <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <h3 className="font-display text-base font-bold text-navy-900">{title}</h3>
          {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      {children}
    </section>
  )
}

/** Small empty message inside a ListCard. */
export function ListEmpty({ icon, title, description }: { icon?: ReactNode; title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      {icon && <span className="mb-3 flex size-10 items-center justify-center rounded-xl bg-navy-50 text-navy-600 [&>svg]:size-5">{icon}</span>}
      <p className="text-sm font-semibold text-navy-900">{title}</p>
      {description && <p className="mt-0.5 max-w-xs text-xs text-slate-500">{description}</p>}
    </div>
  )
}

/** Skeleton rows for a ListCard. */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <ul className="divide-y divide-slate-100 motion-safe:animate-pulse" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-3 px-5 py-4">
          <span className="h-3.5 flex-1 rounded-full bg-slate-100" />
          <span className="h-5 w-20 rounded-full bg-slate-100" />
        </li>
      ))}
    </ul>
  )
}

/** Error banner with a retry button. */
export function ErrorPanel({ message, onRetry, retrying, className }: { message: string; onRetry?: () => void; retrying?: boolean; className?: string }) {
  return (
    <div role="alert" className={cx('flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50/70 px-5 py-4 sm:flex-row sm:items-center', className)}>
      <AlertCircle className="size-5 shrink-0 text-red-600" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-red-800">We could not load your dashboard numbers.</p>
        <p className="text-xs text-red-700">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-red-700 ring-1 ring-inset ring-red-200 transition hover:bg-red-100 disabled:opacity-60"
        >
          <RotateCw className={cx('size-4', retrying && 'motion-safe:animate-spin')} aria-hidden /> Try again
        </button>
      )}
    </div>
  )
}
