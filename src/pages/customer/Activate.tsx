import { useEffect, useState, type FormEvent } from 'react'
import { BadgeCheck, Clock, LogOut, Receipt, RefreshCw } from 'lucide-react'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { SocialIcon } from '@/components/brand/SocialIcons'
import { Button, ButtonAnchor } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { BRAND, WHATSAPP_URL } from '@/lib/constants'
import { fmtDateTime, fmtMoneyExact } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import { useAuth, useFees } from '@/store/store-context'
import { useAction } from '@/store/useAction'
import { useToast } from '@/store/toast-context'

/** How often the page asks the server whether the admin has approved the account. */
const POLL_MS = 30_000

/**
 * Shown to a customer whose registration fee has not been confirmed yet. It is
 * the only page they can open (see RequireAuth); once the admin approves the
 * account, RequireAuth sends them on to the portal.
 */
export default function Activate() {
  useTitle('Activate your account')
  const { user, submitFeePayment, refreshUser, logout } = useAuth()
  const { toast } = useToast()
  const { registrationFee } = useFees()
  const { pending, run } = useAction()
  const [reference, setReference] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)

  // pick up the approval without the customer having to reload
  useEffect(() => {
    const check = () => void refreshUser().catch(() => {})
    const timer = window.setInterval(check, POLL_MS)
    window.addEventListener('focus', check)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', check)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!user) return null
  const fee = fmtMoneyExact(user.feeAmount ?? registrationFee)
  const submitted = Boolean(user.feeReference) && !editing

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (reference.trim().length < 3) {
      setError('Enter the payment reference or the number you paid from.')
      return
    }
    setError(null)
    const u = await run('submit', () => submitFeePayment(reference), {
      title: 'Payment details sent',
      description: 'We will confirm your payment and open your account.',
    })
    if (u) {
      setEditing(false)
      setReference('')
    }
  }

  const checkNow = async () => {
    const u = await run('check', () => refreshUser())
    if (u && !u.approved) toast({ kind: 'info', title: 'Not confirmed yet', description: 'We will open your account as soon as the payment is confirmed.' })
  }

  return (
    <AuthLayout
      title={submitted ? 'Waiting for confirmation' : 'Activate your account'}
      subtitle={
        submitted
          ? 'Thank you. Our team is confirming your payment; your account opens as soon as it is approved.'
          : `One last step, ${user.name.split(' ')[0]}: pay the one-off ${fee} service fee. Once we confirm it, your account opens.`
      }
      footer={
        <button type="button" onClick={() => void logout()} className="inline-flex items-center gap-1.5 font-semibold text-navy-800 hover:underline">
          <LogOut className="size-4" /> Log out
        </button>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between rounded-2xl border border-gold-200 bg-gold-50 px-5 py-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-gold-700">Service fee</p>
            <p className="font-display text-3xl font-black text-navy-900">{fee}</p>
          </div>
          <p className="max-w-[11rem] text-right text-xs leading-relaxed text-slate-600">Paid once, when you register. It is separate from any fee on a construction project.</p>
        </div>

        {submitted ? (
          <>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                <Clock className="size-4 text-amber-600" /> Payment sent for confirmation
              </p>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Reference</dt>
                  <dd className="break-all text-right font-medium text-navy-900">{user.feeReference}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Sent</dt>
                  <dd className="text-right text-slate-700">{fmtDateTime(user.feeSubmittedAt)}</dd>
                </div>
              </dl>
              <button type="button" onClick={() => setEditing(true)} className="mt-3 text-xs font-semibold text-navy-800 hover:underline">
                Entered the wrong reference? Change it
              </button>
            </div>
            <Button variant="outline" size="lg" className="w-full" loading={pending === 'check'} onClick={() => void checkNow()}>
              <RefreshCw className="size-4" /> Check again
            </Button>
          </>
        ) : (
          <>
            <ol className="space-y-3 text-sm text-slate-700">
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white">1</span>
                <span>
                  Contact us on WhatsApp or call <span className="font-semibold text-navy-900">{BRAND.phone}</span> for the payment details, and pay {fee}.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white">2</span>
                <span>Enter the payment reference (or the number you paid from) below.</span>
              </li>
              <li className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white">3</span>
                <span>We confirm the payment and open your account, usually within one working day.</span>
              </li>
            </ol>
            <form onSubmit={submit} noValidate className="space-y-4">
              <Input
                label="Payment reference"
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                error={error ?? undefined}
                maxLength={120}
                placeholder="Transaction ID or the number you paid from"
                leading={<Receipt className="size-4" />}
              />
              <Button type="submit" variant="gold" size="lg" className="w-full" loading={pending === 'submit'}>
                <BadgeCheck className="size-4" /> I have paid
              </Button>
              {editing && (
                <button type="button" onClick={() => setEditing(false)} className="block w-full text-center text-sm font-semibold text-slate-500 hover:text-navy-900">
                  Keep the reference I already sent
                </button>
              )}
            </form>
          </>
        )}

        <ButtonAnchor href={WHATSAPP_URL} target="_blank" rel="noreferrer" variant="subtle" size="lg" className="w-full">
          <SocialIcon name="whatsapp" className="size-4" /> WhatsApp the MBC team
        </ButtonAnchor>
      </div>
    </AuthLayout>
  )
}
