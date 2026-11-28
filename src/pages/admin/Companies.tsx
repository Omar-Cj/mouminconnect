import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { BadgeCheck, Building2, KeyRound, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Field'
import { CompanyMark, EmptyState, PageHeader } from '@/components/ui/Misc'
import { Modal } from '@/components/ui/Modal'
import { Toggle } from '@/components/ui/Toggle'
import { PageSpinner } from '@/components/inquiry/PageSpinner'
import { PROJECT_TYPES } from '@/lib/constants'
import { cx } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import type { Company } from '@/lib/types'
import { useStore } from '@/store/store-context'
import { useAction } from '@/store/useAction'

export default function AdminCompanies() {
  useTitle('Companies')
  const { companies, loading, updateCompany, deleteCompany } = useStore()
  const { pending, run } = useAction()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'verified' | 'pending' | 'inactive'>('all')
  const [toDelete, setToDelete] = useState<Company | null>(null)

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return companies
      .filter((c) => (filter === 'verified' ? c.verified && c.active : filter === 'pending' ? !c.verified && c.active : filter === 'inactive' ? !c.active : true))
      .filter((c) => !needle || c.name.toLowerCase().includes(needle) || c.city.toLowerCase().includes(needle))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [companies, q, filter])

  const confirmDelete = async () => {
    if (!toDelete) return
    const ok = await run(
      'delete',
      async () => {
        await deleteCompany(toDelete.id)
        return true
      },
      `${toDelete.name} removed`,
    )
    if (ok) setToDelete(null)
  }

  if (loading && companies.length === 0) return <PageSpinner />

  return (
    <>
      <PageHeader
        title="Companies"
        description={`${companies.filter((c) => c.verified && c.active).length} verified · ${companies.filter((c) => !c.verified && c.active).length} pending verification · ${companies.filter((c) => !c.loginEmail).length} without login`}
        actions={
          <ButtonLink to="/admin/companies/new" variant="gold">
            <Plus className="size-4" /> Add company
          </ButtonLink>
        }
      />

      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <Input label="Search" placeholder="Name or city…" value={q} onChange={(e) => setQ(e.target.value)} leading={<Search className="size-4" />} className="flex-1" />
        <Select label="Show" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="sm:w-48">
          <option value="all">All companies</option>
          <option value="verified">Verified</option>
          <option value="pending">Pending verification</option>
          <option value="inactive">Inactive</option>
        </Select>
      </div>

      {rows.length === 0 ? (
        <EmptyState className="mt-6" icon={<Building2 className="size-6" />} title="No companies found" />
      ) : (
        <div className="card relative mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Company</th>
                <th className="hidden px-4 py-3 lg:table-cell">Specialties</th>
                <th className="hidden px-4 py-3 md:table-cell">Login</th>
                <th className="hidden px-4 py-3 md:table-cell">Inquiries</th>
                <th className="px-4 py-3">Verified</th>
                <th className="hidden px-4 py-3 sm:table-cell">Active</th>
                <th className="px-2 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((company) => (
                <tr key={company.id} className={cx('hover:bg-navy-50/40', !company.active && 'opacity-60')}>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-3">
                      <CompanyMark name={company.name} accent={company.accent} size="sm" />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 font-semibold text-navy-900">
                          <span className="truncate">{company.name}</span>
                          {company.verified && <BadgeCheck className="size-4 shrink-0 text-emerald-600" />}
                        </span>
                        <span className="block text-xs text-slate-500">
                          {company.city} · since {company.founded}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="hidden px-4 py-3 lg:table-cell">
                    <span className="flex flex-wrap gap-1">
                      {company.specialties.map((s) => (
                        <Badge key={s} tone="navy">
                          {PROJECT_TYPES[s].label}
                        </Badge>
                      ))}
                    </span>
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">
                    {company.loginEmail ? (
                      <span className="block max-w-[14rem] truncate text-xs text-slate-700" title={company.loginEmail}>
                        <KeyRound className="mr-1 inline size-3.5 text-emerald-600" />
                        {company.loginEmail}
                      </span>
                    ) : (
                      <Link to={`/admin/companies/${company.id}/edit#login`}>
                        <Badge tone="amber">No login</Badge>
                      </Link>
                    )}
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-3 text-slate-700 md:table-cell">
                    <span className="block">{company.assignedCount} mapped</span>
                    <span className="block text-xs text-slate-500">{company.approvedCount} approved</span>
                  </td>
                  <td className="px-4 py-3">
                    <Toggle
                      on={company.verified}
                      disabled={pending === `v:${company.id}`}
                      label={`Verified: ${company.name}`}
                      onChange={(v) => void run(`v:${company.id}`, () => updateCompany(company.id, { verified: v }), v ? `${company.name} marked as verified` : `${company.name} set to pending`)}
                    />
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <Toggle
                      on={company.active}
                      disabled={pending === `a:${company.id}`}
                      label={`Active: ${company.name}`}
                      onChange={(v) => void run(`a:${company.id}`, () => updateCompany(company.id, { active: v }), v ? `${company.name} is active` : `${company.name} is inactive`)}
                    />
                  </td>
                  <td className="px-2 py-3">
                    <span className="flex items-center justify-end gap-1">
                      <Link to={`/admin/companies/${company.id}/edit`} className="rounded-lg p-2 text-slate-400 hover:bg-white hover:text-navy-900" aria-label="Edit" title="Edit">
                        <Pencil className="size-4" />
                      </Link>
                      <button onClick={() => setToDelete(company)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Delete" title="Delete">
                        <Trash2 className="size-4" />
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={`Remove ${toDelete?.name}?`}
        description="Past inquiries keep their history. A company with active projects (mapped, budget offer, approved or in progress) cannot be removed."
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)} disabled={pending === 'delete'}>
              Keep company
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()} loading={pending === 'delete'}>
              Remove company
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">Prefer to pause it? Use the “Active” toggle instead: inactive companies cannot be mapped to new inquiries.</p>
      </Modal>
    </>
  )
}
