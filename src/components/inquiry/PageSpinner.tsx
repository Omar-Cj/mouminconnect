import { Loader2 } from 'lucide-react'

export function PageSpinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] items-center justify-center" role="status">
      <Loader2 className="size-7 animate-spin text-navy-700" aria-hidden />
      <span className="sr-only">{label}</span>
    </div>
  )
}
