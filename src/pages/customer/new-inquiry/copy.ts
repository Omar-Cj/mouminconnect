/** Per-kind wording for the new-request wizard. Land and rent never mention builders or companies. Fees come from the admin's settings. */
import { feeSentence } from '@/lib/inquiry'
import type { FeeSettings, RequestKind } from '@/lib/types'

interface KindCopy {
  heading: string
  intro: string
  nextSteps: string[]
  confirmLabel: string
  confirmDescription: (fees: FeeSettings) => string
  submitLabel: string
  successTitle: (ref: string) => string
  successDescription: string
}

export const COPY: Record<RequestKind, KindCopy> = {
  construction: {
    heading: 'Tell us about your project',
    intro: 'The more detail you share, the better we can match you with the right vetted construction company.',
    nextSteps: [
      'We review your inquiry within one working day.',
      'We match your project with a vetted construction company.',
      'The builder confirms a budget; if it is outside your range, you decide.',
      'Work starts and you follow progress with photos and videos.',
    ],
    confirmLabel: 'I confirm the information is accurate and I understand Mumin Build Connect is an intermediary, not a contractor.',
    confirmDescription: (fees) => `The vetted construction company we match you with confirms the budget and carries out the work. ${feeSentence('construction', fees)}`,
    submitLabel: 'Submit inquiry',
    successTitle: (ref) => `Inquiry ${ref} submitted`,
    successDescription: 'Our team will review it and get back to you within one working day.',
  },
  land: {
    heading: 'Tell us about the land you want',
    intro: 'Share the area, size and price you have in mind. The MBC team looks for plots that fit and replies to you directly.',
    nextSteps: [
      'We review your request within one working day.',
      'Our team looks for plots that match your area, use, size and price.',
      'We send you the options in the messages on your request.',
      'You tell us which ones interest you and we take it from there.',
    ],
    confirmLabel: 'I confirm the information is accurate.',
    confirmDescription: (fees) => `The Mumin Build Connect team looks for land that matches your request and replies in the messages on this request. ${feeSentence('land', fees)}`,
    submitLabel: 'Submit request',
    successTitle: (ref) => `Request ${ref} submitted`,
    successDescription: 'Our team will start looking for land that fits and reply in your request’s messages, usually within one working day.',
  },
  rent: {
    heading: 'Tell us about the house you need',
    intro: 'Share the area, rooms and monthly rent you can pay. The MBC team looks for houses that fit and replies to you directly.',
    nextSteps: [
      'We review your request within one working day.',
      'Our team looks for houses that match your area, rooms and rent.',
      'We send you the options in the messages on your request.',
      'You tell us which ones interest you and we take it from there.',
    ],
    confirmLabel: 'I confirm the information is accurate.',
    confirmDescription: (fees) => `The Mumin Build Connect team looks for a house that matches your request and replies in the messages on this request. ${feeSentence('rent', fees)}`,
    submitLabel: 'Submit request',
    successTitle: (ref) => `Request ${ref} submitted`,
    successDescription: 'Our team will start looking for a house that fits and reply in your request’s messages, usually within one working day.',
  },
}

export const NO_KIND_COPY = {
  heading: 'What can we help you with?',
  intro: 'Build or renovate with a vetted construction company, or let the MBC team find you land to buy or a house to rent.',
  nextSteps: [
    'Choose what you need and fill in a few details.',
    'We review your request within one working day.',
    'Our team gets back to you with the next steps.',
  ],
}
