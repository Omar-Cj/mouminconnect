import { Link } from 'react-router'
import { ArrowRight, Banknote, Camera, ClipboardCheck, HandCoins, HardHat, Inbox } from 'lucide-react'
import {
  CHART_COLORS,
  ChartCard,
  ChartSkeleton,
  DashboardHeader,
  ErrorPanel,
  KpiCard,
  ListCard,
  ListEmpty,
  ListSkeleton,
  PipelineFunnel,
  TrendAreaChart,
  fmtCompactMoney,
  lastTwo,
} from '@/components/dashboard'
import { StatusBadge } from '@/components/ui/Badge'
import { PROJECT_TYPES } from '@/lib/constants'
import { fmtMoney, fmtRange, timeAgo } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import type { CompanyStats, Inquiry, InquiryStatus } from '@/lib/types'
import { useStats } from '@/lib/useStats'
import { useStore } from '@/store/store-context'

const DAY = 86_400_000
const COMPANY_STAGES: InquiryStatus[] = ['assigned', 'budget_proposed', 'approved', 'in_progress', 'completed']

function latestProgressAt(i: Inquiry): number | null {
  let t: number | null = null
  for (const p of i.progress) t = Math.max(t ?? 0, new Date(p.createdAt).getTime())
  return t
}

/** One-line project summary. Companies never see the customer, so only project facts are shown. */
function ProjectMeta({ i }: { i: Inquiry }) {
  return (
    <span className="block truncate text-xs text-slate-500">
      <span className="font-mono">{i.ref}</span> · {PROJECT_TYPES[i.projectType]?.label ?? i.projectType} · {i.city}
    </span>
  )
}

export default function CompanyDashboard() {
  useTitle('Overview')
  const { inquiries, loading: storeLoading } = useStore()
  const { stats, loading, refreshing, error, reload } = useStats<CompanyStats>()
  const s = stats?.role === 'company' ? stats : null
  const busy = loading || (!s && !error)
  const t = s?.totals
  const monthly = s?.monthly ?? []

  // eslint-disable-next-line react-hooks/purity -- relative ages only need render-time precision
  const now = Date.now()
  const awaiting = inquiries.filter((i) => i.status === 'assigned').sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
  const stale = inquiries
    .filter((i) => i.status === 'approved' || i.status === 'in_progress')
    .map((i) => ({ i, last: latestProgressAt(i) }))
    .filter(({ last }) => last === null || now - last > 7 * DAY)
    .sort((a, b) => (a.last ?? 0) - (b.last ?? 0))

  return (
    <>
      <DashboardHeader
        eyebrow="Company portal"
        title="Your projects at a glance"
        description="Projects MBC has sent you, the budgets you approved, and where each build stands."
      />

      {error && <ErrorPanel className="mb-6" message={error} onRetry={reload} retrying={refreshing} />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          loading={busy}
          label="Awaiting my decision"
          value={t?.awaitingDecision ?? 0}
          icon={<Inbox />}
          tone="amber"
          hint={t?.awaitingDecision ? 'Approve, adjust the budget or decline' : 'You are all caught up'}
        />
        <KpiCard
          loading={busy}
          label="Active projects"
          value={t?.active ?? 0}
          icon={<HardHat />}
          hint={t ? `${t.completed} completed` : undefined}
        />
        <KpiCard
          loading={busy}
          label="Approved value"
          value={fmtCompactMoney(t?.approvedValue ?? 0)}
          icon={<Banknote />}
          tone="gold"
          delta={lastTwo(monthly, (m) => m.approvedValue)}
          trend={monthly.map((m) => m.approvedValue)}
        />
        <KpiCard
          loading={busy}
          label="Commission due to MBC"
          value={fmtCompactMoney(t?.commissionDue ?? 0)}
          icon={<HandCoins />}
          tone="slate"
          hint={t ? `${fmtMoney(t.commissionPaid)} already paid` : undefined}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-12">
        <ChartCard className="xl:col-span-7" title="Projects per month" description="Projects sent to you and projects you approved, last 12 months.">
          {busy ? (
            <ChartSkeleton height={260} />
          ) : (
            <TrendAreaChart
              ariaLabel="Projects assigned and approved per month"
              data={monthly}
              series={[
                { key: 'assigned', label: 'Assigned to you', color: CHART_COLORS.navy },
                { key: 'approved', label: 'Approved', color: CHART_COLORS.gold },
              ]}
              emptyText="Projects appear here once MBC sends you one."
            />
          )}
        </ChartCard>

        <ChartCard className="xl:col-span-5" title="By stage" description="Where your projects are now. Click a stage to open the list.">
          {busy || !s ? (
            <ChartSkeleton height={200} />
          ) : (
            <PipelineFunnel byStatus={s.byStatus} stages={COMPANY_STAGES} showCancelled={false} hrefFor={(st) => `/company/inquiries?status=${st}`} />
          )}
        </ChartCard>

        <ListCard
          className="xl:col-span-6"
          title="Awaiting your decision"
          description={awaiting.length ? `${awaiting.length} ${awaiting.length === 1 ? 'project needs' : 'projects need'} a decision.` : undefined}
          action={
            <Link to="/company/inquiries?status=assigned" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-800 hover:text-gold-600">
              View all <ArrowRight className="size-4" />
            </Link>
          }
        >
          {storeLoading ? (
            <ListSkeleton rows={3} />
          ) : awaiting.length === 0 ? (
            <ListEmpty icon={<ClipboardCheck />} title="No decisions waiting" description="When MBC sends you a new project it will appear here." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {awaiting.map((i) => (
                <li key={i.id}>
                  <Link to={`/company/inquiries/${i.id}`} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-navy-50/40">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-navy-900">{i.title}</span>
                      <ProjectMeta i={i} />
                    </span>
                    <span className="hidden text-right sm:block">
                      <span className="block text-xs font-semibold tabular-nums text-navy-900">{fmtRange(i.budgetMin, i.budgetMax)}</span>
                      <span className="block text-xs text-slate-500">sent {timeAgo(i.updatedAt)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </ListCard>

        <ListCard
          className="xl:col-span-6"
          title="Progress updates due"
          description="Active projects with no update in the last 7 days."
          action={
            <Link to="/company/inquiries?status=in_progress" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-800 hover:text-gold-600">
              Active <ArrowRight className="size-4" />
            </Link>
          }
        >
          {storeLoading ? (
            <ListSkeleton rows={3} />
          ) : stale.length === 0 ? (
            <ListEmpty icon={<Camera />} title="All updates are current" description="Post photos and notes at least weekly so the client can follow the build." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {stale.map(({ i, last }) => (
                <li key={i.id}>
                  <Link to={`/company/inquiries/${i.id}`} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-navy-50/40">
                    <Camera className="size-4 shrink-0 text-gold-600" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-navy-900">{i.title}</span>
                      <span className="block text-xs text-slate-500">{last === null ? 'No progress posted yet' : `Last update ${timeAgo(new Date(last).toISOString())}`}</span>
                    </span>
                    <StatusBadge status={i.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </ListCard>
      </div>
    </>
  )
}
