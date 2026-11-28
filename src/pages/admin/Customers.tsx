import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { BadgeCheck, Search, Users } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Field'
import { Avatar, EmptyState, PageHeader } from '@/components/ui/Misc'
import { PageSpinner } from '@/components/inquiry/PageSpinner'
import { fmtDate, fmtDateTime, fmtMoney } from '@/lib/format'
import type { CustomerRow } from '@/lib/types'
import { useAction } from '@/store/useAction'
import { useTitle } from '@/lib/hooks'
import { useStore } from '@/store/store-context'

type Approval = 'approved' | 'to_confirm' | 'unpaid'

/** approved = portal open; to_confirm = the customer sent a payment reference; unpaid = nothing sent yet. */
function approvalOf(c: CustomerRow): Approval {
  if (c.approved) return 'approved'
  return c.feeReference ? 'to_confirm' : 'unpaid'
}

const APPROVAL: Record<Approval, { label: string; tone: 'green' | 'amber' | 'slate' }> = {
  approved: { label: 'Approved', tone: 'green' },
  to_confirm: { label: 'Payment to confirm', tone: 'amber' },
  unpaid: { label: 'Awaiting payment', tone: 'slate' },
}

export default function AdminCustomers() {
  useTitle('Customers')
  const { customers, loading, refresh, setCustomerApproved } = useStore()
  const { pending, run } = useAction()
  const [q, setQ] = useState('')
  const [show, setShow] = useState<Approval | ''>('')
  const toConfirm = customers.filter((c) => approvalOf(c) === 'to_confirm').length

  const setApproved = (c: CustomerRow, approved: boolean) =>
    run(c.id, () => setCustomerApproved(c.id, approved), approved ? `${c.name} approved: the portal is open for them` : `Approval withdrawn for ${c.name}`)

  // counts change as inquiries move, so re-fetch when the page opens
  useEffect(() => {
    void refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return customers
      .filter((u) => !show || approvalOf(u) === show)
      .filter((u) => !needle || u.name.toLowerCase().includes(needle) || u.email.toLowerCase().includes(needle) || u.phone.includes(needle))
      .sort((a, b) => Number(approvalOf(b) === 'to_confirm') - Number(approvalOf(a) === 'to_confirm') || b.createdAt.localeCompare(a.createdAt))
  }, [customers, q, show])

  if (loading && customers.length === 0) return <PageSpinner />

  return (
    <>
      <PageHeader title="Customers" description={
          toConfirm > 0
            ? `${toConfirm} customer${toConfirm === 1 ? ' has' : 's have'} sent a registration fee payment for you to confirm.`
            : 'Everyone who has registered on the platform. New customers get access after you confirm their registration fee.'
        }
      />
      <div className="card grid gap-4 p-4 sm:grid-cols-[minmax(0,28rem)_14rem]">
        <Input label="Search" placeholder="Name, email or phone…" value={q} onChange={(e) => setQ(e.target.value)} leading={<Search className="size-4" />} />
        <Select label="Account" value={show} onChange={(e) => setShow(e.target.value as Approval | '')}>
          <option value="">All customers</option>
          <option value="to_confirm">Payment to confirm</option>
          <option value="unpaid">Awaiting payment</option>
          <option value="approved">Approved</option>
        </Select>
      </div>
      {rows.length === 0 ? (
        <EmptyState className="mt-6" icon={<Users className="size-6" />} title="No customers found" />
      ) : (
        <div className="card relative mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="hidden px-4 py-3 md:table-cell">Contact</th>
                <th className="hidden px-4 py-3 sm:table-cell">City</th>
                <th className="px-4 py-3">Registration fee</th>
                <th className="px-4 py-3">Inquiries</th>
                <th className="hidden px-4 py-3 lg:table-cell">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((user) => (
                <tr key={user.id} className="hover:bg-navy-50/40">
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-3">
                      <Avatar name={user.name} size="sm" />
                      <span className="min-w-0">
                        <span className="block font-semibold text-navy-900">{user.name}</span>
                        <span className="block truncate text-xs text-slate-500 md:hidden">{user.email}</span>
                      </span>
                    </span>
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">
                    <span className="block text-slate-700">{user.email}</span>
                    <span className="block text-xs text-slate-500">{user.phone}</span>
                  </td>
                  <td className="hidden px-4 py-3 text-slate-700 sm:table-cell">{user.city}</td>
                  <td className="px-4 py-3">
                    {(() => {
                      const state = approvalOf(user)
                      return (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          <div className="min-w-0">
                            <Badge tone={APPROVAL[state].tone} dot>
                              {APPROVAL[state].label}
                            </Badge>
                            {state === 'to_confirm' && (
                              <span className="mt-1 block text-xs text-slate-600">
                                {user.feeAmount != null && `${fmtMoney(user.feeAmount)} · `}Ref <span className="break-all font-semibold text-navy-900">{user.feeReference}</span>
                                <span className="block text-slate-500">Sent {fmtDateTime(user.feeSubmittedAt)}</span>
                              </span>
                            )}
                            {state === 'unpaid' && user.feeAmount != null && <span className="mt-1 block text-xs text-slate-500">{fmtMoney(user.feeAmount)} due</span>}
                            {state === 'approved' && user.feeAmount != null && <span className="mt-1 block text-xs text-slate-500">{fmtMoney(user.feeAmount)} · {fmtDate(user.approvedAt)}</span>}
                          </div>
                          {state === 'approved' ? (
                            user.feeAmount != null && (
                              <button type="button" disabled={pending === user.id} onClick={() => void setApproved(user, false)} className="text-xs font-semibold text-slate-500 hover:text-red-700 hover:underline disabled:opacity-50">
                                Withdraw
                              </button>
                            )
                          ) : (
                            <Button size="sm" variant={state === 'to_confirm' ? 'gold' : 'outline'} loading={pending === user.id} onClick={() => void setApproved(user, true)}>
                              <BadgeCheck className="size-4" /> {state === 'to_confirm' ? 'Confirm & approve' : 'Approve'}
                            </Button>
                          )}
                        </div>
                      )
                    })()}
                  </td>
                  <td className="px-4 py-3">
                    <Link to={`/admin/inquiries?q=${encodeURIComponent(user.email)}`} className="font-semibold text-navy-800 hover:underline">
                      {user.inquiryCount} total
                    </Link>
                    <span className="block text-xs text-slate-500">{user.openCount} open</span>
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-3 text-slate-500 lg:table-cell">{fmtDate(user.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
