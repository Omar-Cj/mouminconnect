import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fmtMoney } from '@/lib/format'
import { ChartEmpty, ChartLegend, SrTable } from './ChartCard'
import { ChartTooltip } from './ChartTooltip'
import { C, fmtCompactMoney, monthLabel, usePrefersReducedMotion } from './theme'

export interface CommissionPoint {
  month: string
  customerCommission: number
  companyCommission: number
}

/** Stacked monthly commission: customer side (navy) + company side (gold). */
export function CommissionBarChart({ data, height = 260 }: { data: CommissionPoint[]; height?: number }) {
  const reduced = usePrefersReducedMotion()
  const isEmpty = data.every((d) => !d.customerCommission && !d.companyCommission)
  if (isEmpty) return <ChartEmpty height={height} description="Commission shows up once a budget is approved." />

  const totalCustomer = data.reduce((n, d) => n + d.customerCommission, 0)
  const totalCompany = data.reduce((n, d) => n + d.companyCommission, 0)
  const summary = `Commission per month, ${monthLabel(data[0]!.month, true)} to ${monthLabel(data[data.length - 1]!.month, true)}. From customers ${fmtMoney(totalCustomer)}, from companies ${fmtMoney(totalCompany)}, ${fmtMoney(totalCustomer + totalCompany)} in total.`

  return (
    <div>
      <ChartLegend
        className="mb-3"
        items={[
          { label: 'From customers', color: C.navy, value: fmtCompactMoney(totalCustomer) },
          { label: 'From companies', color: C.gold, value: fmtCompactMoney(totalCompany) },
        ]}
      />
      <div role="img" aria-label={summary} style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -4 }} accessibilityLayer={false}>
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
            <YAxis tickFormatter={(v: number) => fmtCompactMoney(v)} tick={{ fill: C.muted, fontSize: 12 }} tickLine={false} axisLine={false} width={56} />
            <Tooltip
              cursor={{ fill: 'rgba(15, 43, 91, 0.04)' }}
              content={(p) => <ChartTooltip active={p.active} payload={p.payload} label={p.label} valueFormatter={fmtMoney} labelFormatter={(m) => monthLabel(m, true)} showTotal />}
            />
            <Bar
              dataKey="customerCommission"
              name="From customers"
              stackId="c"
              fill={C.navy}
              stroke={C.surface}
              strokeWidth={2}
              maxBarSize={24}
              isAnimationActive={!reduced}
            />
            <Bar
              dataKey="companyCommission"
              name="From companies"
              stackId="c"
              fill={C.gold}
              stroke={C.surface}
              strokeWidth={2}
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              isAnimationActive={!reduced}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <SrTable
        caption="Commission per month"
        columns={['Month', 'From customers', 'From companies', 'Total']}
        rows={data.map((d) => [monthLabel(d.month, true), fmtMoney(d.customerCommission), fmtMoney(d.companyCommission), fmtMoney(d.customerCommission + d.companyCommission)])}
      />
    </div>
  )
}
