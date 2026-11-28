import { BadgeDollarSign, CircleDot, FilePlus2, Gavel, Hammer, Handshake, MessageSquare, Wallet, XCircle } from 'lucide-react'
import type { Activity } from '@/lib/types'
import { timeAgo } from '@/lib/format'

const icons: Record<Activity['type'], { icon: typeof CircleDot; cls: string }> = {
  created: { icon: FilePlus2, cls: 'bg-sky-50 text-sky-600' },
  status: { icon: CircleDot, cls: 'bg-slate-100 text-slate-600' },
  assigned: { icon: Handshake, cls: 'bg-navy-50 text-navy-700' },
  decision: { icon: Gavel, cls: 'bg-violet-50 text-violet-600' },
  budget: { icon: Wallet, cls: 'bg-gold-100 text-gold-700' },
  progress: { icon: Hammer, cls: 'bg-sky-50 text-sky-700' },
  message: { icon: MessageSquare, cls: 'bg-emerald-50 text-emerald-600' },
  commission: { icon: BadgeDollarSign, cls: 'bg-gold-100 text-gold-700' },
  cancelled: { icon: XCircle, cls: 'bg-red-50 text-red-600' },
}

/** `activity[].detail` is only ever sent to admins, so it is shown whenever present. */
export function ActivityFeed({ activity, showBy = true }: { activity: Activity[]; showBy?: boolean }) {
  const items = [...activity].sort((a, b) => b.at.localeCompare(a.at))
  if (items.length === 0) return <p className="text-sm text-slate-500">No activity yet.</p>
  return (
    <ol className="relative space-y-4 border-l border-slate-200 pl-6">
      {items.map((a) => {
        const { icon: Icon, cls } = icons[a.type] ?? icons.status
        return (
          <li key={a.id} className="relative">
            <span className={`absolute -left-[31px] flex size-6 items-center justify-center rounded-full ring-4 ring-white ${cls}`}>
              <Icon className="size-3.5" />
            </span>
            <p className="text-sm text-slate-800">{a.text}</p>
            {a.detail && <p className="mt-0.5 rounded-lg bg-slate-50 px-2 py-1 text-xs text-slate-600">{a.detail}</p>}
            <p className="text-xs text-slate-500">
              <time dateTime={a.at} title={new Date(a.at).toLocaleString()}>
                {timeAgo(a.at)}
              </time>
              {showBy && a.byName && ` · ${a.byName}`}
            </p>
          </li>
        )
      })}
    </ol>
  )
}
