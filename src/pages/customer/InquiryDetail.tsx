import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { ArrowLeft, BadgeCheck, CheckCircle2, Hammer, HardHat, Info, ShieldCheck, ThumbsDown, ThumbsUp, Wallet, XCircle } from 'lucide-react'
import { SocialIcon } from '@/components/brand/SocialIcons'
import { ActivityFeed } from '@/components/ui/ActivityFeed'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button, ButtonAnchor } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Textarea } from '@/components/ui/Field'
import { MessageThread } from '@/components/ui/MessageThread'
import { StatusStepper } from '@/components/ui/Misc'
import { Modal } from '@/components/ui/Modal'
import { PageSpinner } from '@/components/inquiry/PageSpinner'
import { ProgressFeed } from '@/components/inquiry/ProgressFeed'
import { ProjectDetails } from '@/components/inquiry/ProjectDetails'
import { KindIcon } from '@/components/ui/ProjectTypeIcon'
import { WHATSAPP_URL } from '@/lib/constants'
import { isDirect, statusHint, typeLabel } from '@/lib/inquiry'
import { fmtDate, fmtMoney, fmtMoneyExact, fmtPct, fmtRange } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import type { Inquiry, InquiryStatus } from '@/lib/types'
import { useFees, useStore } from '@/store/store-context'
import { useAction } from '@/store/useAction'
import { useInquiry } from '@/store/useInquiry'

const TEAM_TEXT: Record<InquiryStatus, string> = {
  submitted: 'Once we have reviewed your inquiry, we will match it with a vetted construction company from our network.',
  under_review: 'We are selecting a vetted construction company whose experience fits your project.',
  assigned: 'A vetted builder is reviewing your project details and budget. We will let you know as soon as they respond.',
  budget_proposed: 'Your construction team has reviewed your project and proposed a budget. Please answer the offer above.',
  approved: 'Your construction team has agreed the budget and is preparing to start. Progress updates will appear on this page.',
  in_progress: 'Your construction team is building your project and posting progress updates on this page.',
  completed: 'Your construction team has completed this project.',
  cancelled: 'This inquiry was cancelled, so no construction team is working on it.',
}

const DIRECT_TEXT: Partial<Record<InquiryStatus, (what: string) => string>> = {
  submitted: () => 'We have received your request. The MBC team handles it personally: no company is involved.',
  under_review: (what) => `Our team is looking for ${what} that fits your request and will reply with options in the messages on this page.`,
  completed: () => 'This request is completed. If you need anything else, send us a message or start a new request.',
  cancelled: () => 'This request was cancelled, so our team is no longer working on it.',
}

/** Land and rent: no company, no budget agreement, no progress. MBC replies in the messages. */
function DirectHandlingCard({ inquiry }: { inquiry: Inquiry }) {
  const what = inquiry.kind === 'land' ? 'land' : 'a house'
  const text = DIRECT_TEXT[inquiry.status]?.(what) ?? `The MBC team is handling your request directly and will reply in the messages on this page.`
  return (
    <Card>
      <CardHeader title="Handled by the MBC team" />
      <CardBody>
        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-navy-800 text-gold-400">
            <KindIcon kind={inquiry.kind} className="size-6" aria-hidden />
          </span>
          <p className="min-w-0 text-sm text-slate-700">{text}</p>
        </div>
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-navy-600" />
          Our replies and any options we find appear in the messages on this page. You can also WhatsApp us with any question about your request.
        </p>
        <ButtonAnchor href={WHATSAPP_URL} target="_blank" rel="noreferrer" variant="outline" size="sm" className="mt-3 w-full">
          <SocialIcon name="whatsapp" className="size-4 text-emerald-600" /> WhatsApp the MBC team
        </ButtonAnchor>
      </CardBody>
    </Card>
  )
}

function BudgetOfferCard({ inquiry }: { inquiry: Inquiry }) {
  const { respondToBudget } = useStore()
  const { pending, run } = useAction()
  const [modal, setModal] = useState<'accept' | 'decline' | null>(null)
  const [reason, setReason] = useState('')
  const amount = inquiry.proposedBudget ?? 0
  const above = amount > inquiry.budgetMax
  const diff = above ? amount - inquiry.budgetMax : inquiry.budgetMin - amount
  const { customerCommissionRate: rate } = useFees()
  const fee = Math.round(amount * rate * 100) / 100

  const respond = async (accept: boolean) => {
    const res = await run(
      accept ? 'accept' : 'decline',
      () => respondToBudget(inquiry.id, accept, accept ? undefined : reason),
      accept ? { title: 'Budget accepted', description: 'Your construction team can now get started.' } : { title: 'Offer declined', description: 'We will look for another builder for your project.' },
    )
    if (res) {
      setModal(null)
      setReason('')
    }
  }

  return (
    <>
      <section className="mt-6 overflow-hidden rounded-2xl border-2 border-violet-300 bg-gradient-to-br from-violet-50 via-white to-gold-50 shadow-lift" aria-labelledby="offer-title">
        <div className="flex flex-col gap-6 p-5 sm:p-6 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <Badge tone="purple" dot>
              Your answer needed
            </Badge>
            <h2 id="offer-title" className="mt-2 font-display text-xl font-extrabold text-navy-900 sm:text-2xl">
              Budget offer from your construction team
            </h2>
            <p className="mt-1 text-sm text-slate-600">After reviewing your project, the builder proposes a budget {above ? 'above' : 'below'} the range you gave us.</p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-white p-3 ring-1 ring-violet-200">
                <dt className="text-xs font-semibold uppercase tracking-wide text-violet-700">Proposed budget</dt>
                <dd className="font-display text-2xl font-black text-navy-900">{fmtMoney(amount)}</dd>
              </div>
              <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your original range</dt>
                <dd className="font-display text-base font-bold text-navy-900">{fmtRange(inquiry.budgetMin, inquiry.budgetMax)}</dd>
                <dd className="text-xs text-slate-500">
                  {fmtMoney(diff)} {above ? 'above your maximum' : 'below your minimum'}
                </dd>
              </div>
              <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">MBC service fee ({fmtPct(rate)})</dt>
                <dd className="font-display text-base font-bold text-navy-900">{fmtMoneyExact(fee)}</dd>
                <dd className="text-xs text-slate-500">If you accept</dd>
              </div>
            </dl>
            {inquiry.proposedReason && (
              <blockquote className="mt-4 rounded-xl border-l-4 border-violet-400 bg-white p-3.5 text-sm text-slate-700">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reason given by your construction team</p>
                <p className="mt-1 whitespace-pre-line">{inquiry.proposedReason}</p>
              </blockquote>
            )}
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:w-48 lg:flex-col">
            <Button variant="gold" size="lg" onClick={() => setModal('accept')} disabled={!!pending}>
              <ThumbsUp className="size-4" /> Accept offer
            </Button>
            <Button variant="outline" size="lg" onClick={() => setModal('decline')} disabled={!!pending}>
              <ThumbsDown className="size-4" /> Decline
            </Button>
          </div>
        </div>
      </section>

      <Modal
        open={modal === 'accept'}
        onClose={() => setModal(null)}
        title={`Accept a budget of ${fmtMoney(amount)}?`}
        description="Your construction team will start preparing the work."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModal(null)} disabled={!!pending}>
              Not yet
            </Button>
            <Button variant="gold" onClick={() => void respond(true)} loading={pending === 'accept'}>
              <CheckCircle2 className="size-4" /> Accept budget
            </Button>
          </>
        }
      >
        <ul className="space-y-2 text-sm text-slate-700">
          <li className="flex justify-between gap-4">
            <span>Agreed budget</span> <strong>{fmtMoney(amount)}</strong>
          </li>
          <li className="flex justify-between gap-4">
            <span>MBC service fee ({fmtPct(rate)})</span> <strong>{fmtMoneyExact(fee)}</strong>
          </li>
        </ul>
      </Modal>

      <Modal
        open={modal === 'decline'}
        onClose={() => setModal(null)}
        title="Decline this offer?"
        description="We will go back to our network and look for another builder for your project."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModal(null)} disabled={!!pending}>
              Keep offer
            </Button>
            <Button variant="danger" onClick={() => void respond(false)} loading={pending === 'decline'}>
              Decline offer
            </Button>
          </>
        }
      >
        <Textarea label="Reason (optional)" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The budget is too high for us this year." />
      </Modal>
    </>
  )
}

export default function CustomerInquiryDetail() {
  const { id } = useParams()
  const { inquiry, missing } = useInquiry(id)
  const fees = useFees()
  const { sendMessage, cancelInquiry } = useStore()
  const { pending, run, must } = useAction()
  useTitle(inquiry ? `${inquiry.ref} · ${inquiry.title}` : 'Inquiry')
  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')

  if (!inquiry) return missing ? <Navigate to="/app" replace /> : <PageSpinner />

  const s = inquiry.status
  const canCancel = s === 'submitted' || s === 'under_review'
  const paid = !!inquiry.customerCommissionPaidAt
  const direct = isDirect(inquiry)
  const noun = direct ? 'request' : 'inquiry'
  const Noun = direct ? 'Request' : 'Inquiry'

  const doCancel = async () => {
    const res = await run('cancel', () => cancelInquiry(inquiry.id, reason), `${Noun} ${inquiry.ref} cancelled`)
    if (res) setCancelOpen(false)
  }

  return (
    <>
      <Link to="/app" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-navy-900">
        <ArrowLeft className="size-4" /> My inquiries
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-slate-500">{inquiry.ref}</span>
            <StatusBadge status={s} />
          </div>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">{inquiry.title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {typeLabel(inquiry)} · Submitted {fmtDate(inquiry.createdAt)}
          </p>
        </div>
        {canCancel && (
          <Button variant="outline" onClick={() => setCancelOpen(true)}>
            <XCircle className="size-4" /> Cancel {noun}
          </Button>
        )}
      </div>

      <div className="card mt-6 p-5">
        <StatusStepper status={s} kind={inquiry.kind} />
        <div className="mt-5 flex items-start gap-3 rounded-xl bg-navy-50 p-3.5 text-sm text-navy-900">
          <Info className="mt-0.5 size-4 shrink-0 text-navy-600" />
          <p>{statusHint(inquiry, 'customer')}</p>
        </div>
      </div>

      {!direct && s === 'budget_proposed' && inquiry.proposedBudget != null && <BudgetOfferCard inquiry={inquiry} />}

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          {!direct && (inquiry.progress.length > 0 || s === 'approved' || s === 'in_progress' || s === 'completed') && (
            <Card>
              <CardHeader title="Progress" description="Updates, photos and videos from your construction team." action={<Hammer className="size-5 text-gold-600" />} />
              <CardBody>
                <ProgressFeed updates={inquiry.progress} emptyText="Your construction team will post the first update when work begins." />
              </CardBody>
            </Card>
          )}

          <ProjectDetails inquiry={inquiry} budgetLabel={direct ? undefined : 'Your budget range'} />

          <Card>
            <CardHeader title="Messages" description="Conversation with the Mumin Build Connect team." />
            <CardBody>
              <MessageThread messages={inquiry.messages} onSend={(t) => must('message', () => sendMessage(inquiry.id, t))} placeholder="Ask a question or share an update…" />
            </CardBody>
          </Card>
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-5">
          {direct && <DirectHandlingCard inquiry={inquiry} />}

          {direct && inquiry.customerCommission != null && (
            <Card className="overflow-hidden">
              <div className="h-2 bg-gradient-to-r from-gold-400 to-gold-600" />
              <CardHeader title="MBC service fee" description={inquiry.feeChargedAt ? `Set on ${fmtDate(inquiry.feeChargedAt)}` : undefined} action={<Wallet className="size-5 text-gold-600" />} />
              <CardBody className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-display text-3xl font-black text-navy-900">{fmtMoneyExact(inquiry.customerCommission)}</p>
                  {paid ? (
                    <Badge tone="green" dot>
                      Paid {fmtDate(inquiry.customerCommissionPaidAt)}
                    </Badge>
                  ) : (
                    <Badge tone="amber" dot>
                      Unpaid
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-slate-600">
                  {inquiry.customerCommissionRate != null && inquiry.dealAmount != null
                    ? `${fmtPct(inquiry.customerCommissionRate)} of the ${fmtMoney(inquiry.dealAmount)} purchase price.`
                    : 'Our fixed service fee for finding you a house to rent.'}
                </p>
                {!paid && <p className="text-xs text-slate-500">Our team will contact you about paying the service fee.</p>}
              </CardBody>
            </Card>
          )}

          {!direct && inquiry.approvedBudget != null && (
            <Card className="overflow-hidden">
              <div className="h-2 bg-gradient-to-r from-gold-400 to-gold-600" />
              <CardHeader title="Approved budget" description={inquiry.approvedAt ? `Agreed on ${fmtDate(inquiry.approvedAt)}` : undefined} action={<Wallet className="size-5 text-gold-600" />} />
              <CardBody className="space-y-4">
                <p className="font-display text-3xl font-black text-navy-900">{fmtMoney(inquiry.approvedBudget)}</p>
                {inquiry.customerCommission != null && (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3.5">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">MBC service fee ({fmtPct(inquiry.customerCommissionRate ?? fees.customerCommissionRate)})</p>
                      <p className="font-display text-lg font-bold text-navy-900">{fmtMoneyExact(inquiry.customerCommission)}</p>
                    </div>
                    {paid ? (
                      <Badge tone="green" dot>
                        Paid {fmtDate(inquiry.customerCommissionPaidAt)}
                      </Badge>
                    ) : (
                      <Badge tone="amber" dot>
                        Unpaid
                      </Badge>
                    )}
                  </div>
                )}
                {!paid && <p className="text-xs text-slate-500">Our team will contact you about paying the service fee.</p>}
              </CardBody>
            </Card>
          )}

          {!direct && (
            <Card>
              <CardHeader title="Your construction team" />
              <CardBody>
                <div className="flex items-start gap-4">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-navy-800 text-gold-400">
                    <HardHat className="size-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm text-slate-700">{TEAM_TEXT[s]}</p>
                    {s !== 'cancelled' && (
                      <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <BadgeCheck className="size-3.5" /> Vetted by Mumin Build Connect
                      </p>
                    )}
                  </div>
                </div>
                <p className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-navy-600" />
                  The MBC team is your single point of contact. Send us a message or WhatsApp us with any question about your project.
                </p>
                <ButtonAnchor href={WHATSAPP_URL} target="_blank" rel="noreferrer" variant="outline" size="sm" className="mt-3 w-full">
                  <SocialIcon name="whatsapp" className="size-4 text-emerald-600" /> WhatsApp the MBC team
                </ButtonAnchor>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Timeline" />
            <CardBody>
              <ActivityFeed activity={inquiry.activity} showBy={false} />
            </CardBody>
          </Card>
        </div>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={`Cancel this ${noun}?`}
        description={`You can always start a new ${noun} later.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelOpen(false)} disabled={!!pending}>
              Keep {noun}
            </Button>
            <Button variant="danger" onClick={() => void doCancel()} loading={pending === 'cancel'}>
              Cancel {noun}
            </Button>
          </>
        }
      >
        <Textarea label="Reason (optional)" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Let us know why, so we can improve." />
      </Modal>
    </>
  )
}
