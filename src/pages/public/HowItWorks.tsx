import { PageIntro } from '@/components/sections/PageIntro'
import { FlowStrip } from '@/components/sections/FlowStrip'
import { HowWeWork } from '@/components/sections/HowWeWork'
import { Commitment } from '@/components/sections/Commitment'
import { CtaBand } from '@/components/sections/CtaBand'
import { useTitle } from '@/lib/hooks'
import { feeSentence, registrationSentence } from '@/lib/inquiry'
import type { FeeSettings } from '@/lib/types'
import { useFees } from '@/store/store-context'

const faqs = (fees: FeeSettings) => [
  { q: 'Do I pay Mumin Build Connect?', a: `${feeSentence('construction', fees)} You always see the exact amount in your dashboard.` },
  { q: 'Who will build my project?', a: 'A vetted construction company chosen by our team. We manage the relationship for you, so all communication goes through Mumin Build Connect as your single point of contact.' },
  { q: 'What if the builder suggests a different budget?', a: 'If the budget they confirm is outside your range, you see the offer and their reason in your dashboard and decide whether to accept or decline it. If you decline, we look for another builder.' },
  { q: 'How do I follow the work?', a: 'Once the budget is agreed, your construction team posts progress updates with photos and videos that you can see in your dashboard at any time.' },
  { q: 'Can you help me buy land or rent a house?', a: 'Yes. Choose “Buy land” or “Rent a house” in the request form and tell us the area, what you need and your price range. These requests are handled by the MBC team directly, not by a construction company: we look for options and reply in your request’s messages.' },
  { q: 'Is there a fee for land or rent requests?', a: `${feeSentence('land', fees)} ${feeSentence('rent', fees)}` },
  {
    q: 'What does it cost to register?',
    a:
      fees.registrationFee > 0
        ? `${registrationSentence(fees)} After you create your account we show you how to pay; once our team confirms the payment, your account opens and you can send requests.`
        : 'Registration is free. Create your account and you can send requests straight away.',
  },
]

export default function HowItWorks() {
  useTitle('How it works')
  const fees = useFees()
  return (
    <>
      <PageIntro
        eyebrow="Habka shaqada"
        title="A clear path from idea to finished build"
        lead="You tell us what you want to build. We match you with a vetted construction company, agree the budget and keep you updated until handover. Buying land or renting a house is simpler: see the questions below."
      />
      <FlowStrip className="bg-white" />
      <HowWeWork />
      <section className="container-x py-20">
        <div className="max-w-2xl">
          <p className="eyebrow">Questions</p>
          <h2 className="section-title">Frequently asked</h2>
        </div>
        <dl className="mt-10 grid gap-5 md:grid-cols-2">
          {faqs(fees).map((f) => (
            <div key={f.q} className="card p-6">
              <dt className="font-display text-base font-bold text-navy-900">{f.q}</dt>
              <dd className="mt-2 text-sm leading-relaxed text-slate-600">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>
      <Commitment />
      <div className="py-10">
        <CtaBand />
      </div>
    </>
  )
}
