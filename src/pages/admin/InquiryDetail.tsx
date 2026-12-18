import { useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { ArrowLeft, BadgeCheck, CheckCheck, Eye, Handshake, Hammer, Info, KeyRound, Mail, MapPin, Phone, RefreshCcw, Search, Star, StickyNote, XCircle } from 'lucide-react'
import { SocialIcon } from '@/components/brand/SocialIcons'
import { ActivityFeed } from '@/components/ui/ActivityFeed'
import { Badge, StatusBadge, type Tone } from '@/components/ui/Badge'
import { Button, ButtonAnchor, ButtonLink } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Input, Textarea } from '@/components/ui/Field'
import { MessageThread } from '@/components/ui/MessageThread'
import { Avatar, CompanyMark, StatusStepper } from '@/components/ui/Misc'
import { Modal } from '@/components/ui/Modal'
import { Toggle } from '@/components/ui/Toggle'
import { PageSpinner } from '@/components/inquiry/PageSpinner'
import { ProgressFeed } from '@/components/inquiry/ProgressFeed'
import { ProjectDetails } from '@/components/inquiry/ProjectDetails'
import { PROJECT_TYPES } from '@/lib/constants'
import { isDirect, statusHint, typeLabel } from '@/lib/inquiry'
import { cx, fmtDate, fmtDateTime, fmtMoney, fmtMoneyExact, fmtPct, fmtRange, timeAgo } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import type { AssignmentOutcome, Company, Inquiry, MessageChannel } from '@/lib/types'
import { useFees, useStore, type CommissionSide } from '@/store/store-context'
import { useAction } from '@/store/useAction'
import { useInquiry } from '@/store/useInquiry'

type ModalKind = 'map' | 'complete' | 'reopen' | 'cancel' | null

const OUTCOME: Record<AssignmentOutcome, { label: string; tone: Tone }> = {
  pending: { label: 'Awaiting decision', tone: 'blue' },
  approved: { label: 'Approved', tone: 'green' },
  adjusted: { label: 'Proposed new budget', tone: 'purple' },
  rejected: { label: 'Rejected', tone: 'red' },
  accepted: { label: 'Accepted by customer', tone: 'green' },
  declined: { label: 'Declined by customer', tone: 'amber' },
  withdrawn: { label: 'Re-mapped', tone: 'slate' },
}

/** Why a company cannot be mapped to this inquiry (null = eligible). */
function blockedReason(c: Company, inquiry: Inquiry): string | null {
  if (c.id === inquiry.companyId) return 'Currently mapped'
  if (inquiry.excludedCompanyIds.includes(c.id)) return 'Already rejected / declined this inquiry'
  if (!c.active) return 'Inactive'
  if (!c.loginEmail) return 'No company login yet'
  return null
}

function CommissionCard({ inquiry }: { inquiry: Inquiry }) {
  const { setCommissionPaid } = useStore()
  const { pending, run } = useAction()
  const toggle = (side: CommissionSide, paid: boolean) =>
    void run(side, () => setCommissionPaid(inquiry.id, side, paid), `${side === 'customer' ? 'Customer' : 'Company'} commission marked ${paid ? 'paid' : 'unpaid'}`)

  const rows: Array<{ side: CommissionSide; label: string; amount: number | null; rate: number | null; paidAt: string | null }> = [
    { side: 'customer', label: 'Customer fee', amount: inquiry.customerCommission, rate: inquiry.customerCommissionRate, paidAt: inquiry.customerCommissionPaidAt },
    { side: 'company', label: 'Company fee', amount: inquiry.companyCommission, rate: inquiry.companyCommissionRate, paidAt: inquiry.companyCommissionPaidAt },
  ]
  return (
    <Card className="overflow-hidden">
      <div className="h-2 bg-gradient-to-r from-gold-400 to-gold-600" />
      <CardHeader title="Commission" description={inquiry.approvedAt ? `Budget approved ${fmtDate(inquiry.approvedAt)}` : undefined} />
      <CardBody className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm text-slate-500">Approved budget</span>
          <span className="font-display text-2xl font-black text-navy-900">{fmtMoney(inquiry.approvedBudget ?? 0)}</span>
        </div>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {rows.map((r) => (
            <li key={r.side} className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-navy-900">
                  {r.label} <span className="font-normal text-slate-500">({fmtPct(r.rate ?? 0)})</span>
                </p>
                <p className="text-xs text-slate-500">{r.paidAt ? `Paid ${fmtDate(r.paidAt)}` : 'Unpaid'}</p>
              </div>
              <span className="font-display text-base font-bold text-navy-900">{fmtMoneyExact(r.amount ?? 0)}</span>
              <Toggle on={!!r.paidAt} disabled={pending !== null} label={`${r.label} paid`} onChange={(v) => toggle(r.side, v)} />
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between rounded-xl bg-navy-900 px-4 py-3 text-white">
          <span className="text-sm font-semibold">Total for MBC</span>
          <span className="font-display text-xl font-black text-gold-400">{fmtMoneyExact(inquiry.totalCommission ?? (inquiry.customerCommission ?? 0) + (inquiry.companyCommission ?? 0))}</span>
        </div>
      </CardBody>
    </Card>
  )
}

/** Land and rent: the single service fee the customer owes once the request is completed. */
function DirectFeeCard({ inquiry }: { inquiry: Inquiry }) {
  const { setCommissionPaid } = useStore()
  const { pending, run } = useAction()
  const paidAt = inquiry.customerCommissionPaidAt
  const isLand = inquiry.kind === 'land'
  return (
    <Card className="overflow-hidden">
      <div className="h-2 bg-gradient-to-r from-gold-400 to-gold-600" />
      <CardHeader title={isLand ? 'Land commission' : 'Rent service fee'} description={inquiry.feeChargedAt ? `Charged ${fmtDate(inquiry.feeChargedAt)}` : undefined} />
      <CardBody className="space-y-3">
        {inquiry.dealAmount != null && (
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-slate-500">Purchase price</span>
            <span className="font-display text-2xl font-black text-navy-900">{fmtMoney(inquiry.dealAmount)}</span>
          </div>
        )}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-navy-900">
              Customer fee <span className="font-normal text-slate-500">({inquiry.customerCommissionRate != null ? fmtPct(inquiry.customerCommissionRate) : 'fixed'})</span>
            </p>
            <p className="text-xs text-slate-500">{paidAt ? `Paid ${fmtDate(paidAt)}` : 'Unpaid'}</p>
          </div>
          <span className="font-display text-base font-bold text-navy-900">{fmtMoneyExact(inquiry.customerCommission ?? 0)}</span>
          <Toggle
            on={!!paidAt}
            disabled={pending !== null}
            label="Customer fee paid"
            onChange={(v) => void run('customer', () => setCommissionPaid(inquiry.id, 'customer', v), `Service fee marked ${v ? 'paid' : 'unpaid'}`)}
          />
        </div>
      </CardBody>
    </Card>
  )
}

export default function AdminInquiryDetail() {
  const { id } = useParams()
  const { inquiry, missing } = useInquiry(id)
  const { companies, startReview, assignCompany, completeInquiry, reopenInquiry, cancelInquiry, sendMessage, addNote } = useStore()
  const { pending, run, must } = useAction()
  const fees = useFees()
  useTitle(inquiry ? `${inquiry.ref} · ${inquiry.title}` : 'Inquiry')

  const [modal, setModal] = useState<ModalKind>(null)
  const [tab, setTab] = useState<MessageChannel>('customer')
  const [note, setNote] = useState('')
  // map modal
  const [search, setSearch] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [msgCustomer, setMsgCustomer] = useState('')
  const [msgCompany, setMsgCompany] = useState('')
  // complete / reopen / cancel
  const [text, setText] = useState('')
  // complete a land request: the agreed purchase price, which the land commission is taken from
  const [price, setPrice] = useState('')

  const candidates = useMemo(() => {
    if (!inquiry) return [] as Array<{ company: Company; blocked: string | null }>
    const needle = search.trim().toLowerCase()
    return companies
      .filter((c) => showAll || (inquiry.projectType != null && c.specialties.includes(inquiry.projectType)))
      .filter((c) => !needle || c.name.toLowerCase().includes(needle) || c.city.toLowerCase().includes(needle))
      .map((c) => ({ company: c, blocked: blockedReason(c, inquiry) }))
      .sort((a, b) => {
        if (!a.blocked !== !b.blocked) return a.blocked ? 1 : -1
        const ac = a.company
        const bc = b.company
        if (ac.city === inquiry.city && bc.city !== inquiry.city) return -1
        if (bc.city === inquiry.city && ac.city !== inquiry.city) return 1
        if (ac.verified !== bc.verified) return ac.verified ? -1 : 1
        return bc.rating - ac.rating
      })
  }, [companies, inquiry, search, showAll])

  if (!inquiry) return missing ? <Navigate to="/admin/inquiries" replace /> : <PageSpinner />

  const s = inquiry.status
  const customer = inquiry.customer
  const company = inquiry.company
  // Land and rent are handled by the MBC team directly: no company, budget, progress or commission.
  // Their flow is submitted -> under_review -> completed, cancel while open, reopen once closed.
  const direct = isDirect(inquiry)
  const canReview = s === 'submitted'
  const canMap = !direct && (s === 'submitted' || s === 'under_review')
  const canCancel = direct ? s === 'submitted' || s === 'under_review' : s === 'submitted' || s === 'under_review' || s === 'assigned' || s === 'budget_proposed'
  const canComplete = direct ? s === 'under_review' : s === 'approved' || s === 'in_progress'
  const closed = s === 'completed' || s === 'cancelled'
  const channel: MessageChannel = direct ? 'customer' : tab
  const messages = inquiry.messages.filter((m) => m.channel === channel)
  const noun = inquiry.kind === 'land' ? 'land request' : inquiry.kind === 'rent' ? 'rental request' : 'project'
  const countFor = (c: MessageChannel) => inquiry.messages.filter((m) => m.channel === c).length
  const assignments = [...inquiry.assignments].sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const openMap = () => {
    setSelected(null)
    setSearch('')
    setShowAll(false)
    setMsgCustomer(
      `Good news${customer ? `, ${customer.name.split(' ')[0]}` : ''}. A vetted builder from our network is now reviewing your project and budget. We will update you as soon as they respond.`,
    )
    setMsgCompany(`Mumin Build Connect has a new ${typeLabel(inquiry).toLowerCase()} project for you in ${inquiry.city}. Please review the details and approve, adjust the budget or decline.`)
    setModal('map')
  }
  const openText = (kind: 'complete' | 'reopen' | 'cancel') => {
    setText('')
    setPrice('')
    setModal(kind)
  }
  const close = () => setModal(null)

  // What completing a land / rent request will charge the customer (a fee that is already paid is not charged again).
  const feeSettled = direct && !!inquiry.customerCommissionPaidAt
  const landRate = fees.landCommissionRate
  const priceValue = Number(price.replace(/,/g, ''))
  const priceValid = price.trim() !== '' && Number.isFinite(priceValue) && priceValue > 0
  const needsPrice = inquiry.kind === 'land' && !feeSettled && landRate > 0
  const completeBlocked = modal === 'complete' && inquiry.kind === 'land' && (needsPrice ? !priceValid : price.trim() !== '' && !priceValid)

  const doMap = async () => {
    if (!selected) return
    const c = companies.find((x) => x.id === selected)
    const res = await run('map', () => assignCompany(inquiry.id, selected, msgCustomer, msgCompany), {
      title: `Mapped to ${c?.name ?? 'company'}`,
      description: 'The company can now review the project in its portal. The customer only sees “Builder reviewing”.',
    })
    if (res) close()
  }
  const doText = async () => {
    const kind = modal
    const res =
      kind === 'complete'
        ? await run('complete', () => completeInquiry(inquiry.id, text, inquiry.kind === 'land' && priceValid ? priceValue : undefined), direct ? 'Request completed' : 'Inquiry completed')
        : kind === 'reopen'
          ? await run('reopen', () => reopenInquiry(inquiry.id, text), 'Inquiry reopened')
          : await run('cancel', () => cancelInquiry(inquiry.id, text), `Inquiry ${inquiry.ref} cancelled`)
    if (res) close()
  }

  return (
    <>
      <Link to="/admin/inquiries" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-navy-900">
        <ArrowLeft className="size-4" /> All inquiries
      </Link>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-slate-500">{inquiry.ref}</span>
            <StatusBadge status={s} />
          </div>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">{inquiry.title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {typeLabel(inquiry)} · Submitted {fmtDate(inquiry.createdAt)} · Updated {timeAgo(inquiry.updatedAt)}
          </p>
        </div>
        {customer && (
          <div className="card flex items-center gap-3 p-3 lg:min-w-72">
            <Avatar name={customer.name} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-navy-900">{customer.name}</p>
              <p className="truncate text-xs text-slate-500">
                {customer.phone} · {customer.city}
              </p>
            </div>
            <ButtonAnchor href={`https://wa.me/${customer.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" variant="subtle" size="sm" aria-label="WhatsApp customer">
              <SocialIcon name="whatsapp" className="size-4 text-emerald-600" />
            </ButtonAnchor>
            <ButtonAnchor href={`mailto:${customer.email}`} variant="subtle" size="sm" aria-label="Email customer">
              <Mail className="size-4" />
            </ButtonAnchor>
          </div>
        )}
      </div>

      <div className="card mt-6 p-5">
        <StatusStepper status={s} kind={inquiry.kind} offerLabel="Budget offer: waiting on customer" />
        <p className="mt-4 text-sm text-slate-600">{statusHint(inquiry, 'admin')}</p>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-12">
        <div className="min-w-0 space-y-6 xl:col-span-7">
          <ProjectDetails inquiry={inquiry} />

          <Card>
            <CardHeader
              title={direct ? 'Messages with the customer' : 'Messages'}
              description={
                direct
                  ? `Visible to the customer. Send options and updates for this ${noun} here.`
                  : tab === 'customer'
                    ? 'Visible to the customer. Never mention the company name here.'
                    : 'Visible to the mapped company. Never share customer contact details here.'
              }
            />
            {!direct && (
              <div className="flex gap-1 border-b border-slate-100 px-5 pt-3" role="tablist" aria-label="Message threads">
                {(['customer', 'company'] as MessageChannel[]).map((c) => (
                  <button
                    key={c}
                    role="tab"
                    aria-selected={tab === c}
                    onClick={() => setTab(c)}
                    className={cx('-mb-px rounded-t-lg border-b-2 px-3.5 py-2 text-sm font-semibold transition', tab === c ? 'border-navy-800 text-navy-900' : 'border-transparent text-slate-500 hover:text-navy-800')}
                  >
                    {c === 'customer' ? 'Customer' : 'Company'}
                    <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-xs text-slate-600">{countFor(c)}</span>
                  </button>
                ))}
              </div>
            )}
            <CardBody>
              <MessageThread
                key={channel}
                messages={messages}
                onSend={(t) => must('message', () => sendMessage(inquiry.id, t, channel))}
                placeholder={channel === 'customer' ? 'Reply to the customer…' : company ? `Message ${company.name}…` : 'Message the company…'}
                emptyText={channel === 'company' && !company ? 'No company is mapped yet.' : undefined}
              />
            </CardBody>
          </Card>

          {!direct && (inquiry.progress.length > 0 || canComplete) && (
            <Card>
              <CardHeader title="Progress updates" description="Posted by the company. The customer sees them as “Your construction team”." action={<Hammer className="size-5 text-gold-600" />} />
              <CardBody>
                <ProgressFeed updates={inquiry.progress} emptyText="The company has not posted an update yet." />
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Internal notes" description="Only visible to the MBC team." />
            <CardBody>
              {inquiry.notes.length > 0 && (
                <ul className="mb-4 space-y-3">
                  {inquiry.notes.map((n) => (
                    <li key={n.id} className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                      <p className="whitespace-pre-line text-sm text-amber-950">{n.text}</p>
                      <p className="mt-1 text-xs text-amber-800/70">
                        {n.byName} · {fmtDateTime(n.at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (!note.trim()) return
                  const res = await run('note', () => addNote(inquiry.id, note))
                  if (res) setNote('')
                }}
                className="flex items-end gap-2"
              >
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Add a private note…" className="field-input flex-1 resize-none" aria-label="Internal note" />
                <Button type="submit" variant="outline" disabled={!note.trim()} loading={pending === 'note'}>
                  <StickyNote className="size-4" /> Add
                </Button>
              </form>
            </CardBody>
          </Card>
        </div>

        <div className="min-w-0 space-y-6 xl:col-span-5">
          <Card>
            <CardHeader title="Actions" description={`Move this ${noun} through the process.`} />
            <CardBody className="space-y-2">
              {direct && (
                <p className="flex gap-2 rounded-xl bg-gold-50 p-3 text-sm text-navy-900">
                  <Info className="mt-0.5 size-4 shrink-0 text-gold-600" aria-hidden />
                  <span>
                    {inquiry.kind === 'land' ? 'Land' : 'Rent'} requests are handled by the MBC team directly: no company is mapped. Reply to the customer in the message thread, then mark
                    the request completed.{' '}
                    {inquiry.kind === 'land'
                      ? landRate > 0
                        ? `Completing it charges the customer a ${fmtPct(landRate)} commission on the purchase price.`
                        : 'No land commission is set, so nothing is charged.'
                      : fees.rentServiceFee > 0
                        ? `Completing it charges the customer the fixed ${fmtMoneyExact(fees.rentServiceFee)} service fee.`
                        : 'No rent service fee is set, so nothing is charged.'}
                  </span>
                </p>
              )}
              {canReview && (
                <Button variant="primary" className="w-full" loading={pending === 'review'} disabled={!!pending} onClick={() => void run('review', () => startReview(inquiry.id), 'Review started')}>
                  <Eye className="size-4" /> Start review
                </Button>
              )}
              {canMap && (
                <Button variant="gold" className="w-full" onClick={openMap} disabled={!!pending}>
                  <Handshake className="size-4" /> Map to company
                </Button>
              )}
              {!direct && s === 'assigned' && (
                <>
                  <p className="rounded-xl bg-navy-50 p-3 text-sm text-navy-900">Waiting for {company?.name ?? 'the company'} to approve, adjust or reject.</p>
                  <Button variant="outline" className="w-full" onClick={openMap} disabled={!!pending}>
                    <RefreshCcw className="size-4" /> Re-map to another company
                  </Button>
                </>
              )}
              {!direct && s === 'budget_proposed' && (
                <p className="rounded-xl bg-violet-50 p-3 text-sm text-violet-900">
                  {company?.name ?? 'The company'} proposed <strong>{fmtMoney(inquiry.proposedBudget ?? 0)}</strong> (customer range {fmtRange(inquiry.budgetMin, inquiry.budgetMax)}). Waiting for the customer to accept or decline.
                  {inquiry.proposedReason && <span className="mt-1 block text-xs text-violet-800">Reason: {inquiry.proposedReason}</span>}
                </p>
              )}
              {canComplete && (
                <Button variant="primary" className="w-full" onClick={() => openText('complete')} disabled={!!pending}>
                  <CheckCheck className="size-4" /> {direct ? 'Mark completed' : 'Mark as completed'}
                </Button>
              )}
              {closed && (
                <Button variant="outline" className="w-full" onClick={() => openText('reopen')} disabled={!!pending}>
                  <RefreshCcw className="size-4" /> {direct ? 'Reopen request' : 'Reopen inquiry'}
                </Button>
              )}
              {canCancel && (
                <Button variant="ghost" className="w-full text-red-600 hover:bg-red-50" onClick={() => openText('cancel')} disabled={!!pending}>
                  <XCircle className="size-4" /> {direct ? 'Cancel request' : 'Cancel inquiry'}
                </Button>
              )}
            </CardBody>
          </Card>

          {!direct && inquiry.approvedBudget != null && <CommissionCard inquiry={inquiry} />}
          {direct && inquiry.customerCommission != null && <DirectFeeCard inquiry={inquiry} />}

          {!direct && company && (
            <Card className="overflow-hidden">
              <div className="h-2 bg-gradient-to-r from-navy-600 to-navy-800" />
              <CardHeader title="Mapped company" description="Admin only. The customer never sees this." />
              <CardBody>
                <div className="flex items-start gap-4">
                  <CompanyMark name={company.name} accent={company.accent} />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-base font-bold text-navy-900">{company.name}</p>
                    <p className="text-xs text-slate-500">{company.city}</p>
                    {company.verified && (
                      <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <BadgeCheck className="size-3.5" /> Verified
                      </p>
                    )}
                  </div>
                </div>
                <ul className="mt-4 space-y-1.5 text-sm text-slate-700">
                  <li className="flex items-center gap-2">
                    <Phone className="size-4 text-gold-600" /> {company.phone}
                  </li>
                  <li className="flex items-center gap-2">
                    <Mail className="size-4 text-gold-600" /> {company.email}
                  </li>
                  <li className="flex items-center gap-2">
                    <MapPin className="size-4 text-gold-600" /> {company.city}
                  </li>
                </ul>
                <ButtonLink to={`/admin/companies/${company.id}/edit`} variant="outline" size="sm" className="mt-4 w-full">
                  Edit company
                </ButtonLink>
              </CardBody>
            </Card>
          )}

          {!direct && (
            <Card>
              <CardHeader title="Company decisions" description="Every company this inquiry was mapped to." />
              <CardBody>
                {assignments.length === 0 ? (
                  <p className="text-sm text-slate-500">Not mapped to any company yet.</p>
                ) : (
                  <ol className="space-y-3">
                    {assignments.map((a) => (
                      <li key={a.id} className="rounded-xl border border-slate-200 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-navy-900">{a.companyName}</p>
                          <Badge tone={OUTCOME[a.outcome].tone} dot>
                            {OUTCOME[a.outcome].label}
                          </Badge>
                        </div>
                        {a.amount != null && <p className="mt-1 text-sm text-slate-700">Amount: <strong>{fmtMoney(a.amount)}</strong></p>}
                        {a.reason && <p className="mt-1 whitespace-pre-line text-sm text-slate-600">“{a.reason}”</p>}
                        <p className="mt-1.5 text-xs text-slate-500">
                          Mapped {fmtDateTime(a.createdAt)}
                          {a.decidedAt && ` · decided ${fmtDateTime(a.decidedAt)}`}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Activity" />
            <CardBody>
              <ActivityFeed activity={inquiry.activity} />
            </CardBody>
          </Card>
        </div>
      </div>

      {/* ---- Map to company (construction only) ---- */}
      {!direct && (
        <Modal
          open={modal === 'map'}
          onClose={close}
          size="lg"
          title={company ? 'Re-map to another company' : 'Map to company'}
          description={`Companies ${showAll ? 'in the network' : `specialising in ${typeLabel(inquiry).toLowerCase()}`}, nearest city first. The customer never sees which company is chosen.`}
          footer={
            <>
              <Button variant="ghost" onClick={close} disabled={pending === 'map'}>
                Cancel
              </Button>
              <Button variant="gold" onClick={() => void doMap()} disabled={!selected} loading={pending === 'map'}>
                <Handshake className="size-4" /> Confirm mapping
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Input label="Search" placeholder="Company or city…" value={search} onChange={(e) => setSearch(e.target.value)} leading={<Search className="size-4" />} className="flex-1" />
            <label className="flex h-11 items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="size-4 accent-navy-800" /> Show all specialties
            </label>
          </div>
          <ul className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
            {candidates.length === 0 && <li className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">No companies match. Try “Show all specialties”.</li>}
            {candidates.map(({ company: c, blocked }) => {
              const active = selected === c.id
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => !blocked && setSelected(c.id)}
                    aria-pressed={active}
                    disabled={!!blocked}
                    className={cx(
                      'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition',
                      blocked ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-60' : active ? 'border-navy-700 bg-navy-50 ring-4 ring-navy-500/10' : 'border-slate-200 hover:border-navy-300 hover:bg-slate-50',
                    )}
                  >
                    <CompanyMark name={c.name} accent={c.accent} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-navy-900">
                        <span className="truncate">{c.name}</span>
                        {c.verified ? <BadgeCheck className="size-4 shrink-0 text-emerald-600" /> : <Badge tone="amber">Pending</Badge>}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {c.city} · {c.specialties.map((sp) => PROJECT_TYPES[sp].label).join(', ')}
                      </span>
                      {blocked && (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-red-600">
                          {blocked === 'No company login yet' && <KeyRound className="size-3" />}
                          {blocked}
                        </span>
                      )}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-600">
                      <Star className="size-3.5 fill-gold-400 text-gold-400" /> {c.rating.toFixed(1)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <Textarea label="Message to customer" rows={3} value={msgCustomer} onChange={(e) => setMsgCustomer(e.target.value)} className="mt-4" hint="Optional. Sent to the customer. Do not mention the company." />
          <Textarea label="Message to company" rows={3} value={msgCompany} onChange={(e) => setMsgCompany(e.target.value)} className="mt-4" hint="Optional. Sent to the company with the project. Customer contact details are never shared." />
        </Modal>
      )}

      {/* ---- Complete / reopen / cancel ---- */}
      <Modal
        open={modal === 'complete' || modal === 'reopen' || modal === 'cancel'}
        onClose={close}
        title={modal === 'complete' ? `Mark ${inquiry.ref} as completed?` : modal === 'reopen' ? `Reopen ${inquiry.ref}?` : `Cancel ${inquiry.ref}?`}
        description={
          modal === 'complete'
            ? direct
              ? `The customer will see the ${noun} as completed.`
              : 'The customer and the company will see the project as completed.'
            : modal === 'reopen'
              ? `The ${direct ? 'request' : 'inquiry'} returns to “Under review”.`
              : `The customer will see the ${direct ? noun : 'inquiry'} as cancelled. You can reopen it later.`
        }
        footer={
          <>
            <Button variant="ghost" onClick={close} disabled={!!pending}>
              {modal === 'cancel' ? (direct ? 'Keep request' : 'Keep inquiry') : 'Back'}
            </Button>
            <Button variant={modal === 'cancel' ? 'danger' : 'primary'} onClick={() => void doText()} loading={pending === modal} disabled={completeBlocked}>
              {modal === 'complete' ? 'Mark completed' : modal === 'reopen' ? 'Reopen' : direct ? 'Cancel request' : 'Cancel inquiry'}
            </Button>
          </>
        }
      >
        {modal === 'complete' && direct && feeSettled && (
          <p className="mb-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">The service fee of {fmtMoneyExact(inquiry.customerCommission ?? 0)} is already paid, so nothing new is charged.</p>
        )}
        {modal === 'complete' && inquiry.kind === 'land' && !feeSettled && (
          <div className="mb-4 space-y-3">
            <Input
              label="Purchase price (USD)"
              inputMode="decimal"
              required={needsPrice}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              leading={<span className="text-sm font-semibold">$</span>}
              placeholder={String(inquiry.budgetMax)}
              error={price.trim() !== '' && !priceValid ? 'Enter an amount above zero.' : undefined}
              hint={landRate > 0 ? `The price the customer agreed. The ${fmtPct(landRate)} land commission is calculated from it.` : 'Optional. No land commission is set.'}
            />
            {landRate > 0 && (
              <div className="flex items-center justify-between rounded-xl bg-navy-900 px-4 py-3 text-white">
                <span className="text-sm">Land commission ({fmtPct(landRate)})</span>
                <span className="font-display text-lg font-black text-gold-400">{priceValid ? fmtMoneyExact(Math.round(priceValue * landRate * 100) / 100) : '—'}</span>
              </div>
            )}
          </div>
        )}
        {modal === 'complete' && inquiry.kind === 'rent' && !feeSettled && fees.rentServiceFee > 0 && (
          <div className="mb-4 flex items-center justify-between rounded-xl bg-navy-900 px-4 py-3 text-white">
            <span className="text-sm">Rent service fee (fixed)</span>
            <span className="font-display text-lg font-black text-gold-400">{fmtMoneyExact(fees.rentServiceFee)}</span>
          </div>
        )}
        <Textarea
          label={modal === 'cancel' ? 'Reason (optional)' : 'Note (optional)'}
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            modal === 'cancel'
              ? inquiry.kind === 'land'
                ? 'e.g. Customer found land elsewhere'
                : inquiry.kind === 'rent'
                  ? 'e.g. Customer no longer needs a house'
                  : 'e.g. Customer no longer building this year'
              : modal === 'complete'
                ? inquiry.kind === 'land'
                  ? 'e.g. Customer chose a plot, seller contact shared'
                  : inquiry.kind === 'rent'
                    ? 'e.g. Customer agreed a lease with the owner'
                    : 'e.g. Handover done, both fees settled'
                : 'e.g. Customer wants to try again'
          }
        />
      </Modal>
    </>
  )
}
