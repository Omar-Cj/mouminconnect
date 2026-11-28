import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowRight, Inbox, MapPin, Wallet } from 'lucide-react'
import { StatusBadge } from '@/components/ui/Badge'
import { EmptyState, PageHeader } from '@/components/ui/Misc'
import { ProjectTypeIcon } from '@/components/ui/ProjectTypeIcon'
import { PageSpinner } from '@/components/inquiry/PageSpinner'
import { PROJECT_TYPES } from '@/lib/constants'
import { cx, fmtMoney, fmtRange, timeAgo } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import type { Inquiry, InquiryStatus } from '@/lib/types'
import { useStore } from '@/store/store-context'

const FILTERS: Array<{ key: string; label: string; statuses: InquiryStatus[] | null }> = [
  { key: '', label: 'All', statuses: null },
  { key: 'awaiting', label: 'Awaiting decision', statuses: ['assigned'] },
  { key: 'waiting', label: 'Waiting on client', statuses: ['budget_proposed'] },
  { key: 'active', label: 'Active', statuses: ['approved', 'in_progress'] },
  { key: 'completed', label: 'Completed', statuses: ['completed'] },
]

function budgetText(i: Inquiry) {
  if (i.approvedBudget != null) return `${fmtMoney(i.approvedBudget)} agreed`
  if (i.proposedBudget != null) return `${fmtMoney(i.proposedBudget)} proposed`
  return `Client range ${fmtRange(i.budgetMin, i.budgetMax)}`
}

export default function CompanyInquiries() {
  useTitle('Inquiries')
  const { inquiries, loading } = useStore()
  const [params, setParams] = useSearchParams()
  const filter = FILTERS.find((f) => f.key === (params.get('status') ?? '')) ?? FILTERS[0]!

  const rows = useMemo(
    () => inquiries.filter((i) => !filter.statuses || filter.statuses.includes(i.status)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [inquiries, filter],
  )
  const count = (f: (typeof FILTERS)[number]) => (f.statuses ? inquiries.filter((i) => f.statuses!.includes(i.status)).length : inquiries.length)

  if (loading && inquiries.length === 0) return <PageSpinner />

  return (
    <>
      <PageHeader title="Inquiries" description="Projects Mumin Build Connect has sent to you. Review each one and approve, adjust the budget or decline." />

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Filter inquiries">
        {FILTERS.map((f) => {
          const active = f.key === filter.key
          return (
            <button
              key={f.key}
              role="tab"
              aria-selected={active}
              onClick={() => setParams(f.key ? { status: f.key } : {}, { replace: true })}
              className={cx('inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition', active ? 'border-navy-700 bg-navy-800 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-navy-400')}
            >
              {f.label}
              <span className={cx('rounded-full px-1.5 text-xs', active ? 'bg-white/20' : 'bg-slate-100 text-slate-600')}>{count(f)}</span>
            </button>
          )
        })}
      </div>

      {rows.length === 0 ? (
        <EmptyState className="mt-6" icon={<Inbox className="size-6" />} title="Nothing here yet" description="When Mumin Build Connect sends you a project, it will appear in this list." />
      ) : (
        <ul className="mt-6 space-y-3">
          {rows.map((i) => (
            <li key={i.id}>
              <Link to={`/company/inquiries/${i.id}`} className="card group flex items-start gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
                  <ProjectTypeIcon type={i.projectType} className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-500">{i.ref}</span>
                    <StatusBadge status={i.status} />
                  </span>
                  <span className="mt-1 block truncate font-display text-base font-bold text-navy-900 group-hover:text-navy-700">{i.title}</span>
                  <span className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span>{PROJECT_TYPES[i.projectType].label}</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5" /> {i.district ? `${i.district}, ` : ''}
                      {i.city}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Wallet className="size-3.5" /> {budgetText(i)}
                    </span>
                    <span>Updated {timeAgo(i.updatedAt)}</span>
                  </span>
                </span>
                {i.status === 'assigned' && <span className="hidden shrink-0 rounded-full bg-gold-100 px-2.5 py-1 text-xs font-bold text-gold-800 sm:inline">Decision needed</span>}
                <ArrowRight className="hidden size-5 shrink-0 self-center text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-gold-600 sm:block" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
