import type { ReactNode } from 'react'
import type { Inquiry } from '@/lib/types'
import { FURNISHING, LAND_USES, RENT_PROPERTY_TYPES, TIMELINES } from '@/lib/constants'
import { fmtDate } from '@/lib/format'
import { budgetLabel as defaultBudgetLabel, fmtBudget } from '@/lib/inquiry'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DescriptionList } from '@/components/ui/Misc'

type Row = { label: string; value: ReactNode }

function rows(inquiry: Inquiry, budgetLabel: string): Row[] {
  const location: Row = { label: inquiry.kind === 'construction' ? 'Location' : 'Preferred area', value: inquiry.district ? `${inquiry.district}, ${inquiry.city}` : inquiry.city }
  const budget: Row = { label: budgetLabel, value: fmtBudget(inquiry) }
  const timeline: Row = { label: inquiry.kind === 'construction' ? 'Timeline' : 'Needed', value: TIMELINES[inquiry.timeline] }

  if (inquiry.kind === 'land') {
    return [
      location,
      budget,
      { label: 'Land use', value: inquiry.landUse ? LAND_USES[inquiry.landUse] : 'Not specified' },
      { label: 'Plot size wanted', value: inquiry.plotSize ? `${inquiry.plotSize} m²` : 'Not specified' },
      timeline,
    ]
  }
  if (inquiry.kind === 'rent') {
    return [
      location,
      budget,
      { label: 'Property type', value: inquiry.propertyType ? RENT_PROPERTY_TYPES[inquiry.propertyType] : 'Not specified' },
      { label: 'Bedrooms', value: inquiry.bedrooms ?? 'Not specified' },
      { label: 'Bathrooms', value: inquiry.bathrooms ?? 'Not specified' },
      { label: 'Furnishing', value: inquiry.furnishing ? FURNISHING[inquiry.furnishing] : 'Not specified' },
      timeline,
      { label: 'Move-in date', value: inquiry.preferredStart ? fmtDate(inquiry.preferredStart) : 'Flexible' },
    ]
  }
  return [
    location,
    budget,
    { label: 'Plot size', value: inquiry.plotSize ? `${inquiry.plotSize} m²` : 'Not specified' },
    { label: 'Floors', value: inquiry.floors ?? 'Not specified' },
    { label: 'Owns land / building', value: inquiry.hasLand ? 'Yes' : 'No' },
    { label: 'Has drawings', value: inquiry.hasDesign ? 'Yes' : 'No' },
    timeline,
    { label: 'Preferred start', value: inquiry.preferredStart ? fmtDate(inquiry.preferredStart) : 'Flexible' },
  ]
}

const TITLES = { construction: 'Project details', land: 'Land wanted', rent: 'House wanted' } as const

/** The request as the customer described it. `budgetLabel` overrides the per-kind default. */
export function ProjectDetails({ inquiry, budgetLabel }: { inquiry: Inquiry; budgetLabel?: string }) {
  return (
    <Card>
      <CardHeader title={TITLES[inquiry.kind]} />
      <CardBody>
        <DescriptionList items={rows(inquiry, budgetLabel ?? defaultBudgetLabel(inquiry.kind))} />
        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Description</p>
          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">{inquiry.description}</p>
        </div>
      </CardBody>
    </Card>
  )
}
