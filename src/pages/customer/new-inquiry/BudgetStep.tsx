import { Input, Select } from '@/components/ui/Field'
import { BUDGET_PRESETS_BY_KIND, TIMELINES } from '@/lib/constants'
import { cx } from '@/lib/format'
import type { RequestKind, Timeline } from '@/lib/types'
import type { StepProps } from './draft'

const TEXT: Record<
  RequestKind,
  { range: string; hint?: string; step: number; minPlaceholder: string; maxPlaceholder: string; timeline: string; date: string | null; suffix?: string }
> = {
  construction: { range: 'Budget range (USD)', step: 500, minPlaceholder: '20000', maxPlaceholder: '50000', timeline: 'When do you want to start?', date: 'Preferred start date' },
  land: { range: 'Price range (USD)', hint: 'The total price you are willing to pay for the plot.', step: 500, minPlaceholder: '10000', maxPlaceholder: '25000', timeline: 'When do you want to buy?', date: null },
  rent: {
    range: 'Monthly rent (USD per month)',
    hint: 'What you can pay each month, not the total for the year.',
    step: 10,
    minPlaceholder: '200',
    maxPlaceholder: '400',
    timeline: 'When do you need the house?',
    date: 'Move-in date',
    suffix: '/ month',
  },
}

/** Budget & timeline (construction) or Budget & timing (land, rent). */
export function BudgetStep({ draft, errors, set, kind }: StepProps & { kind: RequestKind }) {
  const t = TEXT[kind]
  const trailing = t.suffix ? <span className="pr-1 text-xs font-semibold text-slate-400">/mo</span> : undefined
  return (
    <div className="space-y-6">
      <div>
        <p className="field-label">{t.range}</p>
        <div className="flex flex-wrap gap-2">
          {BUDGET_PRESETS_BY_KIND[kind].map((p) => {
            const active = Number(draft.budgetMin) === p.min && Number(draft.budgetMax) === p.max
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  set('budgetMin', String(p.min))
                  set('budgetMax', String(p.max))
                }}
                aria-pressed={active}
                className={cx('rounded-full border px-3.5 py-1.5 text-sm font-semibold transition', active ? 'border-navy-700 bg-navy-800 text-white' : 'border-slate-300 text-slate-700 hover:border-navy-400')}
              >
                {p.label}
                {t.suffix && <span className={cx('ml-1 text-xs font-medium', active ? 'text-navy-100' : 'text-slate-400')}>{t.suffix}</span>}
              </button>
            )
          })}
        </div>
        {t.hint && <p className="field-hint">{t.hint}</p>}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label="Minimum"
          required
          type="number"
          min={0}
          step={t.step}
          inputMode="numeric"
          value={draft.budgetMin}
          onChange={(e) => set('budgetMin', e.target.value)}
          error={errors.budgetMin}
          leading={<span className="text-sm font-semibold">$</span>}
          trailing={trailing}
          placeholder={t.minPlaceholder}
        />
        <Input
          label="Maximum"
          required
          type="number"
          min={0}
          step={t.step}
          inputMode="numeric"
          value={draft.budgetMax}
          onChange={(e) => set('budgetMax', e.target.value)}
          error={errors.budgetMax}
          leading={<span className="text-sm font-semibold">$</span>}
          trailing={trailing}
          placeholder={t.maxPlaceholder}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Select label={t.timeline} value={draft.timeline} onChange={(e) => set('timeline', e.target.value as Timeline)}>
          {(Object.keys(TIMELINES) as Timeline[]).map((tl) => (
            <option key={tl} value={tl}>
              {TIMELINES[tl]}
            </option>
          ))}
        </Select>
        {t.date && <Input label={t.date} type="date" value={draft.preferredStart} onChange={(e) => set('preferredStart', e.target.value)} hint="Optional." />}
      </div>
    </div>
  )
}
