import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { ArrowLeft, CheckCircle2, Hammer, Info, Lock, Scale, ThumbsDown, Wallet } from 'lucide-react'
import { ActivityFeed } from '@/components/ui/ActivityFeed'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Input, Textarea } from '@/components/ui/Field'
import { MessageThread } from '@/components/ui/MessageThread'
import { StatusStepper } from '@/components/ui/Misc'
import { Modal } from '@/components/ui/Modal'
import { PageSpinner } from '@/components/inquiry/PageSpinner'
import { ProgressComposer } from '@/components/inquiry/ProgressComposer'
import { ProgressFeed } from '@/components/inquiry/ProgressFeed'
import { ProjectDetails } from '@/components/inquiry/ProjectDetails'
import { STATUS } from '@/lib/constants'
import { typeLabel } from '@/lib/inquiry'
import { cx, fmtDate, fmtMoney, fmtMoneyExact, fmtPct, fmtRange } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import type { Inquiry } from '@/lib/types'
import { useFees, useStore, type DecisionAction } from '@/store/store-context'
import { useAction } from '@/store/useAction'
import { useInquiry } from '@/store/useInquiry'

const OPTIONS: Array<{ key: DecisionAction; label: string; hint: string; icon: typeof CheckCircle2 }> = [
  { key: 'approve', label: 'Approve', hint: 'Build within the client’s range', icon: CheckCircle2 },
  { key: 'adjust', label: 'Adjust budget', hint: 'Propose an amount outside the range', icon: Scale },
  { key: 'reject', label: 'Decline', hint: 'Not a fit for your company', icon: ThumbsDown },
]

function DecisionPanel({ inquiry }: { inquiry: Inquiry }) {
  const { decide } = useStore()
  const rate = useFees().companyCommissionRate ?? 0
  const fee = (n: number) => Math.round(n * rate * 100) / 100
  const { pending, run } = useAction()
  const [action, setAction] = useState<DecisionAction>('approve')
  const [amountText, setAmountText] = useState(String(inquiry.budgetMax))
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)

  const amount = Number(amountText)
  const validAmount = amountText.trim() !== '' && Number.isFinite(amount) && amount > 0
  const inRange = validAmount && amount >= inquiry.budgetMin && amount <= inquiry.budgetMax

  const choose = (a: DecisionAction) => {
    setAction(a)
    setError(null)
    if (a === 'approve') setAmountText(String(inquiry.budgetMax))
    if (a === 'adjust') setAmountText('')
  }

  const validate = (): string | null => {
    if (action !== 'reject') {
      if (!validAmount) return 'Enter an amount in USD.'
      if (action === 'approve' && !inRange) return `To approve, the amount must be within ${fmtRange(inquiry.budgetMin, inquiry.budgetMax)}. Use “Adjust budget” for any other amount.`
      if (action === 'adjust' && inRange) return 'This amount is inside the client’s range, so you can simply approve it.'
    }
    if ((action === 'adjust' || action === 'reject') && reason.trim().length < 5) return action === 'adjust' ? 'Explain why the budget needs to change.' : 'Tell MBC why you are declining.'
    return null
  }

  const review = () => {
    const e = validate()
    setError(e)
    if (!e) setConfirm(true)
  }

  const submit = async () => {
    const res = await run(
      'decide',
      () => decide(inquiry.id, action, action === 'reject' ? undefined : amount, action === 'approve' ? undefined : reason),
      action === 'approve'
        ? { title: 'Project approved', description: 'You can now post progress updates.' }
        : action === 'adjust'
          ? { title: 'Budget proposal sent', description: 'MBC will share it with the client.' }
          : { title: 'Project declined', description: 'MBC has been informed.' },
    )
    if (res) setConfirm(false)
  }

  return (
    <section className="mt-6 overflow-hidden rounded-2xl border-2 border-gold-300 bg-gradient-to-br from-gold-50 via-white to-navy-50 shadow-lift" aria-labelledby="decision-title">
      <div className="p-5 sm:p-6">
        <Badge tone="gold" dot>
          Decision needed
        </Badge>
        <h2 id="decision-title" className="mt-2 font-display text-xl font-extrabold text-navy-900 sm:text-2xl">
          Your decision on this project
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          The client’s budget range is <strong>{fmtRange(inquiry.budgetMin, inquiry.budgetMax)}</strong>.
        </p>

        <div className="mt-4 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Decision">
          {OPTIONS.map((o) => {
            const active = action === o.key
            return (
              <button
                key={o.key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => choose(o.key)}
                className={cx(
                  'flex items-start gap-3 rounded-xl border bg-white p-3.5 text-left transition',
                  active ? (o.key === 'reject' ? 'border-red-400 ring-4 ring-red-500/10' : 'border-navy-700 ring-4 ring-navy-500/10') : 'border-slate-200 hover:border-navy-300',
                )}
              >
                <o.icon className={cx('mt-0.5 size-5 shrink-0', o.key === 'reject' ? 'text-red-600' : 'text-navy-700')} />
                <span>
                  <span className="block text-sm font-bold text-navy-900">{o.label}</span>
                  <span className="block text-xs text-slate-500">{o.hint}</span>
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {action !== 'reject' && (
            <div>
              <Input
                label={action === 'approve' ? 'Approved budget (USD)' : 'Proposed budget (USD)'}
                type="number"
                min={1}
                step={100}
                inputMode="numeric"
                required
                value={amountText}
                onChange={(e) => {
                  setAmountText(e.target.value)
                  setError(null)
                }}
                leading={<span className="text-sm font-semibold">$</span>}
                hint={action === 'approve' ? `Between ${fmtMoney(inquiry.budgetMin)} and ${fmtMoney(inquiry.budgetMax)}.` : `Below ${fmtMoney(inquiry.budgetMin)} or above ${fmtMoney(inquiry.budgetMax)}. The client must accept it.`}
              />
              <div className="mt-3 flex items-center justify-between rounded-xl bg-navy-900 px-4 py-3 text-white">
                <span className="text-sm">Your MBC commission ({fmtPct(rate)})</span>
                <span className="font-display text-lg font-black text-gold-400">{validAmount ? fmtMoneyExact(fee(amount)) : '—'}</span>
              </div>
            </div>
          )}
          {action !== 'approve' && (
            <Textarea
              label={action === 'adjust' ? 'Reason for the new budget' : 'Reason for declining'}
              required
              rows={action === 'reject' ? 3 : 5}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value)
                setError(null)
              }}
              placeholder={action === 'adjust' ? 'e.g. The plot needs a deeper foundation and steel prices have risen…' : 'e.g. We are fully booked until next year.'}
              hint={action === 'adjust' ? 'Shared with the client through MBC.' : 'Only MBC sees this.'}
              className={action === 'reject' ? 'sm:col-span-2' : undefined}
            />
          )}
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end">
          <Button variant={action === 'reject' ? 'danger' : 'gold'} size="lg" onClick={review} disabled={!!pending}>
            {action === 'approve' ? 'Approve project' : action === 'adjust' ? 'Send budget proposal' : 'Decline project'}
          </Button>
        </div>
      </div>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title={action === 'approve' ? `Approve at ${fmtMoney(amount)}?` : action === 'adjust' ? `Propose ${fmtMoney(amount)} to the client?` : 'Decline this project?'}
        description={
          action === 'approve'
            ? 'The budget is agreed immediately and the project moves to your active list.'
            : action === 'adjust'
              ? 'The client will be asked to accept or decline your proposal.'
              : 'The project goes back to MBC and disappears from your list.'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)} disabled={!!pending}>
              Back
            </Button>
            <Button variant={action === 'reject' ? 'danger' : 'gold'} onClick={() => void submit()} loading={pending === 'decide'}>
              Confirm
            </Button>
          </>
        }
      >
        {action === 'reject' ? (
          <p className="whitespace-pre-line text-sm text-slate-700">“{reason.trim()}”</p>
        ) : (
          <ul className="space-y-2 text-sm text-slate-700">
            <li className="flex justify-between gap-4">
              <span>{action === 'approve' ? 'Approved budget' : 'Proposed budget'}</span> <strong>{fmtMoney(amount)}</strong>
            </li>
            <li className="flex justify-between gap-4">
              <span>Your MBC commission ({fmtPct(rate)})</span> <strong>{fmtMoneyExact(fee(amount))}</strong>
            </li>
            {action === 'adjust' && (
              <li className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                Reason: <span className="whitespace-pre-line">{reason.trim()}</span>
              </li>
            )}
          </ul>
        )}
      </Modal>
    </section>
  )
}

export default function CompanyInquiryDetail() {
  const { id } = useParams()
  const { inquiry, missing } = useInquiry(id)
  const { sendMessage, postProgress } = useStore()
  const { must } = useAction()
  useTitle(inquiry ? `${inquiry.ref} · ${inquiry.title}` : 'Inquiry')

  if (!inquiry) return missing ? <Navigate to="/company/inquiries" replace /> : <PageSpinner />

  const s = inquiry.status
  const canPost = s === 'approved' || s === 'in_progress'
  const lastStage = [...inquiry.progress].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.stage

  return (
    <>
      <Link to="/company/inquiries" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-navy-900">
        <ArrowLeft className="size-4" /> All inquiries
      </Link>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold text-slate-500">{inquiry.ref}</span>
          <StatusBadge status={s} />
        </div>
        <h1 className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">{inquiry.title}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {typeLabel(inquiry)} · Received {fmtDate(inquiry.createdAt)}
        </p>
      </div>

      <div className="card mt-6 p-5">
        <StatusStepper status={s} offerLabel="Waiting on client" />
        <div className="mt-5 flex items-start gap-3 rounded-xl bg-navy-50 p-3.5 text-sm text-navy-900">
          <Info className="mt-0.5 size-4 shrink-0 text-navy-600" />
          <p>{STATUS[s].companyHint}</p>
        </div>
      </div>

      {s === 'assigned' && <DecisionPanel inquiry={inquiry} />}

      {s === 'budget_proposed' && (
        <div className="mt-6 rounded-2xl border border-violet-200 bg-violet-50 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">Your proposal</p>
          <p className="mt-1 font-display text-2xl font-black text-navy-900">{fmtMoney(inquiry.proposedBudget ?? 0)}</p>
          <p className="text-sm text-slate-600">Client range {fmtRange(inquiry.budgetMin, inquiry.budgetMax)} · waiting for the client to accept or decline.</p>
          {inquiry.proposedReason && <p className="mt-2 whitespace-pre-line text-sm text-slate-700">“{inquiry.proposedReason}”</p>}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          {canPost && (
            <Card>
              <CardHeader title="Post a progress update" description="The client sees it as an update from “Your construction team”." action={<Hammer className="size-5 text-gold-600" />} />
              <CardBody>
                <ProgressComposer
                  defaultStage={lastStage}
                  onSubmit={(input) => must('progress', () => postProgress(inquiry.id, input), { title: 'Update posted', description: 'The client can see it now.' })}
                />
              </CardBody>
            </Card>
          )}

          {(canPost || inquiry.progress.length > 0) && (
            <Card>
              <CardHeader title="Progress updates" />
              <CardBody>
                <ProgressFeed updates={inquiry.progress} emptyText="Post your first update when work starts." />
              </CardBody>
            </Card>
          )}

          <ProjectDetails inquiry={inquiry} budgetLabel="Client’s budget range" />

          <Card>
            <CardHeader title="Messages with MBC" description="Questions about the project go through the Mumin Build Connect team." />
            <CardBody>
              <MessageThread messages={inquiry.messages} onSend={(t) => must('message', () => sendMessage(inquiry.id, t))} placeholder="Ask MBC a question about this project…" />
            </CardBody>
          </Card>
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-5">
          {inquiry.approvedBudget != null && (
            <Card className="overflow-hidden">
              <div className="h-2 bg-gradient-to-r from-gold-400 to-gold-600" />
              <CardHeader title="Agreed budget" description={inquiry.approvedAt ? `Agreed ${fmtDate(inquiry.approvedAt)}` : undefined} action={<Wallet className="size-5 text-gold-600" />} />
              <CardBody className="space-y-3">
                <p className="font-display text-3xl font-black text-navy-900">{fmtMoney(inquiry.approvedBudget)}</p>
                {inquiry.companyCommission != null && (
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3.5">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your MBC commission ({fmtPct(inquiry.companyCommissionRate ?? 0)})</p>
                      <p className="font-display text-lg font-bold text-navy-900">{fmtMoneyExact(inquiry.companyCommission)}</p>
                    </div>
                    {inquiry.companyCommissionPaidAt ? (
                      <Badge tone="green" dot>
                        Paid {fmtDate(inquiry.companyCommissionPaidAt)}
                      </Badge>
                    ) : (
                      <Badge tone="amber" dot>
                        Unpaid
                      </Badge>
                    )}
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Client" />
            <CardBody>
              <div className="flex items-start gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
                  <Lock className="size-5" />
                </span>
                <p className="text-sm text-slate-600">
                  Client contact details are kept private by Mumin Build Connect. The project is in <strong>{inquiry.district ? `${inquiry.district}, ` : ''}{inquiry.city}</strong>. Send any question for the client through the MBC messages.
                </p>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Activity" />
            <CardBody>
              <ActivityFeed activity={inquiry.activity} />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  )
}
