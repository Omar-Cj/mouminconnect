import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { PROJECT_TYPES } from '@/lib/constants'
import type { ProjectType } from '@/lib/types'
import { ChartEmpty, SrTable } from './ChartCard'
import { ChartTooltip } from './ChartTooltip'
import { PROJECT_TYPE_COLOR, usePrefersReducedMotion } from './theme'

const ORDER = Object.keys(PROJECT_TYPE_COLOR) as ProjectType[]

/** Share of inquiries by project type, total in the centre, legend with counts and shares. */
export function ProjectTypeDonut({ data, height = 220 }: { data: Array<{ projectType: ProjectType; count: number }>; height?: number }) {
  const reduced = usePrefersReducedMotion()
  const counts = new Map(data.map((d) => [d.projectType, d.count]))
  const rows = ORDER.map((t) => ({ type: t, label: PROJECT_TYPES[t]?.label ?? t, count: counts.get(t) ?? 0, color: PROJECT_TYPE_COLOR[t] }))
  const total = rows.reduce((n, r) => n + r.count, 0)
  if (total === 0) return <ChartEmpty height={height} description="Project types appear once inquiries come in." />

  const pct = (n: number) => `${Math.round((n / total) * 100)}%`
  const summary = `Inquiries by project type, ${total} in total: ${rows.map((r) => `${r.label} ${r.count} (${pct(r.count)})`).join(', ')}.`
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
                <Cell key={r.type} fill={r.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
          <span className="font-display text-3xl font-extrabold text-navy-900">{total}</span>
          <span className="text-xs text-slate-500">inquiries</span>
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-2 text-sm" aria-hidden>
        {rows.map((r) => (
          <li key={r.type} className="flex items-center gap-2.5">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: r.color }} />
            <span className="min-w-0 flex-1 truncate text-slate-600">{r.label}</span>
            <span className="font-semibold tabular-nums text-navy-900">{r.count}</span>
            <span className="w-10 text-right text-xs tabular-nums text-slate-400">{pct(r.count)}</span>
          </li>
        ))}
      </ul>
      <SrTable caption="Inquiries by project type" columns={['Project type', 'Inquiries', 'Share']} rows={rows.map((r) => [r.label, r.count, pct(r.count)])} />
    </div>
  )
}
