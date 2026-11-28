import type { Inquiry } from '@/lib/types'
import { TIMELINES } from '@/lib/constants'
import { fmtDate, fmtRange } from '@/lib/format'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/Misc'

export function ProjectDetails({ inquiry, budgetLabel = 'Budget range' }: { inquiry: Inquiry; budgetLabel?: string }) {
  return (
    <Card>
      <CardHeader title="Project details" />
      <CardBody>
        <DescriptionList
          items={[
            { label: 'Location', value: inquiry.district ? `${inquiry.district}, ${inquiry.city}` : inquiry.city },
            { label: budgetLabel, value: fmtRange(inquiry.budgetMin, inquiry.budgetMax) },
            { label: 'Plot size', value: inquiry.plotSize ? `${inquiry.plotSize} m²` : 'Not specified' },
            { label: 'Floors', value: inquiry.floors ?? 'Not specified' },
            { label: 'Owns land / building', value: inquiry.hasLand ? 'Yes' : 'No' },
            { label: 'Has drawings', value: inquiry.hasDesign ? 'Yes' : 'No' },
            { label: 'Timeline', value: TIMELINES[inquiry.timeline] },
            { label: 'Preferred start', value: inquiry.preferredStart ? fmtDate(inquiry.preferredStart) : 'Flexible' },
          ]}
        />
        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Description</p>
          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">{inquiry.description}</p>
        </div>
      </CardBody>
    </Card>
  )
}
