import { Input, Textarea } from '@/components/ui/Field'
import { ProjectTypeIcon } from '@/components/ui/ProjectTypeIcon'
import { PROJECT_TYPES, PROJECT_TYPE_LIST } from '@/lib/constants'
import { cx } from '@/lib/format'
import type { StepProps } from './draft'
import { LocationFields, Segmented } from './Shared'

const YES_NO = [
  { value: true, label: 'Yes' },
  { value: false, label: 'No' },
]

/** Construction step: project type, title, description. */
export function ConstructionProjectStep({ draft, errors, set }: StepProps) {
  return (
    <div className="space-y-6">
      <div>
        <p className="field-label">What do you want to build?</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PROJECT_TYPE_LIST.map((t) => {
            const active = draft.projectType === t
            return (
              <button
                key={t}
                type="button"
                onClick={() => set('projectType', t)}
                aria-pressed={active}
                className={cx(
                  'flex items-start gap-3 rounded-xl border p-3.5 text-left transition',
                  active ? 'border-navy-700 bg-navy-50 ring-4 ring-navy-500/10' : 'border-slate-200 hover:border-navy-300 hover:bg-slate-50',
                )}
              >
                <span className={cx('flex size-9 shrink-0 items-center justify-center rounded-lg', active ? 'bg-navy-800 text-gold-400' : 'bg-gold-100 text-gold-700')}>
                  <ProjectTypeIcon type={t} className="size-5" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-navy-900">{PROJECT_TYPES[t].label}</span>
                  <span className="block text-xs text-slate-500">{PROJECT_TYPES[t].labelSo}</span>
                </span>
              </button>
            )
          })}
        </div>
        {errors.projectType && <p className="field-error">{errors.projectType}</p>}
      </div>
      <Input label="Project title" required maxLength={200} value={draft.title} onChange={(e) => set('title', e.target.value)} error={errors.title} placeholder="e.g. Two-storey family villa in Jigjiga Yar" />
      <Textarea
        label="Describe your project"
        required
        rows={6}
        value={draft.description}
        onChange={(e) => set('description', e.target.value)}
        error={errors.description}
        hint={`${draft.description.trim().length} characters. Mention rooms, floors, style, special requirements and anything you already have (land, drawings, permits).`}
        placeholder="We want a four-bedroom villa with a majlis and separate kitchen…"
      />
    </div>
  )
}

/** Construction step: location, plot, floors, land and drawings. */
export function ConstructionSiteStep(props: StepProps) {
  const { draft, errors, set } = props
  return (
    <div className="space-y-6">
      <LocationFields {...props} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Input label="Plot size (m²)" type="number" min={1} inputMode="numeric" value={draft.plotSize} onChange={(e) => set('plotSize', e.target.value)} error={errors.plotSize} placeholder="e.g. 500" hint="Optional, approximate is fine." />
        <Input label="Number of floors" type="number" min={1} max={30} inputMode="numeric" value={draft.floors} onChange={(e) => set('floors', e.target.value)} error={errors.floors} placeholder="e.g. 2" hint="Optional." />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Segmented label="Do you already own the land / building?" value={draft.hasLand} options={YES_NO} onChange={(v) => set('hasLand', v)} />
        <Segmented label="Do you have drawings or a design?" value={draft.hasDesign} options={YES_NO} onChange={(v) => set('hasDesign', v)} hint="If not, we can start with a design and planning partner." />
      </div>
    </div>
  )
}
