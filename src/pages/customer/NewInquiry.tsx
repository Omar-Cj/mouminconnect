import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router'
import { ArrowLeft, ArrowRight, Check, Send } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/Misc'
import { errorMessage } from '@/lib/api'
import { KIND_PARAM } from '@/lib/constants'
import { cx } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import { parseKind } from '@/lib/inquiry'
import type { RequestKind } from '@/lib/types'
import { useStore } from '@/store/store-context'
import { useToast } from '@/store/toast-context'
import { BudgetStep } from './new-inquiry/BudgetStep'
import { ConstructionProjectStep, ConstructionSiteStep } from './new-inquiry/ConstructionSteps'
import { COPY, NO_KIND_COPY } from './new-inquiry/copy'
import { EMPTY, buildPayload, firstInvalidStep, initialDraft, saveDraft, stepsFor, validateStep, withKind, type Draft, type Errors } from './new-inquiry/draft'
import { KindStep } from './new-inquiry/KindStep'
import { LandDetailsStep } from './new-inquiry/LandSteps'
import { RentDetailsStep } from './new-inquiry/RentSteps'
import { ReviewStep } from './new-inquiry/ReviewStep'

/** Static class names so Tailwind can see them. */
const STEP_COLS: Record<number, string> = { 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5' }

export default function NewInquiry() {
  useTitle('New request')
  const { createInquiry } = useStore()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  // `?kind=` preselects a kind (overriding the saved draft's) and skips the kind step.
  const [urlKind] = useState<RequestKind | null>(() => parseKind(params.get(KIND_PARAM)))
  const [draft, setDraft] = useState<Draft>(() => initialDraft(urlKind))
  const [step, setStep] = useState(urlKind ? 1 : 0)
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)

  const steps = stepsFor(draft.kind)
  const current = steps[Math.min(step, steps.length - 1)]!
  const isLast = step >= steps.length - 1

  useEffect(() => saveDraft(draft), [draft])

  // The kind now lives in the draft: drop the query param so a reload restores the draft as the customer left it.
  useEffect(() => {
    if (params.has(KIND_PARAM)) {
      setParams(
        (p) => {
          p.delete(KIND_PARAM)
          return p
        },
        { replace: true },
      )
    }
  }, [params, setParams])

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }))
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }))
  }

  const chooseKind = (kind: RequestKind) => {
    setDraft((d) => withKind(d, kind))
    setErrors({})
  }

  const next = () => {
    const e = validateStep(draft, current.id)
    setErrors(e)
    if (Object.keys(e).length) return
    setStep((s) => Math.min(s + 1, steps.length - 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const back = () => {
    setErrors({})
    setStep((s) => Math.max(s - 1, 0))
  }

  const submit = async () => {
    if (busy || !draft.kind) return
    const invalid = firstInvalidStep(draft)
    setErrors(invalid.errors)
    if (invalid.index >= 0) {
      setStep(invalid.index)
      return
    }
    const payload = buildPayload(draft)
    if (!payload) return
    const copy = COPY[draft.kind]
    setBusy(true)
    let inquiry
    try {
      inquiry = await createInquiry(payload)
    } catch (err) {
      toast({ kind: 'error', title: `${draft.kind === 'construction' ? 'Inquiry' : 'Request'} not submitted`, description: errorMessage(err) })
      return
    } finally {
      setBusy(false)
    }
    saveDraft(null)
    setDraft(EMPTY)
    toast({ kind: 'success', title: copy.successTitle(inquiry.ref), description: copy.successDescription })
    navigate(`/app/inquiries/${inquiry.id}`, { replace: true })
  }

  const copy = draft.kind ? COPY[draft.kind] : null
  const stepProps = { draft, errors, set }

  return (
    <>
      <PageHeader eyebrow={`Step ${step + 1} of ${steps.length}`} title={copy?.heading ?? NO_KIND_COPY.heading} description={copy?.intro ?? NO_KIND_COPY.intro} />

      <ol className={cx('mb-8 grid gap-2', STEP_COLS[steps.length] ?? 'grid-cols-4')} aria-label="Form steps">
        {steps.map((s, i) => (
          <li key={s.id} aria-current={i === step ? 'step' : undefined}>
            <div className={cx('h-1.5 rounded-full', i < step ? 'bg-gold-500' : i === step ? 'bg-navy-700' : 'bg-slate-200')} />
            <p className={cx('mt-2 hidden text-xs sm:block', i <= step ? 'font-semibold text-navy-900' : 'text-slate-500')}>{s.label}</p>
          </li>
        ))}
      </ol>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="card p-6 sm:p-8 lg:col-span-8">
          {current.id === 'kind' && <KindStep value={draft.kind} onChange={chooseKind} error={errors.kind} />}
          {current.id === 'project' && <ConstructionProjectStep {...stepProps} />}
          {current.id === 'site' && <ConstructionSiteStep {...stepProps} />}
          {current.id === 'land' && <LandDetailsStep {...stepProps} />}
          {current.id === 'rent' && <RentDetailsStep {...stepProps} />}
          {current.id === 'budget' && draft.kind && <BudgetStep {...stepProps} kind={draft.kind} />}
          {current.id === 'review' && draft.kind && <ReviewStep {...stepProps} kind={draft.kind} />}

          <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-6">
            {step > 0 ? (
              <Button variant="ghost" onClick={back}>
                <ArrowLeft className="size-4" /> Back
              </Button>
            ) : (
              <Link to="/app" className="inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-slate-500 hover:bg-slate-50 hover:text-navy-900">
                Cancel
              </Link>
            )}
            {!isLast ? (
              <Button variant="primary" onClick={next}>
                Continue <ArrowRight className="size-4" />
              </Button>
            ) : (
              <Button variant="gold" size="lg" onClick={() => void submit()} loading={busy}>
                <Send className="size-4" /> {copy?.submitLabel ?? 'Submit'}
              </Button>
            )}
          </div>
        </div>

        <aside className="space-y-4 lg:col-span-4">
          <div className="card p-5">
            <h3 className="font-display text-sm font-bold text-navy-900">What happens next</h3>
            <ol className="mt-3 space-y-3 text-sm text-slate-600">
              {(copy?.nextSteps ?? NO_KIND_COPY.nextSteps).map((t, i) => (
                <li key={t} className="flex gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gold-100 text-xs font-bold text-gold-800">{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-2xl bg-navy-900 p-5 text-white">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Check className="size-4 text-gold-400" /> Your draft is saved automatically
            </p>
            <p className="mt-1 text-xs text-slate-300">You can leave and come back; your answers stay on this device until you submit.</p>
          </div>
        </aside>
      </div>
    </>
  )
}
