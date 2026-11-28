import { Input, Select, Textarea } from '@/components/ui/Field'
import { FURNISHING, FURNISHING_LIST, RENT_PROPERTY_TYPES, RENT_PROPERTY_TYPE_LIST, ROOM_LIMITS } from '@/lib/constants'
import type { RentPropertyType } from '@/lib/types'
import { descriptionMin, type StepProps } from './draft'
import { LocationFields, Segmented } from './Shared'

const FURNISHING_OPTIONS = FURNISHING_LIST.map((f) => ({ value: f, label: FURNISHING[f] }))

/** Rent step: where, what kind of property, rooms, furnishing. */
export function RentDetailsStep(props: StepProps) {
  const { draft, errors, set } = props
  return (
    <div className="space-y-6">
      <LocationFields {...props} districtLabel="Preferred district / area" />
      <div className="grid gap-5 sm:grid-cols-3">
        <Select label="Property type" required value={draft.propertyType} onChange={(e) => set('propertyType', e.target.value as RentPropertyType | '')} error={errors.propertyType}>
          <option value="">Choose…</option>
          {RENT_PROPERTY_TYPE_LIST.map((p) => (
            <option key={p} value={p}>
              {RENT_PROPERTY_TYPES[p]}
            </option>
          ))}
        </Select>
        <Input
          label="Bedrooms"
          required
          type="number"
          min={ROOM_LIMITS.min}
          max={ROOM_LIMITS.max}
          step={1}
          inputMode="numeric"
          value={draft.bedrooms}
          onChange={(e) => set('bedrooms', e.target.value)}
          error={errors.bedrooms}
          placeholder="e.g. 3"
        />
        <Input
          label="Bathrooms"
          type="number"
          min={ROOM_LIMITS.min}
          max={ROOM_LIMITS.max}
          step={1}
          inputMode="numeric"
          value={draft.bathrooms}
          onChange={(e) => set('bathrooms', e.target.value)}
          error={errors.bathrooms}
          placeholder="e.g. 2"
          hint="Optional."
        />
      </div>
      <Segmented label="Furnishing" value={draft.furnishing} options={FURNISHING_OPTIONS} onChange={(v) => set('furnishing', v)} />
      <Textarea
        label="Describe the house you are looking for"
        required
        rows={5}
        value={draft.description}
        onChange={(e) => set('description', e.target.value)}
        error={errors.description}
        hint={`${draft.description.trim().length} characters (at least ${descriptionMin('rent')}). Mention who will live there, parking, water, security or anything else that matters to you.`}
        placeholder="A quiet house for a family of five, with parking and a water tank…"
      />
    </div>
  )
}
