import type { ReactNode } from 'react'

export interface TooltipEntry {
  name?: string | number
  value?: unknown
  color?: string
  fill?: string
  stroke?: string
  dataKey?: unknown
  payload?: unknown
}

export interface ChartTooltipProps {
  active?: boolean
  payload?: ReadonlyArray<TooltipEntry>
  label?: ReactNode
  valueFormatter?: (v: number) => string
  labelFormatter?: (label: string) => ReactNode
  /** Adds a "Total" row summing every entry. */
  showTotal?: boolean
  /** Extra line under the rows (e.g. share of total). */
  footer?: (payload: ReadonlyArray<TooltipEntry>) => ReactNode
}

/**
 * Consistent tooltip for every Recharts chart. Pass as
 * `<Tooltip content={(p) => <ChartTooltip active={p.active} payload={p.payload} label={p.label} valueFormatter={fmtMoney} />} />`
 * (pick the fields; spreading the Recharts props clashes with labelFormatter).
 */
export function ChartTooltip({ active, payload, label, valueFormatter = (v) => v.toLocaleString('en-US'), labelFormatter, showTotal, footer }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const total = payload.reduce((s, p) => s + (typeof p.value === 'number' ? p.value : 0), 0)
  const heading = typeof label === 'string' || typeof label === 'number' ? (labelFormatter ? labelFormatter(String(label)) : String(label)) : null
  return (
    <div className="min-w-40 rounded-xl border border-slate-200 bg-white/95 px-3 py-2.5 text-xs shadow-lift backdrop-blur-sm">
      {heading && <p className="mb-1.5 font-semibold text-navy-900">{heading}</p>}
      <ul className="space-y-1">
        {payload.map((p, i) => (
          <li key={`${String(p.dataKey ?? p.name)}-${i}`} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: p.color ?? p.fill ?? p.stroke }} />
              {p.name}
            </span>
            <span className="font-semibold tabular-nums text-navy-900">{typeof p.value === 'number' ? valueFormatter(p.value) : String(p.value ?? '')}</span>
          </li>
        ))}
      </ul>
      {showTotal && payload.length > 1 && (
        <p className="mt-1.5 flex justify-between gap-4 border-t border-slate-100 pt-1.5">
          <span className="text-slate-500">Total</span>
          <span className="font-semibold tabular-nums text-navy-900">{valueFormatter(total)}</span>
        </p>
      )}
      {footer && <div className="mt-1.5 text-slate-500">{footer(payload)}</div>}
    </div>
  )
}
