import { Link } from 'react-router'
import { AlertTriangle, ArrowRight, BadgeCheck, Banknote, ClipboardList, Clock3, HandCoins, Inbox, Wallet } from 'lucide-react'
import {
  ChartCard,
  ChartSkeleton,
  CommissionBarChart,
  DashboardHeader,
  ErrorPanel,
  KindDonut,
  KpiCard,
  ListCard,
  ListEmpty,
  ListSkeleton,
  PipelineFunnel,
  ProjectTypeDonut,
  TrendAreaChart,
  CHART_COLORS,
  fmtCompactMoney,
  lastTwo,
} from '@/components/dashboard'
import { StatusBadge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { InquiryIcon } from '@/components/ui/ProjectTypeIcon'
import { isDirect, typeLabel } from '@/lib/inquiry'
import { fmtMoney, timeAgo } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import type { AdminStats, Inquiry } from '@/lib/types'
import { useStats } from '@/lib/useStats'
import { useStore } from '@/store/store-context'

const DAY = 86_400_000
const STATUS_CHANGES = new Set(['created', 'status', 'assigned', 'decision', 'budget', 'cancelled'])

/** When the inquiry entered its current state (latest workflow activity, else creation). */
function enteredAt(i: Inquiry): number {
  let t = new Date(i.createdAt).getTime()
  for (const a of i.activity) if (STATUS_CHANGES.has(a.type)) t = Math.max(t, new Date(a.at).getTime())
  return t
}

function attention(i: Inquiry, now: number): string | null {
  const age = now - enteredAt(i)
  // Land and rent are handled by the MBC team directly: no company, budget or progress rules.
  if (isDirect(i)) {
    if (i.status === 'submitted') return age > DAY ? 'Waiting for review for more than a day' : null
    if (i.status === 'under_review') return age > 3 * DAY ? 'Under review for more than 3 days: reply to the customer' : null
    return null
  }
  switch (i.status) {
    case 'submitted':
      return age > DAY ? 'Waiting for review for more than a day' : null
    case 'under_review':
      return age > 3 * DAY && !i.assignments.some((a) => a.outcome === 'pending') ? 'Under review for more than 3 days without a company' : null
    case 'assigned': {
      const pending = i.assignments.find((a) => a.outcome === 'pending')
      const since = pending ? new Date(pending.createdAt).getTime() : enteredAt(i)
      return now - since > 3 * DAY ? 'Company has not decided for more than 3 days' : null
    }
    case 'budget_proposed':
      return age > 3 * DAY ? 'Budget offer waiting on the customer for more than 3 days' : null
    case 'approved': {
      const since = i.approvedAt ? new Date(i.approvedAt).getTime() : enteredAt(i)
      return now - since > 7 * DAY && i.progress.length === 0 ? 'Approved over a week ago, no progress posted yet' : null
    }
    default:
      return null
  }
}

export default function AdminDashboard() {
  useTitle('Overview')
  const { inquiries, loading: storeLoading } = useStore()
  const { stats, loading, refreshing, error, reload } = useStats<AdminStats>()
  const s = stats?.role === 'admin' ? stats : null
  const busy = loading || (!s && !error)

  // eslint-disable-next-line react-hooks/purity -- relative ages only need render-time precision
  const now = Date.now()
  const needs = inquiries
    .map((i) => ({ i, why: attention(i, now) }))
    .filter((x): x is { i: Inquiry; why: string } => x.why !== null)
    .sort((a, b) => enteredAt(a.i) - enteredAt(b.i))
  const recent = [...inquiries].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)
  const feed = inquiries
    .flatMap((i) => i.activity.map((a) => ({ a, i })))
    .sort((x, y) => y.a.at.localeCompare(x.a.at))
    .slice(0, 8)

  const monthly = s?.monthly ?? []
  const t = s?.totals
  const commission = (m: (typeof monthly)[number]) => m.customerCommission + m.companyCommission

  return (
    <>
      <DashboardHeader
        eyebrow="Admin overview"
        title="Good day. Here is where things stand."
        description={t ? `${t.customers} registered customers · ${t.activeCompanies} of ${t.companies} companies active` : 'Inquiries, budgets and commission across Mumin Build Connect.'}
        actions={
          <ButtonLink to="/admin/inquiries?status=submitted" variant="gold">
            <Inbox className="size-4" /> Review new inquiries
          </ButtonLink>
        }
      />

      {error && <ErrorPanel className="mb-6" message={error} onRetry={reload} retrying={refreshing} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          loading={busy}
          label="Total inquiries"
          value={(t?.inquiries ?? 0).toLocaleString('en-US')}
          icon={<ClipboardList />}
          delta={lastTwo(monthly, (m) => m.inquiries)}
          trend={monthly.map((m) => m.inquiries)}
          hint={t ? `${t.completed} completed` : undefined}
        />
        <KpiCard
          loading={busy}
          label="Awaiting action"
          value={(t?.awaitingAction ?? 0).toLocaleString('en-US')}
          icon={<Clock3 />}
          tone="amber"
          hint={t && t.awaitingAction === 0 ? 'Nothing waiting' : 'New, in review, or waiting on a decision'}
        />
        <KpiCard
          loading={busy}
          label="Approved value"
          value={fmtCompactMoney(t?.approvedValue ?? 0)}
          icon={<Banknote />}
          tone="gold"
          delta={lastTwo(monthly, (m) => m.approvedValue)}
          trend={monthly.map((m) => m.approvedValue)}
          hint={t ? `${t.inProgress} in progress` : undefined}
        />
        <KpiCard
          loading={busy}
          label="Commission earned"
          value={fmtCompactMoney(t?.commissionEarned ?? 0)}
          icon={<HandCoins />}
          tone="green"
          delta={lastTwo(monthly, commission)}
          trend={monthly.map(commission)}
          hint={t ? `${fmtCompactMoney(t.commissionCollected)} collected · ${fmtCompactMoney(t.commissionOutstanding)} outstanding` : undefined}
        />
        <KpiCard
          loading={busy}
          label="Commission outstanding"
          value={fmtCompactMoney(t?.commissionOutstanding ?? 0)}
          icon={<Wallet />}
          tone="slate"
          hint={t && t.commissionEarned > 0 ? `${Math.round((t.commissionOutstanding / t.commissionEarned) * 100)}% of earned still to collect` : 'Nothing to collect yet'}
        />
        <KpiCard
          loading={busy}
          label="Registration fees"
          value={fmtCompactMoney(t?.registrationFees ?? 0)}
          icon={<BadgeCheck />}
          tone={t && t.registrationFeesToConfirm > 0 ? 'amber' : 'green'}
          hint={
            t
              ? `${t.registrationFeesPaid} paid · ${t.registrationFeesToConfirm} to confirm · ${t.registrationFeesUnpaid} not paid yet`
              : undefined
          }
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-12">
        <ChartCard className="xl:col-span-7" title="Inquiries per month" description="New inquiries and approved budgets, last 12 months.">
          {busy ? (
            <ChartSkeleton height={260} />
          ) : (
            <TrendAreaChart
              ariaLabel="Inquiries per month"
              data={monthly}
              series={[
                { key: 'inquiries', label: 'New inquiries', color: CHART_COLORS.navy },
                { key: 'approved', label: 'Approved', color: CHART_COLORS.gold },
              ]}
            />
          )}
        </ChartCard>

        <ChartCard className="xl:col-span-5" title="Commission per month" description="Construction commission from customers and companies, plus land and rent service fees.">
          {busy ? <ChartSkeleton height={260} /> : <CommissionBarChart data={monthly} />}
        </ChartCard>

        <ChartCard
          className="xl:col-span-7"
          title="Pipeline"
          description="Inquiries at each stage. Click a stage to open the list."
          action={
            <Link to="/admin/inquiries" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-800 hover:text-gold-600">
              All <ArrowRight className="size-4" />
            </Link>
          }
        >
          {busy || !s ? <ChartSkeleton height={260} /> : <PipelineFunnel byStatus={s.byStatus} hrefFor={(st) => `/admin/inquiries?status=${st}`} />}
        </ChartCard>

        <ChartCard
          className="xl:col-span-5"
          title="Request kinds"
          description="Construction, land and rent requests."
          action={
            <Link to="/admin/inquiries" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-800 hover:text-gold-600">
              All <ArrowRight className="size-4" />
            </Link>
          }
        >
          {busy || !s ? <ChartSkeleton height={220} /> : <KindDonut data={s.byKind} />}
        </ChartCard>

        <div className="space-y-6 xl:col-span-7">
          <ListCard
            title="Needs attention"
            description={
              storeLoading ? 'Checking…' : needs.length ? `${needs.length} ${needs.length === 1 ? 'inquiry is' : 'inquiries are'} overdue.` : 'Nothing is overdue right now.'
            }
          >
            {storeLoading ? (
              <ListSkeleton rows={3} />
            ) : (
              needs.length > 0 && (
                <ul className="divide-y divide-slate-100">
                  {needs.map(({ i, why }) => (
                    <li key={i.id}>
                      <Link to={`/admin/inquiries/${i.id}`} className="flex items-start gap-3 px-5 py-3.5 transition hover:bg-navy-50/40">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-navy-900">
                            <span className="font-mono text-xs text-slate-500">{i.ref}</span> · {i.title}
                          </span>
                          <span className="block text-xs text-slate-500">{why}</span>
                        </span>
                        <StatusBadge status={i.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )
            )}
          </ListCard>

          <ListCard
            title="Recent inquiries"
            action={
              <Link to="/admin/inquiries" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-800 hover:text-gold-600">
                View all <ArrowRight className="size-4" />
              </Link>
            }
          >
            {storeLoading ? (
              <ListSkeleton />
            ) : recent.length === 0 ? (
              <ListEmpty icon={<Inbox />} title="No inquiries yet" description="New customer inquiries will show up here." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {recent.map((i) => (
                  <li key={i.id}>
                    <Link to={`/admin/inquiries/${i.id}`} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-navy-50/40">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-700" aria-hidden>
                        <InquiryIcon inquiry={i} className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-navy-900">{i.title}</span>
                        <span className="block truncate text-xs text-slate-500">
                          {i.customer?.name ?? 'Unknown customer'} · {typeLabel(i)} · {i.city}
                          {i.approvedBudget ? ` · ${fmtMoney(i.approvedBudget)}` : ''}
                        </span>
                      </span>
                      <StatusBadge status={i.status} />
                      <span className="hidden w-20 text-right text-xs text-slate-500 sm:block">{timeAgo(i.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </ListCard>
        </div>

        <div className="space-y-6 xl:col-span-5 xl:self-start">
          <ChartCard title="Project types" description="Construction requests only: what customers want to build.">
            {busy || !s ? <ChartSkeleton height={220} /> : <ProjectTypeDonut data={s.byProjectType} />}
          </ChartCard>

          <ListCard title="Latest activity">
            {storeLoading ? (
              <ListSkeleton rows={6} />
            ) : feed.length === 0 ? (
              <ListEmpty title="No activity yet" />
            ) : (
              <ul className="divide-y divide-slate-100">
                {feed.map(({ a, i }) => (
                  <li key={a.id} className="px-5 py-3">
                    <p className="text-sm text-slate-800">{a.text}</p>
                    {a.detail && <p className="mt-0.5 text-xs text-slate-600">{a.detail}</p>}
                    <p className="mt-0.5 text-xs text-slate-500">
                      <Link to={`/admin/inquiries/${i.id}`} className="font-mono font-semibold text-navy-700 hover:underline">
                        {i.ref}
                      </Link>{' '}
                      · {a.byName} · {timeAgo(a.at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </ListCard>
        </div>
      </div>
    </>
  )
}
