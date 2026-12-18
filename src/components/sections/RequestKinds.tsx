import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'
import { KindIcon } from '@/components/ui/ProjectTypeIcon'
import { REQUEST_KINDS, REQUEST_KIND_LIST } from '@/lib/constants'
import type { RequestKind } from '@/lib/types'
import { feeLabel } from '@/lib/inquiry'
import { useAuth, useFees } from '@/store/store-context'
import { requestHref } from './requestHref'

const CTA: Record<RequestKind, string> = {
  construction: 'Start a building project',
  land: 'Ask us to find land',
  rent: 'Ask us to find a house',
}

/** Who handles each kind of request. The fee next to it comes from the admin's settings. */
const HANDLER: Record<RequestKind, string> = {
  construction: 'Vetted construction company',
  land: 'Handled by the MBC team',
  rent: 'Handled by the MBC team',
}

export function RequestKinds({ showHeader = true }: { showHeader?: boolean }) {
  const { user } = useAuth()
  const fees = useFees()
  const isOtherRole = !!user && user.role !== 'customer'

  return (
    <section className="container-x py-20">
      {showHeader && (
        <div className="max-w-2xl">
          <p className="eyebrow">What we help with</p>
          <h2 className="section-title">Build, buy land or rent a house</h2>
          <p className="section-lead">Construction is what we are known for. Our team can also help you find land to buy or a house to rent in Somaliland.</p>
        </div>
      )}
      <div className="mt-12 grid gap-5 md:grid-cols-3">
        {REQUEST_KIND_LIST.map((k) => (
          <Link
            key={k}
            to={requestHref(k, user?.role)}
            className="card group flex flex-col p-6 transition hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-lift"
          >
            <span className="flex size-12 items-center justify-center rounded-xl bg-navy-800 text-gold-400 shadow-sm transition group-hover:bg-gold-500 group-hover:text-navy-950">
              <KindIcon kind={k} className="size-6" />
            </span>
            <h3 className="mt-5 font-display text-lg font-bold text-navy-900">{REQUEST_KINDS[k].label}</h3>
            <p className="text-xs font-semibold text-gold-700">{REQUEST_KINDS[k].labelSo}</p>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">{REQUEST_KINDS[k].description}</p>
            <p className="mt-4 text-xs font-medium text-slate-500">{HANDLER[k]} · {feeLabel(k, fees)}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-navy-800">
              {isOtherRole ? 'Go to your dashboard' : CTA[k]} <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}
