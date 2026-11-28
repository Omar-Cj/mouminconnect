import type { ReactNode } from 'react'
import { BarChart3 } from 'lucide-react'
import { cx } from '@/lib/format'

/** Card shell shared by every chart: title, optional description and action, consistent padding. */
export function ChartCard({
  title,
  description,
  action,
  footer,
  className,
  children,
}: {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  footer?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section className={cx('flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-soft', className)}>
      <header className="flex items-start justify-between gap-4 px-5 pt-5">
        <div className="min-w-0">
          <h3 className="font-display text-base font-bold text-navy-900">{title}</h3>
          {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      <div className="flex-1 px-5 pt-4 pb-5">{children}</div>
      {footer && <footer className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">{footer}</footer>}
    </section>
  )
}

/** Shown inside a chart area when every value is zero. */
export function ChartEmpty({ height = 240, title = 'No data yet', description }: { height?: number; title?: string; description?: string }) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-6 text-center"
      style={{ height }}
    >
      <span className="flex size-10 items-center justify-center rounded-xl bg-white text-navy-500 shadow-soft">
        <BarChart3 className="size-5" aria-hidden />
      </span>
      <p className="mt-3 text-sm font-semibold text-navy-900">{title}</p>
      {description && <p className="mt-0.5 max-w-xs text-xs text-slate-500">{description}</p>}
    </div>
  )
}

/** Placeholder while chart data loads. */
export function ChartSkeleton({ height = 240 }: { height?: number }) {
  return (
    <div className="flex items-end gap-2 motion-safe:animate-pulse" style={{ height }} aria-hidden>
      {[40, 65, 50, 80, 55, 70, 45, 90, 60, 75, 50, 85].map((h, i) => (
        <span key={i} className="flex-1 rounded-t-md bg-slate-100" style={{ height: `${h}%` }} />
      ))}
    </div>
  )
}

/** Visually hidden data table, so the numbers behind a chart are available to screen readers. */
export function SrTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: Array<Array<string | number>> }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c} scope="col">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((v, j) => (j === 0 ? <th key={j} scope="row">{v}</th> : <td key={j}>{v}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Legend row: a coloured key beside text-coloured labels (text never wears the series colour). */
export function ChartLegend({ items, className }: { items: Array<{ label: string; color: string; value?: ReactNode; shape?: 'dot' | 'line' }>; className?: string }) {
  return (
    <ul className={cx('flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600', className)}>
      {items.map((it) => (
        <li key={it.label} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className={it.shape === 'line' ? 'h-0.5 w-3.5 rounded-full' : 'size-2.5 rounded-[3px]'}
            style={{ backgroundColor: it.color }}
          />
          <span>{it.label}</span>
          {it.value !== undefined && <span className="font-semibold tabular-nums text-navy-900">{it.value}</span>}
        </li>
      ))}
    </ul>
  )
}
