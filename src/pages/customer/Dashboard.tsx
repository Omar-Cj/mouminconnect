import { Link } from 'react-router'
import { ArrowRight, Banknote, ClipboardList, FilePlus2, FolderOpen, HandCoins, Inbox, PlayCircle, Sparkles } from 'lucide-react'
import { DashboardHeader, ErrorPanel, KpiCard, ListSkeleton } from '@/components/dashboard'
import { StatusBadge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { COMMISSION_RATE, PROJECT_TYPES, STATUS, STATUS_LIST } from '@/lib/constants'
import { cx, fmtMoney, fmtRange, timeAgo } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import type { CustomerStats, Inquiry } from '@/lib/types'
import { useStats } from '@/lib/useStats'
import { useStore } from '@/store/store-context'

const MAX_STEP = Math.max(1, ...STATUS_LIST.filter((s) => s !== 'cancelled').map((s) => STATUS[s]?.step ?? 0))

function progressPct(i: Inquiry): number {
  if (i.status === 'completed') return 100
  if (i.status === 'cancelled') return 0
  return Math.round(((STATUS[i.status]?.step ?? 0) / MAX_STEP) * 100)
}

/** Inquiry card for the customer. Never shows company identity (the API does not send it). */
function CustomerInquiryCard({ i }: { i: Inquiry }) {
  const latest = [...i.progress].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  const media = latest?.media[0]
  const pct = progressPct(i)
  const offer = i.status === 'budget_proposed'
  return (
    <Link
      to={`/app/inquiries/${i.id}`}
      className={cx(
        'group flex flex-col rounded-2xl border bg-white p-5 shadow-soft transition duration-300 motion-safe:hover:-translate-y-0.5 hover:shadow-lift',
        offer ? 'border-gold-300 ring-2 ring-gold-200' : 'border-slate-200/80',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-xs text-slate-500">{i.ref}</p>
          <h3 className="mt-0.5 truncate font-display text-base font-bold text-navy-900 group-hover:text-navy-700">{i.title}</h3>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {PROJECT_TYPES[i.projectType]?.label ?? i.projectType} · {i.city}
          </p>
        </div>
        <StatusBadge status={i.status} />
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">{i.status === 'cancelled' ? 'Cancelled' : 'Progress'}</span>
          <span className="font-semibold tabular-nums text-navy-900">{i.status === 'cancelled' ? '—' : `${pct}%`}</span>
        </div>
        <div
          className="mt-1.5 h-2 overflow-hidden rounded-full bg-navy-50"
          role="progressbar"
          aria-label={`${i.title} progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-valuetext={STATUS[i.status]?.label}
        >
          <div
            className={cx('h-full rounded-full transition-[width] duration-700 motion-reduce:transition-none', i.status === 'completed' ? 'bg-gold-500' : i.status === 'cancelled' ? 'bg-slate-300' : 'bg-navy-600')}
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-2 line-clamp-2 text-xs text-slate-500">{STATUS[i.status]?.customerHint}</p>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
        <div>
          <dt className="text-slate-500">{i.approvedBudget ? 'Approved budget' : offer && i.proposedBudget ? 'Offer' : 'Your budget'}</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-navy-900">
            {i.approvedBudget ? fmtMoney(i.approvedBudget) : offer && i.proposedBudget ? fmtMoney(i.proposedBudget) : fmtRange(i.budgetMin, i.budgetMax)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Updated</dt>
          <dd className="mt-0.5 font-semibold text-navy-900">{timeAgo(i.updatedAt)}</dd>
        </div>
      </dl>

      {latest && (
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-slate-50 p-2.5">
          {media ? (
            media.kind === 'image' ? (
              <img src={media.url} alt="" loading="lazy" className="size-12 shrink-0 rounded-lg object-cover" />
            ) : (
              <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-navy-800 text-white">
                <PlayCircle className="size-5" aria-hidden />
              </span>
            )
          ) : null}
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-navy-900">{latest.title}</p>
            <p className="truncate text-xs text-slate-500">
              {latest.note || 'New progress update'} · {timeAgo(latest.createdAt)}
            </p>
          </div>
        </div>
      )}
    </Link>
  )
}

export default function CustomerDashboard() {
  useTitle('My inquiries')
  const { user, inquiries, loading: storeLoading } = useStore()
  const { stats, loading, refreshing, error, reload } = useStats<CustomerStats>()
  const s = stats?.role === 'customer' ? stats : null
  const busy = loading || (!s && !error)
  const t = s?.totals

  const mine = [...inquiries].sort((a, b) => {
    // Offers waiting on the customer first, then most recently updated.
    const pa = a.status === 'budget_proposed' ? 0 : 1
    const pb = b.status === 'budget_proposed' ? 0 : 1
    return pa - pb || b.updatedAt.localeCompare(a.updatedAt)
  })
  const offers = mine.filter((i) => i.status === 'budget_proposed')
  const firstName = user?.name.split(' ')[0]

  return (
    <>
      <DashboardHeader
        eyebrow={firstName ? `Salaam, ${firstName}` : 'Welcome'}
        title="My inquiries"
        description="Follow each project from your request to handover. MBC handles the builder for you."
        actions={
          <ButtonLink to="/app/inquiries/new" variant="gold">
            <FilePlus2 className="size-4" /> Start a new inquiry
          </ButtonLink>
        }
      />

      {offers.length > 0 && (
        <Link
          to={`/app/inquiries/${offers[0]!.id}`}
          className="group mb-6 flex flex-col gap-4 overflow-hidden rounded-2xl bg-gradient-to-r from-navy-900 via-navy-800 to-navy-700 p-5 text-white shadow-lift sm:flex-row sm:items-center"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-gold-500 text-navy-950">
            <Sparkles className="size-6" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lg font-bold text-white">A builder sent a budget offer — review it</span>
            <span className="block text-sm text-navy-100">
              {offers.length === 1
                ? `${offers[0]!.title}${offers[0]!.proposedBudget ? `: ${fmtMoney(offers[0]!.proposedBudget)}` : ''}. Accept or decline to keep your project moving.`
                : `${offers.length} of your inquiries have budget offers waiting for you.`}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 self-start rounded-xl bg-gold-500 px-4 py-2 text-sm font-bold text-navy-950 transition group-hover:bg-gold-400 sm:self-center">
            Review offer <ArrowRight className="size-4" aria-hidden />
          </span>
        </Link>
      )}

      {error && <ErrorPanel className="mb-6" message={error} onRetry={reload} retrying={refreshing} />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard loading={busy} label="Total inquiries" value={t?.total ?? 0} icon={<ClipboardList />} hint={t ? `${t.completed} completed` : undefined} />
        <KpiCard loading={busy} label="Open" value={t?.open ?? 0} icon={<FolderOpen />} tone="amber" hint="Being reviewed or waiting on a builder" />
        <KpiCard
          loading={busy}
          label="Approved budget"
          value={fmtMoney(t?.approvedValue ?? 0)}
          icon={<Banknote />}
          tone="gold"
          hint={t ? `${t.approved} approved ${t.approved === 1 ? 'project' : 'projects'}` : undefined}
        />
        <KpiCard
          loading={busy}
          label="MBC fees"
          value={fmtMoney(t?.feesDue ?? 0)}
          icon={<HandCoins />}
          tone="slate"
          hint={`${Math.round(COMMISSION_RATE * 100)}% of each approved budget`}
        />
      </div>

      <section className="mt-8">
        <h2 className="mb-3 font-display text-lg font-bold text-navy-900">Your projects</h2>
        {storeLoading ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white shadow-soft">
            <ListSkeleton rows={3} />
          </div>
        ) : mine.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-12 text-center">
            <span className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-white text-navy-600 shadow-soft">
              <Inbox className="size-6" aria-hidden />
            </span>
            <h3 className="font-display text-base font-bold text-navy-900">No inquiries yet</h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Tell us what you want to build. It takes about five minutes, and we will match you with a vetted builder and come back with a budget.
            </p>
            <ButtonLink to="/app/inquiries/new" variant="gold" className="mt-5">
              Start your first inquiry <ArrowRight className="size-4" />
            </ButtonLink>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {mine.map((i) => (
              <CustomerInquiryCard key={i.id} i={i} />
            ))}
          </div>
        )}
      </section>
    </>
  )
}
