/**
 * Pure logic for the new-request wizard: the draft shape, localStorage
 * persistence, per-kind steps, validation, title generation and the API
 * payload. No JSX here (react-refresh only allows components in .tsx files).
 */
import { DRAFT_KEY, ROOM_LIMITS } from '@/lib/constants'
import { parseKind } from '@/lib/inquiry'
import type { Furnishing, LandUse, NewInquiryInput, ProjectType, RentPropertyType, RequestKind, Timeline } from '@/lib/types'

export interface Draft {
  /** '' until the customer picks one on the first step. */
  kind: RequestKind | ''
  // construction
  projectType: ProjectType | ''
  title: string
  floors: string
  hasLand: boolean
  hasDesign: boolean
  // land
  landUse: LandUse | ''
  // rent
  propertyType: RentPropertyType | ''
  bedrooms: string
  bathrooms: string
  furnishing: Furnishing
  // shared
  description: string
  city: string
  district: string
  /** Construction: the plot. Land: the wanted plot size. Unused for rent. */
  plotSize: string
  /** Construction: project total. Land: purchase price. Rent: per month. Cleared when the kind changes. */
  budgetMin: string
  budgetMax: string
  timeline: Timeline
  /** Rent: move-in date. */
  preferredStart: string
  agree: boolean
}

export type Errors = Partial<Record<keyof Draft, string>>
export type SetField = <K extends keyof Draft>(key: K, value: Draft[K]) => void

/** Props every step component receives. */
export interface StepProps {
  draft: Draft
  errors: Errors
  set: SetField
}

export const EMPTY: Draft = {
  kind: '',
  projectType: '',
  title: '',
  floors: '',
  hasLand: true,
  hasDesign: false,
  landUse: '',
  propertyType: '',
  bedrooms: '',
  bathrooms: '',
  furnishing: 'any',
  description: '',
  city: 'Hargeisa',
  district: '',
  plotSize: '',
  budgetMin: '',
  budgetMax: '',
  timeline: 'flexible',
  preferredStart: '',
  agree: false,
}

// ---------- persistence ----------

/** The wizard draft is the only thing kept in the browser, so an unfinished request survives a reload. */
export function loadDraft(): Draft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (raw) {
      const saved = JSON.parse(raw) as Partial<Draft>
      return { ...EMPTY, ...saved, kind: parseKind(saved.kind) ?? '' }
    }
  } catch {
    /* storage unavailable or malformed */
  }
  return EMPTY
}

export function saveDraft(d: Draft | null) {
  try {
    if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify(d))
    else localStorage.removeItem(DRAFT_KEY)
  } catch {
    /* storage unavailable: the draft just stays in memory */
  }
}

/**
 * Switch the draft to another kind. Shared fields (city, district,
 * description, timeline) stay; the budget is cleared because rent is monthly
 * and the other kinds are totals, and the confirmation must be given again.
 */
export function withKind(d: Draft, kind: RequestKind): Draft {
  if (d.kind === kind) return d
  return { ...d, kind, budgetMin: '', budgetMax: '', agree: false }
}

/** Initial wizard state: the saved draft, with `?kind=` (if valid) overriding its kind. */
export function initialDraft(urlKind: RequestKind | null): Draft {
  const d = loadDraft()
  return urlKind ? withKind(d, urlKind) : d
}

// ---------- steps ----------

export type StepId = 'kind' | 'project' | 'site' | 'land' | 'rent' | 'budget' | 'review'

export interface Step {
  id: StepId
  label: string
}

const KIND_STEP: Step = { id: 'kind', label: 'What do you need?' }

export const STEPS_BY_KIND: Record<RequestKind, Step[]> = {
  construction: [KIND_STEP, { id: 'project', label: 'Project' }, { id: 'site', label: 'Location & site' }, { id: 'budget', label: 'Budget & timeline' }, { id: 'review', label: 'Review' }],
  land: [KIND_STEP, { id: 'land', label: 'Land details' }, { id: 'budget', label: 'Budget & timing' }, { id: 'review', label: 'Review' }],
  rent: [KIND_STEP, { id: 'rent', label: 'House details' }, { id: 'budget', label: 'Budget & timing' }, { id: 'review', label: 'Review' }],
}

/** Shown before a kind is picked. */
const PLACEHOLDER_STEPS: Step[] = [KIND_STEP, { id: 'project', label: 'Details' }, { id: 'budget', label: 'Budget & timing' }, { id: 'review', label: 'Review' }]

export function stepsFor(kind: RequestKind | ''): Step[] {
  return kind ? STEPS_BY_KIND[kind] : PLACEHOLDER_STEPS
}

// ---------- validation (limits match the backend validators) ----------

const DESCRIPTION_MIN: Record<RequestKind, number> = { construction: 30, land: 10, rent: 10 }

export function descriptionMin(kind: RequestKind): number {
  return DESCRIPTION_MIN[kind]
}

function isRoomCount(v: string): boolean {
  const n = Number(v)
  return v.trim() !== '' && Number.isInteger(n) && n >= ROOM_LIMITS.min && n <= ROOM_LIMITS.max
}

function validateLocation(d: Draft, e: Errors) {
  if (!d.city) e.city = 'Select a city.'
  if (d.district.trim().length < 2) e.district = 'Enter the district or area.'
}

function validateDescription(d: Draft, kind: RequestKind, e: Errors, what: string) {
  const min = DESCRIPTION_MIN[kind]
  if (d.description.trim().length < min) e.description = `Describe ${what} in at least ${min} characters.`
}

export function validateStep(d: Draft, step: StepId): Errors {
  const e: Errors = {}
  const kind = d.kind
  if (step === 'kind') {
    if (!kind) e.kind = 'Choose what you need.'
    return e
  }
  if (!kind) return e
  switch (step) {
    case 'project':
      if (!d.projectType) e.projectType = 'Choose the type of project.'
      if (d.title.trim().length < 4) e.title = 'Give your project a short title (at least 4 characters).'
      validateDescription(d, kind, e, 'what you want to build')
      break
    case 'site':
      validateLocation(d, e)
      if (d.plotSize && Number(d.plotSize) <= 0) e.plotSize = 'Enter a positive number.'
      if (d.floors && (Number(d.floors) <= 0 || Number(d.floors) > 30)) e.floors = 'Enter a number between 1 and 30.'
      break
    case 'land':
      validateLocation(d, e)
      if (!d.landUse) e.landUse = 'Choose what the land is for.'
      if (d.plotSize && !(Number(d.plotSize) > 0)) e.plotSize = 'Enter a positive number.'
      validateDescription(d, kind, e, 'the land you are looking for')
      break
    case 'rent':
      validateLocation(d, e)
      if (!d.propertyType) e.propertyType = 'Choose the type of property.'
      if (!isRoomCount(d.bedrooms)) e.bedrooms = `Enter a whole number between ${ROOM_LIMITS.min} and ${ROOM_LIMITS.max}.`
      if (d.bathrooms.trim() && !isRoomCount(d.bathrooms)) e.bathrooms = `Enter a whole number between ${ROOM_LIMITS.min} and ${ROOM_LIMITS.max}.`
      validateDescription(d, kind, e, 'the house you are looking for')
      break
    case 'budget': {
      const min = Number(d.budgetMin)
      const max = Number(d.budgetMax)
      const noun = kind === 'rent' ? 'monthly rent' : kind === 'land' ? 'price' : 'budget'
      if (!d.budgetMin || !(min > 0)) e.budgetMin = `Enter your minimum ${noun}.`
      if (!d.budgetMax || !(max > 0)) e.budgetMax = `Enter your maximum ${noun}.`
      else if (max < min) e.budgetMax = 'Maximum must be at least the minimum.'
      break
    }
    case 'review':
      if (!d.agree) e.agree = 'Please confirm to submit your request.'
      break
  }
  return e
}

/** Index of the first step with errors, or -1 when the whole draft is valid. */
export function firstInvalidStep(d: Draft): { index: number; errors: Errors } {
  const steps = stepsFor(d.kind)
  for (let i = 0; i < steps.length; i++) {
    const errors = validateStep(d, steps[i]!.id)
    if (Object.keys(errors).length) return { index: i, errors }
  }
  return { index: -1, errors: {} }
}

// ---------- title + payload ----------

const TITLE_MAX = 200

const LAND_TITLE: Record<LandUse, string> = {
  residential: 'Residential land',
  commercial: 'Commercial land',
  agricultural: 'Farm land',
  mixed: 'Mixed-use land',
}

const RENT_NOUN: Record<RentPropertyType, string> = {
  house: 'house',
  villa: 'villa',
  apartment: 'apartment',
  room: 'room',
}

function place(d: Draft): string {
  const district = d.district.trim()
  if (d.city === 'Other' || !d.city) return district
  return district ? `${district}, ${d.city}` : d.city
}

/**
 * Land and rent do not ask for a title, so one is generated:
 * "Residential land in Jigjiga Yar, Hargeisa", "3-bedroom house to rent in Jigjiga Yar, Hargeisa",
 * "Room to rent in Jigjiga Yar, Hargeisa". Construction uses the customer's title.
 */
export function generatedTitle(d: Draft): string {
  let title: string
  if (d.kind === 'land') {
    title = `${d.landUse ? LAND_TITLE[d.landUse] : 'Land'} in ${place(d)}`
  } else if (d.kind === 'rent') {
    const noun = d.propertyType ? RENT_NOUN[d.propertyType] : 'house'
    const beds = Number(d.bedrooms)
    title =
      d.propertyType === 'room' || !(beds > 0)
        ? `${noun.charAt(0).toUpperCase()}${noun.slice(1)} to rent in ${place(d)}`
        : `${beds}-bedroom ${noun} to rent in ${place(d)}`
  } else {
    title = d.title.trim()
  }
  return title.slice(0, TITLE_MAX)
}

/** Every NewInquiryInput key; fields that do not belong to the kind go as null/false. Null when no kind is chosen. */
export function buildPayload(d: Draft): NewInquiryInput | null {
  const kind = d.kind
  if (!kind) return null
  const shared = {
    kind,
    title: generatedTitle(d),
    description: d.description.trim(),
    city: d.city,
    district: d.district.trim(),
    budgetMin: Number(d.budgetMin),
    budgetMax: Number(d.budgetMax),
    timeline: d.timeline,
    preferredStart: d.preferredStart || null,
  }
  const none = { projectType: null, floors: null, hasLand: false, hasDesign: false, landUse: null, propertyType: null, bedrooms: null, bathrooms: null, furnishing: null }
  if (kind === 'construction') {
    if (!d.projectType) return null
    return {
      ...shared,
      ...none,
      projectType: d.projectType,
      plotSize: d.plotSize ? Number(d.plotSize) : null,
      floors: d.floors ? Number(d.floors) : null,
      hasLand: d.hasLand,
      hasDesign: d.hasDesign,
    }
  }
  if (kind === 'land') {
    if (!d.landUse) return null
    // The land wizard has no date field, so a date left over from another kind is dropped.
    return { ...shared, ...none, landUse: d.landUse, plotSize: d.plotSize ? Number(d.plotSize) : null, preferredStart: null }
  }
  if (!d.propertyType) return null
  return {
    ...shared,
    ...none,
    plotSize: null,
    propertyType: d.propertyType,
    bedrooms: Number(d.bedrooms),
    bathrooms: d.bathrooms.trim() ? Number(d.bathrooms) : null,
    furnishing: d.furnishing || 'any',
  }
}
