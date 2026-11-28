import { Input, Select } from '@/components/ui/Field'
import { CITIES } from '@/lib/constants'
import { cx } from '@/lib/format'
import type { StepProps } from './draft'

/** City + district, used by every kind. */
export function LocationFields({ draft, errors, set, districtLabel = 'District / area' }: StepProps & { districtLabel?: string }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Select label="City" required value={draft.city} onChange={(e) => set('city', e.target.value)} error={errors.city}>
        {CITIES.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </Select>
      <Input label={districtLabel} required value={draft.district} onChange={(e) => set('district', e.target.value)} error={errors.district} placeholder="e.g. Jigjiga Yar" />
    </div>
  )
}

/** A small segmented control (pill buttons in a grey track). */
export function Segmented<T extends string | boolean>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (v: T) => void
  hint?: string
}) {
  const cols: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' }
  return (
    <div>
      <p className="field-label">{label}</p>
      <div className={cx('grid gap-2 rounded-xl bg-slate-100 p-1', cols[options.length] ?? 'grid-cols-2')}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            onClick={() => onChange(o.value)}
            className={cx('h-9 rounded-lg px-1 text-sm font-semibold transition', value === o.value ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500 hover:text-navy-800')}
            aria-pressed={value === o.value}
          >
            {o.label}
          </button>
        ))}
      </div>
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  )
}
