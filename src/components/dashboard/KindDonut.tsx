import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { REQUEST_KINDS, REQUEST_KIND_LIST } from '@/lib/constants'
import type { RequestKind } from '@/lib/types'
import { ChartEmpty, SrTable } from './ChartCard'
import { ChartTooltip } from './ChartTooltip'
import { KIND_COLOR, usePrefersReducedMotion } from './theme'

/** Share of requests by kind (construction / land / rent), total in the centre, legend with counts and shares. */
export function KindDonut({ data, height = 220 }: { data: Array<{ kind: RequestKind; count: number }>; height?: number }) {
  const reduced = usePrefersReducedMotion()
  const counts = new Map(data.map((d) => [d.kind, d.count]))
  const rows = REQUEST_KIND_LIST.map((k) => ({ kind: k, label: REQUEST_KINDS[k].short, count: counts.get(k) ?? 0, color: KIND_COLOR[k] }))
  const total = rows.reduce((n, r) => n + r.count, 0)
  if (total === 0) return <ChartEmpty height={height} description="Request kinds appear once requests come in." />

  const pct = (n: number) => `${Math.round((n / total) * 100)}%`
  const summary = `Requests by kind, ${total} in total: ${rows.map((r) => `${r.label} ${r.count} (${pct(r.count)})`).join(', ')}.`
  const visible = rows.filter((r) => r.count > 0)

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row xl:flex-col 2xl:flex-row">
      <div role="img" aria-label={summary} className="relative w-full max-w-[220px] shrink-0" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer={false}>
            <Tooltip
              content={(p) => <ChartTooltip active={p.active} payload={p.payload} label={p.label} valueFormatter={(v) => `${v} (${pct(v)})`} />}
            />
            <Pie
              data={visible}
              dataKey="count"
              nameKey="label"
              innerRadius="68%"
              outerRadius="100%"
              paddingAngle={visible.length > 1 ? 2 : 0}
              cornerRadius={4}
              stroke="none"
              startAngle={90}
              endAngle={-270}
              isAnimationActive={!reduced}
            >
              {visible.map((r) => (
                <Cell key={r.kind} fill={r.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
          <span className="font-display text-3xl font-extrabold text-navy-900">{total}</span>
          <span className="text-xs text-slate-500">requests</span>
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-2 text-sm" aria-hidden>
        {rows.map((r) => (
          <li key={r.kind} className="flex items-center gap-2.5">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: r.color }} />
            <span className="min-w-0 flex-1 truncate text-slate-600">{r.label}</span>
            <span className="font-semibold tabular-nums text-navy-900">{r.count}</span>
            <span className="w-10 text-right text-xs tabular-nums text-slate-400">{pct(r.count)}</span>
          </li>
        ))}
      </ul>
      <SrTable caption="Requests by kind" columns={['Kind', 'Requests', 'Share']} rows={rows.map((r) => [r.label, r.count, pct(r.count)])} />
    </div>
  )
}
