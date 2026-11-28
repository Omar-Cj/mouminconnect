import type { InquiryStatus, ProgressStage, ProjectType, Timeline } from './types'

export const BRAND = {
  name: 'Mumin Build Connect',
  short: 'MBC',
  tagline: 'Your trusted bridge to a better home',
  taglineSo: 'Ku xidhidha riyadaada dhisme xaqiiqo',
  motto: 'Guri riyo maaha, waa qorshe',
  mottoEn: 'A home is not a dream. It is a plan.',
  phone: '+252 63 483 9529',
  phoneRaw: '252634839529',
  email: 'muminbuildconnect@gmail.com',
  location: 'Hargeisa, Somaliland',
  socials: {
    facebook: 'https://facebook.com',
    tiktok: 'https://tiktok.com',
    linkedin: 'https://linkedin.com',
    youtube: 'https://youtube.com',
  },
} as const

export const WHATSAPP_URL = `https://wa.me/${BRAND.phoneRaw}`

export const PROJECT_TYPES: Record<ProjectType, { label: string; labelSo: string; description: string }> = {
  villa: {
    label: 'Villa / private home',
    labelSo: 'Guryo gaar ah',
    description: 'Family homes, villas and private residences built from the ground up.',
  },
  apartment: {
    label: 'Apartment building',
    labelSo: 'Guryo dabaqyo ah',
    description: 'Multi-storey residential buildings, rental units and compounds.',
  },
  commercial: {
    label: 'Shops & commercial',
    labelSo: 'Dukaamo iyo dhismayaal ganacsi',
    description: 'Shops, offices, warehouses, hotels and other commercial buildings.',
  },
  renovation: {
    label: 'Renovation & maintenance',
    labelSo: 'Dib-u-dhis iyo dayactir',
    description: 'Extensions, refurbishments, repairs and upgrades to existing buildings.',
  },
  design: {
    label: 'Design & planning',
    labelSo: 'Naqshadayn iyo qorshe dhisme',
    description: 'Architectural drawings, structural design, cost planning and permits.',
  },
}

export const PROJECT_TYPE_LIST = Object.keys(PROJECT_TYPES) as ProjectType[]

export const STATUS: Record<
  InquiryStatus,
  { label: string; step: number; description: string; customerHint: string; companyHint: string }
> = {
  submitted: {
    label: 'Submitted',
    step: 0,
    description: 'The inquiry has been received and is waiting for review.',
    customerHint: 'We have received your inquiry. Our team usually responds within one working day.',
    companyHint: 'This project has not been sent to you yet.',
  },
  under_review: {
    label: 'Under review',
    step: 1,
    description: 'The MBC team is reviewing the requirements and choosing a construction company.',
    customerHint: 'We are reviewing your requirements and selecting a vetted construction company for your project.',
    companyHint: 'This project is back with the MBC team.',
  },
  assigned: {
    label: 'Builder reviewing',
    step: 2,
    description: 'Mapped to a company, waiting for its decision (approve, adjust budget or reject).',
    customerHint: 'A vetted builder is reviewing your project and budget. We will update you as soon as they respond.',
    companyHint: 'MBC has sent you this project. Review the details and approve, adjust the budget or decline.',
  },
  budget_proposed: {
    label: 'Budget offer',
    step: 2,
    description: 'The company proposed a budget outside the customer’s range. Waiting for the customer to accept or decline.',
    customerHint: 'Your construction team has proposed a different budget. Please review the offer below and accept or decline it.',
    companyHint: 'Your budget proposal has been sent to the client. Waiting for their answer.',
  },
  approved: {
    label: 'Budget agreed',
    step: 3,
    description: 'The budget is agreed and commission has been calculated. Waiting for the first progress update.',
    customerHint: 'Your budget is agreed. Your construction team will post progress updates here as work begins.',
    companyHint: 'The budget is agreed. Post your first progress update when work starts.',
  },
  in_progress: {
    label: 'In progress',
    step: 4,
    description: 'Construction is under way and the company is posting progress updates.',
    customerHint: 'Construction is under way. Follow the progress updates from your construction team below.',
    companyHint: 'Work is under way. Keep the client informed with regular progress updates.',
  },
  completed: {
    label: 'Completed',
    step: 5,
    description: 'The project is closed.',
    customerHint: 'This project is completed. Thank you for building with Mumin Build Connect.',
    companyHint: 'This project is completed. Thank you for working with Mumin Build Connect.',
  },
  cancelled: {
    label: 'Cancelled',
    step: -1,
    description: 'The inquiry was cancelled.',
    customerHint: 'This inquiry was cancelled. You can always start a new one.',
    companyHint: 'This project was cancelled.',
  },
}

export const STATUS_LIST = Object.keys(STATUS) as InquiryStatus[]
/** Steps shown in the progress stepper (budget_proposed shares the "assigned" step). */
export const STATUS_FLOW: InquiryStatus[] = ['submitted', 'under_review', 'assigned', 'approved', 'in_progress', 'completed']
export const OPEN_STATUSES: InquiryStatus[] = ['submitted', 'under_review', 'assigned', 'budget_proposed']
export const ACTIVE_STATUSES: InquiryStatus[] = ['approved', 'in_progress']

export const PROGRESS_STAGES: Record<ProgressStage, string> = {
  site_preparation: 'Site preparation',
  foundation: 'Foundation',
  structure: 'Structure',
  roofing: 'Roofing',
  finishing: 'Finishing',
  handover: 'Handover',
  other: 'Other',
}
export const PROGRESS_STAGE_LIST = Object.keys(PROGRESS_STAGES) as ProgressStage[]

export const COMMISSION_RATE = 0.03

export const UPLOAD_LIMITS = {
  maxFiles: 10,
  imageBytes: 10 * 1024 * 1024,
  videoBytes: 100 * 1024 * 1024,
  imageTypes: ['image/jpeg', 'image/png', 'image/webp'],
  videoTypes: ['video/mp4', 'video/webm', 'video/quicktime'],
} as const

export const TIMELINES: Record<Timeline, string> = {
  asap: 'As soon as possible',
  '1_3_months': 'Within 1 to 3 months',
  '3_6_months': 'Within 3 to 6 months',
  '6_12_months': 'Within 6 to 12 months',
  flexible: 'Flexible / not sure yet',
}

export const CITIES = ['Hargeisa', 'Burao', 'Berbera', 'Borama', 'Erigavo', 'Las Anod', 'Gabiley', 'Other'] as const

export const BUDGET_PRESETS = [
  { label: 'Under $20k', min: 5000, max: 20000 },
  { label: '$20k – $50k', min: 20000, max: 50000 },
  { label: '$50k – $100k', min: 50000, max: 100000 },
  { label: '$100k – $250k', min: 100000, max: 250000 },
  { label: '$250k+', min: 250000, max: 600000 },
] as const

/** localStorage key for the new-inquiry wizard draft (the only thing kept in the browser). */
export const DRAFT_KEY = 'mbc:v2:inquiry-draft'

export const DEMO_ACCOUNTS = {
  admin: { email: 'admin@muminbuildconnect.com', password: 'Admin@123' },
  customer: { email: 'amina@example.com', password: 'Demo@123' },
  company: { email: 'daryeel@company.example', password: 'Company@123' },
} as const
