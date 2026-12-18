import type { ReactNode } from 'react'
import { Checkbox } from '@/components/ui/Field'
import { DescriptionList } from '@/components/ui/Misc'
import { FURNISHING, LAND_USES, PROJECT_TYPES, RENT_PROPERTY_TYPES, REQUEST_KINDS, TIMELINES } from '@/lib/constants'
import { fmtDate, fmtRange } from '@/lib/format'
import type { RequestKind } from '@/lib/types'
import { useFees } from '@/store/store-context'
import { COPY } from './copy'
import { generatedTitle, type Draft, type StepProps } from './draft'

function plural(n: string, word: string): string {
  return `${n} ${word}${n === '1' ? '' : 's'}`
}

function rows(d: Draft, kind: RequestKind): Array<{ label: string; value: ReactNode }> {
  const location = `${d.district}, ${d.city}`
  const range = fmtRange(Number(d.budgetMin), Number(d.budgetMax))
  if (kind === 'land') {
    return [
      { label: 'Request', value: REQUEST_KINDS.land.label },
      { label: 'Title', value: generatedTitle(d) },
      { label: 'Land use', value: d.landUse ? LAND_USES[d.landUse] : 'n/a' },
      { label: 'Preferred area', value: location },
      { label: 'Plot size wanted', value: d.plotSize ? `${d.plotSize} m²` : 'Not specified' },
      { label: 'Price range', value: range },
      { label: 'Needed', value: TIMELINES[d.timeline] },
    ]
  }
  if (kind === 'rent') {
    return [
      { label: 'Request', value: REQUEST_KINDS.rent.label },
      { label: 'Title', value: generatedTitle(d) },
      { label: 'Property type', value: d.propertyType ? RENT_PROPERTY_TYPES[d.propertyType] : 'n/a' },
      { label: 'Preferred area', value: location },
      { label: 'Rooms', value: `${plural(d.bedrooms, 'bedroom')} · ${d.bathrooms ? plural(d.bathrooms, 'bathroom') : 'bathrooms not specified'}` },
      { label: 'Furnishing', value: FURNISHING[d.furnishing] },
      { label: 'Monthly rent', value: `${range} / month` },
      { label: 'Needed', value: `${TIMELINES[d.timeline]}${d.preferredStart ? ` · move in ${fmtDate(d.preferredStart)}` : ''}` },
    ]
  }
  return [
    { label: 'Project type', value: d.projectType ? PROJECT_TYPES[d.projectType].label : 'n/a' },
    { label: 'Title', value: d.title },
    { label: 'Location', value: location },
    { label: 'Plot / floors', value: `${d.plotSize ? `${d.plotSize} m²` : 'n/a'} · ${d.floors ? `${d.floors} floor${d.floors === '1' ? '' : 's'}` : 'n/a'}` },
    { label: 'Owns land / building', value: d.hasLand ? 'Yes' : 'No' },
    { label: 'Has drawings', value: d.hasDesign ? 'Yes' : 'No' },
    { label: 'Budget', value: range },
    { label: 'Timeline', value: `${TIMELINES[d.timeline]}${d.preferredStart ? ` · from ${fmtDate(d.preferredStart)}` : ''}` },
  ]
}

export function ReviewStep({ draft, errors, set, kind }: StepProps & { kind: RequestKind }) {
  const copy = COPY[kind]
  const fees = useFees()
  return (
    <div className="space-y-6">
      <DescriptionList items={rows(draft, kind)} />
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Description</p>
        <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{draft.description}</p>
      </div>
      <Checkbox checked={draft.agree} onChange={(e) => set('agree', e.target.checked)} error={errors.agree} label={copy.confirmLabel} description={copy.confirmDescription(fees)} />
    </div>
  )
}
