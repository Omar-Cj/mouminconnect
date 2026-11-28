import { Link, useNavigate } from 'react-router'
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { STATUS } from '@/lib/constants'
import type { InquiryStatus } from '@/lib/types'
import { ChartEmpty } from './ChartCard'
import { ChartTooltip } from './ChartTooltip'
import { C, WORKFLOW, usePrefersReducedMotion } from './theme'

export interface PipelineFunnelProps {
  byStatus: Partial<Record<InquiryStatus, number>>
  /** Where clicking a stage goes, e.g. (s) => `/admin/inquiries?status=${s}`. Omit for a static chart. */
  hrefFor?: (status: InquiryStatus) => string
  /** Include the cancelled row at the bottom. Default true. */
  showCancelled?: boolean
  /** Stages to show (workflow order). Default: the full workflow. */
  stages?: InquiryStatus[]
}

const ROW = 34

/** Horizontal bars per status in workflow order; each bar links to the filtered list. */
export function PipelineFunnel({ byStatus, hrefFor, showCancelled = true, stages = WORKFLOW }: PipelineFunnelProps) {
  const reduced = usePrefersReducedMotion()
  const navigate = useNavigate()
  const order = showCancelled ? [...stages, 'cancelled' as const] : stages
  const rows = order.map((s) => ({ status: s, label: STATUS[s]?.label ?? s, count: byStatus[s] ?? 0 }))
  const total = rows.reduce((n, r) => n + r.count, 0)
  const height = rows.length * ROW + 8
  if (total === 0) return <ChartEmpty height={Math.min(height, 260)} description="Each stage of the workflow fills up as inquiries move through it." />

  const summary = `Inquiries by stage, ${total} in total: ${rows.map((r) => `${r.label} ${r.count}`).join(', ')}.`
  const go = (i: number) => {
    const r = rows[i]
    if (r && hrefFor) navigate(hrefFor(r.status))
  }

  return (
    <div>
      <div role="img" aria-label={summary} style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 36, bottom: 4, left: 0 }} barCategoryGap={8} accessibilityLayer={false}>
            <XAxis type="number" hide allowDecimals={false} domain={[0, 'dataMax']} />
            <YAxis
              type="category"
              dataKey="label"
              width={128}
              tickLine={false}
              axisLine={false}
              tick={{ fill: '#475569', fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: 'rgba(15, 43, 91, 0.04)' }}
              content={(p) => (
                <ChartTooltip
                  active={p.active}
                  payload={p.payload}
                  label={p.label}
                  footer={(payload) => {
                    const v = typeof payload[0]?.value === 'number' ? payload[0].value : 0
                    return `${Math.round((v / total) * 100)}% of all inquiries${hrefFor ? ' · click to open' : ''}`
                  }}
                />
              )}
            />
            <Bar
              dataKey="count"
              name="Inquiries"
              barSize={18}
              radius={[0, 4, 4, 0]}
              background={{ fill: '#f1f5f9', radius: 4 }}
              isAnimationActive={!reduced}
              onClick={(_, i) => go(i)}
              style={hrefFor ? { cursor: 'pointer' } : undefined}
            >
              {rows.map((r) => (
                <Cell key={r.status} fill={r.status === 'cancelled' ? C.cancelled : r.status === 'completed' ? C.gold : C.navy} />
              ))}
              <LabelList dataKey="count" position="right" fill={C.navyDeep} fontSize={12} fontWeight={600} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {hrefFor && (
        <ul className="mt-1 flex flex-wrap gap-1">
          {rows.map((r) => (
            <li key={r.status}>
              <Link
                to={hrefFor(r.status)}
                className="sr-only rounded-md px-2 py-1 text-xs font-semibold text-navy-800 ring-1 ring-navy-200 focus:not-sr-only focus:outline-none focus:ring-2 focus:ring-navy-500"
              >
                {r.label}: {r.count}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
