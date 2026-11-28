import { Compass, HeartHandshake, Target } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { PageIntro } from '@/components/sections/PageIntro'
import { FlowStrip } from '@/components/sections/FlowStrip'
import { Commitment } from '@/components/sections/Commitment'
import { CtaBand } from '@/components/sections/CtaBand'
import { BRAND } from '@/lib/constants'
import { useTitle } from '@/lib/hooks'

export default function About() {
  useTitle('About us')
  return (
    <>
      <PageIntro
        eyebrow="Ku saabsan ganacsiga"
        title="Connecting your construction dreams to reality"
        lead="Mumin Build Connect is a business matching and brokerage service that matches people who want to build homes or other structures with a vetted construction company. Our team also helps clients find land to buy or a house to rent."
      />
      <section className="container-x grid items-center gap-12 py-20 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="card flex flex-col items-center p-10 text-center">
            <Logo variant="full" to={null} className="w-64" />
            <p className="mt-6 font-display text-base font-bold italic text-navy-900">“{BRAND.taglineSo}”</p>
            <p className="text-sm text-slate-500">Connecting your construction dreams to reality</p>
          </div>
        </div>
        <div className="space-y-6 lg:col-span-7">
          {[
            {
              icon: Compass,
              title: 'About our business',
              text: 'We simplify the process of building by choosing the right builder, agreeing the budget and following up on progress, so that our clients always know where their project stands. Clients looking for land to buy or a house to rent can ask us too: our team looks for options and replies directly. We work with clients across Somaliland from our base in Hargeisa.',
            },
            {
              icon: Target,
              title: 'Our vision',
              text: 'To be the most trusted link between clients and construction companies, based on transparency, strong relationships and a clear, organised process.',
            },
            {
              icon: HeartHandshake,
              title: 'Our role',
              text: 'We are the trusted intermediary in the middle and your single point of contact. We never build ourselves: we choose a vetted builder, manage the relationship and keep you informed. On construction projects our service fee is a clear 3% of the agreed budget. Land and rent requests have no commission for now. Registering has a one-off $75 service fee.',
            },
          ].map((b) => (
            <div key={b.title} className="flex gap-5">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-navy-800 text-gold-400">
                <b.icon className="size-6" />
              </span>
              <div>
                <h2 className="font-display text-xl font-bold text-navy-900">{b.title}</h2>
                <p className="mt-2 leading-relaxed text-slate-600">{b.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
      <FlowStrip />
      <Commitment />
      <div className="py-10">
        <CtaBand />
      </div>
    </>
  )
}
