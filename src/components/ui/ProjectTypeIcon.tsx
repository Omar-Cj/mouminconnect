import { Building2, HardHat, Home, KeyRound, MapPinned, PencilRuler, Store, Wrench, type LucideProps } from 'lucide-react'
import type { Inquiry, ProjectType, RequestKind } from '@/lib/types'

const icons: Record<ProjectType, React.ComponentType<LucideProps>> = {
  villa: Home,
  apartment: Building2,
  commercial: Store,
  renovation: Wrench,
  design: PencilRuler,
}

const kindIcons: Record<RequestKind, React.ComponentType<LucideProps>> = {
  construction: HardHat,
  land: MapPinned,
  rent: KeyRound,
}

export function ProjectTypeIcon({ type, ...rest }: { type: ProjectType } & LucideProps) {
  const Icon = icons[type]
  return <Icon {...rest} />
}

/** Icon for a request kind: construction, land or rent. */
export function KindIcon({ kind, ...rest }: { kind: RequestKind } & LucideProps) {
  const Icon = kindIcons[kind]
  return <Icon {...rest} />
}

/** The right icon for any inquiry: the project type for construction, the kind icon for land and rent. */
export function InquiryIcon({ inquiry, ...rest }: { inquiry: Pick<Inquiry, 'kind' | 'projectType'> } & LucideProps) {
  const Icon = (inquiry.kind === 'construction' && inquiry.projectType ? icons[inquiry.projectType] : undefined) ?? kindIcons[inquiry.kind] ?? HardHat
  return <Icon {...rest} />
}
