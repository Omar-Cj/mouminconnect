import { Input, Select, Textarea } from '@/components/ui/Field'
import { LAND_USES, LAND_USE_LIST } from '@/lib/constants'
import type { LandUse } from '@/lib/types'
import { descriptionMin, type StepProps } from './draft'
import { LocationFields } from './Shared'

/** Land step: where, what for, how big, anything else. */
export function LandDetailsStep(props: StepProps) {
  const { draft, errors, set } = props
  return (
    <div className="space-y-6">
      <LocationFields {...props} districtLabel="Preferred district / area" />
      <div className="grid gap-5 sm:grid-cols-2">
        <Select label="What is the land for?" required value={draft.landUse} onChange={(e) => set('landUse', e.target.value as LandUse | '')} error={errors.landUse}>
          <option value="">Choose…</option>
          {LAND_USE_LIST.map((u) => (
            <option key={u} value={u}>
              {LAND_USES[u]}
            </option>
          ))}
        </Select>
        <Input
          label="Plot size wanted (m²)"
          type="number"
          min={1}
          inputMode="numeric"
          value={draft.plotSize}
          onChange={(e) => set('plotSize', e.target.value)}
          error={errors.plotSize}
          placeholder="e.g. 400"
          hint="Optional, approximate is fine."
        />
      </div>
      <Textarea
        label="Describe the land you are looking for"
        required
        rows={5}
        value={draft.description}
        onChange={(e) => set('description', e.target.value)}
        error={errors.description}
        hint={`${draft.description.trim().length} characters (at least ${descriptionMin('land')}). Mention road access, corner plot, title deeds or anything else that matters to you.`}
        placeholder="A plot near the main road with clear title deeds…"
      />
    </div>
  )
}
