import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowUpRight, Inbox, Search } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/Badge'
import { Input, Select } from '@/components/ui/Field'
import { Avatar, EmptyState, PageHeader } from '@/components/ui/Misc'
import { PageSpinner } from '@/components/inquiry/PageSpinner'
import { InquiryIcon } from '@/components/ui/ProjectTypeIcon'
import { ACTIVE_STATUSES, CITIES, OPEN_STATUSES, PROJECT_TYPES, PROJECT_TYPE_LIST, REQUEST_KINDS, REQUEST_KIND_LIST, STATUS, STATUS_LIST } from '@/lib/constants'
import { fmtMoney, fmtMoneyExact, timeAgo } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import type { Inquiry, InquiryStatus } from '@/lib/types'
import { fmtBudget, isDirect, parseKind, typeLabel } from '@/lib/inquiry'
import { useStore } from '@/store/store-context'

/**
 * Status filter: a single status, or a group. Land and rent requests only ever
 * sit in submitted / under_review / completed / cancelled, so they fall into
 * "open" and "needs action" while waiting on MBC, never into "active builds".
 * "Unpaid" covers construction commission and land / rent service fees alike.
 */
const hasUnpaidFee = (i: Inquiry) => (i.customerCommission != null && !i.customerCommissionPaidAt) || (i.companyCommission != null && !i.companyCommissionPaidAt)

const GROUPS: Record<string, { label: string; match: (i: Inquiry) => boolean }> = {
  open: { label: 'All open', match: (i) => OPEN_STATUSES.includes(i.status) },
  needs_action: { label: 'Needs MBC action', match: (i) => i.status === 'submitted' || i.status === 'under_review' },
  active: { label: 'Active builds', match: (i) => !isDirect(i) && ACTIVE_STATUSES.includes(i.status) },
  unpaid: { label: 'Commission / fee unpaid', match: hasUnpaidFee },
}

export default function AdminInquiries() {
  useTitle('Inquiries')
  const { inquiries, loading } = useStore()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const status = params.get('status') ?? ''
  const kind = parseKind(params.get('kind'))
  // The project-type filter only applies to construction; ignore a stale ?type= when a direct kind is chosen.
  const typeDisabled = kind !== null && kind !== 'construction'
  const type = typeDisabled ? '' : (params.get('type') ?? '')
  const city = params.get('city') ?? ''

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    // Land and rent have no project type: drop the type filter so it cannot hide every row.
    if (key === 'kind' && value && value !== 'construction') next.delete('type')
    setParams(next, { replace: true })
  }

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return inquiries
      .map((i) => ({ inquiry: i, customer: i.customer, company: i.company }))
      .filter(({ inquiry }) => !status || (GROUPS[status] ? GROUPS[status].match(inquiry) : inquiry.status === status))
      .filter(({ inquiry }) => !kind || inquiry.kind === kind)
      .filter(({ inquiry }) => !type || inquiry.projectType === type)
      .filter(({ inquiry }) => !city || inquiry.city === city)
      .filter(
        ({ inquiry, customer, company }) =>
          !needle ||
          inquiry.ref.toLowerCase().includes(needle) ||
          inquiry.title.toLowerCase().includes(needle) ||
          customer?.name.toLowerCase().includes(needle) ||
          customer?.email.toLowerCase().includes(needle) ||
          company?.name.toLowerCase().includes(needle),
      )
      .sort((a, b) => b.inquiry.updatedAt.localeCompare(a.inquiry.updatedAt))
  }, [inquiries, q, status, kind, type, city])

  const hasFilters = !!(q || status || kind || type || city)

  if (loading && inquiries.length === 0) return <PageSpinner />

  return (
    <>
      <PageHeader
        title="Inquiries"
        description={`${inquiries.length} requests in total. Review new submissions, map construction projects to companies, and answer land and rent requests directly.`}
      />

      <div className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-end">
        <Input label="Search" placeholder="Reference, title, customer or company…" value={q} onChange={(e) => set('q', e.target.value)} leading={<Search className="size-4" />} className="flex-1" />
        <Select label="Status" value={status} onChange={(e) => set('status', e.target.value)} className="lg:w-48">
          <option value="">All statuses</option>
          <optgroup label="Groups">
            {Object.entries(GROUPS).map(([k, g]) => (
              <option key={k} value={k}>
                {g.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Status">
            {STATUS_LIST.map((s) => (
              <option key={s} value={s}>
                {STATUS[s].label}
              </option>
            ))}
          </optgroup>
        </Select>
        <Select label="Kind" value={kind ?? ''} onChange={(e) => set('kind', e.target.value)} className="lg:w-44">
          <option value="">All kinds</option>
          {REQUEST_KIND_LIST.map((k) => (
            <option key={k} value={k}>
              {REQUEST_KINDS[k].label}
            </option>
          ))}
        </Select>
        <Select
          label="Project type"
          value={type}
          onChange={(e) => set('type', e.target.value)}
          disabled={typeDisabled}
          title={typeDisabled ? 'Project types only apply to construction requests' : undefined}
          className="lg:w-48"
        >
          <option value="">{typeDisabled ? 'Construction only' : 'All types'}</option>
          {PROJECT_TYPE_LIST.map((t) => (
            <option key={t} value={t}>
              {PROJECT_TYPES[t].label}
            </option>
          ))}
        </Select>
        <Select label="City" value={city} onChange={(e) => set('city', e.target.value)} className="lg:w-40">
          <option value="">All cities</option>
          {CITIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        {hasFilters && (
          <Button variant="ghost" onClick={() => setParams({}, { replace: true })}>
            Clear
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState className="mt-6" icon={<Inbox className="size-6" />} title="No inquiries match" description="Try different filters or clear them to see every inquiry." />
      ) : (
        <div className="card relative mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Inquiry</th>
                <th className="hidden px-4 py-3 md:table-cell">Customer</th>
                <th className="hidden px-4 py-3 lg:table-cell">Budget</th>
                <th className="px-4 py-3">Status</th>
                <th className="hidden px-4 py-3 xl:table-cell">Company</th>
                <th className="hidden px-4 py-3 lg:table-cell">Approved · MBC</th>
                <th className="hidden px-4 py-3 sm:table-cell">Updated</th>
                <th className="px-2 py-3"><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ inquiry, customer, company }) => (
                <tr key={inquiry.id} className="group transition hover:bg-navy-50/40">
                  <td className="px-4 py-3">
                    <Link to={`/admin/inquiries/${inquiry.id}`} className="flex items-start gap-3">
                      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-700">
                        <InquiryIcon inquiry={inquiry} className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-mono text-[11px] font-semibold text-slate-500">{inquiry.ref}</span>
                        <span className="block max-w-[18rem] truncate font-semibold text-navy-900 group-hover:text-navy-700">{inquiry.title}</span>
                        <span className="block text-xs text-slate-500">
                          {typeLabel(inquiry)} · {inquiry.city}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">
                    {customer ? (
                      <span className="flex items-center gap-2">
                        <Avatar name={customer.name} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-navy-900">{customer.name}</span>
                          <span className="block truncate text-xs text-slate-500">{customer.phone}</span>
                        </span>
                      </span>
                    ) : (
                      <span className="text-slate-400">Unknown</span>
                    )}
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-3 text-slate-700 lg:table-cell">{fmtBudget(inquiry)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={inquiry.status as InquiryStatus} />
                  </td>
                  <td className="hidden px-4 py-3 text-slate-700 xl:table-cell">
                    {isDirect(inquiry) ? (
                      <span className="text-slate-400" title="Handled by the MBC team directly">
                        —
                      </span>
                    ) : (
                      (company?.name ?? <span className="text-slate-400">—</span>)
                    )}
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-3 lg:table-cell">
                    {isDirect(inquiry) ? (
                      inquiry.customerCommission != null ? (
                        <>
                          {inquiry.dealAmount != null && <span className="block font-semibold text-navy-900">{fmtMoney(inquiry.dealAmount)}</span>}
                          <span className="block text-xs text-slate-500">
                            Fee {fmtMoneyExact(inquiry.customerCommission)}
                            {inquiry.customerCommissionPaidAt ? ' · paid' : ' · unpaid'}
                          </span>
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )
                    ) : inquiry.approvedBudget != null ? (
                      <>
                        <span className="block font-semibold text-navy-900">{fmtMoney(inquiry.approvedBudget)}</span>
                        <span className="block text-xs text-slate-500">
                          {fmtMoneyExact(inquiry.totalCommission ?? 0)}
                          {hasUnpaidFee(inquiry) ? ' · unpaid' : ' · paid'}
                        </span>
                      </>
                    ) : inquiry.proposedBudget != null ? (
                      <span className="text-xs text-violet-700">Proposed {fmtMoney(inquiry.proposedBudget)}</span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-3 text-slate-500 sm:table-cell">{timeAgo(inquiry.updatedAt)}</td>
                  <td className="px-2 py-3">
                    <Link to={`/admin/inquiries/${inquiry.id}`} className="inline-flex rounded-lg p-2 text-slate-400 hover:bg-white hover:text-navy-900" aria-label={`Open ${inquiry.ref}`}>
                      <ArrowUpRight className="size-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
