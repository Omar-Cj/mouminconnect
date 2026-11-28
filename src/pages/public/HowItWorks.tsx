import { PageIntro } from '@/components/sections/PageIntro'
import { FlowStrip } from '@/components/sections/FlowStrip'
import { HowWeWork } from '@/components/sections/HowWeWork'
import { Commitment } from '@/components/sections/Commitment'
import { CtaBand } from '@/components/sections/CtaBand'
import { useTitle } from '@/lib/hooks'

const faqs = [
  { q: 'Do I pay Mumin Build Connect?', a: 'Our service fee is 3% of the budget you agree, and you see the exact amount before work begins. There are no other fees.' },
  { q: 'Who will build my project?', a: 'A vetted construction company chosen by our team. We manage the relationship for you, so all communication goes through Mumin Build Connect as your single point of contact.' },
  { q: 'What if the builder suggests a different budget?', a: 'If the budget they confirm is outside your range, you see the offer and their reason in your dashboard and decide whether to accept or decline it. If you decline, we look for another builder.' },
  { q: 'How do I follow the work?', a: 'Once the budget is agreed, your construction team posts progress updates with photos and videos that you can see in your dashboard at any time.' },
]

export default function HowItWorks() {
  useTitle('How it works')
  return (
    <>
      <PageIntro
        eyebrow="Habka shaqada"
        title="A clear path from idea to finished build"
        lead="You tell us what you want to build. We match you with a vetted construction company, agree the budget and keep you updated until handover."
      />
      <FlowStrip className="bg-white" />
      <HowWeWork />
      <section className="container-x py-20">
        <div className="max-w-2xl">
          <p className="eyebrow">Questions</p>
          <h2 className="section-title">Frequently asked</h2>
        </div>
        <dl className="mt-10 grid gap-5 md:grid-cols-2">
          {faqs.map((f) => (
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
