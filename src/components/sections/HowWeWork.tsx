import planning from '@/assets/brand/planning.jpg'
import { cx, fmtPct } from '@/lib/format'
import { useFees } from '@/store/store-context'

const STEPS = [
  { title: 'Understanding the needs', so: 'Fahamka baahida', text: 'We register what you want to build: the location, your budget and the type of project.' },
  { title: 'Matching a vetted builder', so: 'Xulashada shirkadda', text: 'We choose a vetted construction company for your project, considering its services, capacity and track record.' },
  { title: 'Agreeing the budget', so: 'Heshiiska miisaaniyadda', text: 'The builder reviews your project and confirms a budget. If it differs from your range, you decide whether to accept it.' },
  { title: 'Building with progress updates', so: 'Dhismaha iyo warbixinta', text: 'Once the budget is agreed, work starts and you follow every stage with photos and videos in your dashboard.' },
]

const feeStep = (pct: string) => ({ title: 'A clear service fee', so: 'Commission-ka', text: `Our service fee is ${pct} of the agreed budget, shown to you before work begins. No hidden costs.` })

export function HowWeWork({ showHeader = true, className }: { showHeader?: boolean; className?: string }) {
  const { customerCommissionRate } = useFees()
  const steps = [...STEPS, feeStep(fmtPct(customerCommissionRate))]
  return (
    <section className={cx('bg-slate-50', className)}>
      <div className="container-x grid items-center gap-12 py-20 lg:grid-cols-12">
        <div className="lg:col-span-5">
          {showHeader && (
            <>
              <p className="eyebrow">Habka shaqada</p>
              <h2 className="section-title">How a construction project works, step by step</h2>
              <p className="section-lead">A clear, organised process from the first conversation to the finished build. Land and rent requests are simpler: our team looks for options and replies in your request’s messages.</p>
            </>
          )}
          <div className="relative mt-8 overflow-hidden rounded-3xl shadow-lift">
            <img src={planning} alt="Architectural model of a house on blueprints with a safety helmet" className="aspect-[16/10] w-full object-cover" width={464} height={270} />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy-950/80 to-transparent p-5 text-white">
              <p className="font-display text-sm font-bold">Every project starts with a plan.</p>
              <p className="text-xs text-slate-200">Guri riyo maaha, waa qorshe.</p>
            </div>
          </div>
        </div>
        <ol className="space-y-3 lg:col-span-7">
          {steps.map((s, i) => (
            <li key={s.title} className="card flex gap-5 p-5 transition hover:shadow-lift">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold-500 font-display text-lg font-black text-navy-950 shadow-sm">{i + 1}</span>
              <div>
                <h3 className="font-display text-base font-bold text-navy-900">
                  {s.title} <span className="ml-1 text-xs font-semibold text-gold-700">{s.so}</span>
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
