import { useId } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartEmpty, ChartLegend, SrTable } from './ChartCard'
import { ChartTooltip } from './ChartTooltip'
import { C, fmtCompact, monthLabel, usePrefersReducedMotion } from './theme'

export interface TrendSeries<K extends string> {
  key: K
  label: string
  color: string
}

export interface TrendAreaChartProps<K extends string> {
  /** One row per month ("2026-06"), oldest first. */
  data: Array<{ month: string } & Record<K, number>>
  series: TrendSeries<K>[]
  /** Short description for screen readers, e.g. "Inquiries per month". */
  ariaLabel: string
  height?: number
  valueFormatter?: (v: number) => string
  emptyText?: string
}

/** Area chart of one or more monthly series on a single axis. */
export function TrendAreaChart<K extends string>({
  data,
  series,
  ariaLabel,
  height = 260,
  valueFormatter = (v) => v.toLocaleString('en-US'),
  emptyText = 'Numbers appear here once inquiries come in.',
}: TrendAreaChartProps<K>) {
  const uid = useId().replace(/:/g, '')
  const reduced = usePrefersReducedMotion()
  const isEmpty = data.every((d) => series.every((s) => !d[s.key]))
  if (isEmpty) return <ChartEmpty height={height} description={emptyText} />

  const last = data[data.length - 1]
  const summary = `${ariaLabel}, ${monthLabel(data[0]!.month, true)} to ${monthLabel(last!.month, true)}. ${series
    .map((s) => `${s.label}: ${valueFormatter(data.reduce((n, d) => n + d[s.key], 0))} in total, ${valueFormatter(last![s.key])} in the latest month`)
    .join('; ')}.`

  return (
    <div>
      {series.length > 1 && <ChartLegend className="mb-3" items={series.map((s) => ({ label: s.label, color: s.color, shape: 'line' }))} />}
      <div role="img" aria-label={summary} style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} accessibilityLayer={false}>
            <defs>
              {series.map((s) => (
                <linearGradient key={s.key} id={`${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.16} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid stroke={C.grid} vertical={false} />
            <XAxis
              dataKey="month"
              tickFormatter={(m: string) => monthLabel(m)}
              tick={{ fill: C.muted, fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: C.axis }}
              interval="preserveStartEnd"
              minTickGap={12}
            />
            <YAxis
              allowDecimals={false}
              tickFormatter={(v: number) => fmtCompact(v)}
              tick={{ fill: C.muted, fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              width={48}
            />
            <Tooltip
              cursor={{ stroke: C.axis, strokeWidth: 1 }}
              content={(p) => <ChartTooltip active={p.active} payload={p.payload} label={p.label} valueFormatter={valueFormatter} labelFormatter={(m) => monthLabel(m, true)} />}
            />
            {series.map((s) => (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill={`url(#${uid}-${s.key})`}
                dot={false}
                activeDot={{ r: 4.5, fill: s.color, stroke: C.surface, strokeWidth: 2 }}
                isAnimationActive={!reduced}
                animationDuration={700}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <SrTable
        caption={ariaLabel}
        columns={['Month', ...series.map((s) => s.label)]}
        rows={data.map((d) => [monthLabel(d.month, true), ...series.map((s) => valueFormatter(d[s.key]))])}
      />
    </div>
  )
}
