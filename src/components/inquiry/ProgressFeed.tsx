import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Hammer, X } from 'lucide-react'
import type { ProgressMedia, ProgressUpdate } from '@/lib/types'
import { PROGRESS_STAGES } from '@/lib/constants'
import { fmtDateTime } from '@/lib/format'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/Misc'

function Lightbox({ images, index, onClose, onIndex }: { images: ProgressMedia[]; index: number; onClose: () => void; onIndex: (i: number) => void }) {
  const img = images[index]
  const prev = useCallback(() => onIndex((index - 1 + images.length) % images.length), [index, images.length, onIndex])
  const next = useCallback(() => onIndex((index + 1) % images.length), [index, images.length, onIndex])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowLeft') prev()
      else if (e.key === 'ArrowRight') next()
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose, prev, next])

  if (!img) return null
  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-navy-950/90 p-4" role="dialog" aria-modal="true" aria-label="Photo viewer" onClick={onClose}>
      <button onClick={onClose} className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20" aria-label="Close">
        <X className="size-6" />
      </button>
      {images.length > 1 && (
        <>
          <button onClick={(e) => { e.stopPropagation(); prev() }} className="absolute left-2 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 sm:left-6" aria-label="Previous photo">
            <ChevronLeft className="size-7" />
          </button>
          <button onClick={(e) => { e.stopPropagation(); next() }} className="absolute right-2 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 sm:right-6" aria-label="Next photo">
            <ChevronRight className="size-7" />
          </button>
        </>
      )}
      <figure className="flex max-h-full max-w-5xl flex-col items-center" onClick={(e) => e.stopPropagation()}>
        <img src={img.url} alt={img.name} className="max-h-[82vh] max-w-full rounded-lg object-contain shadow-lift" />
        <figcaption className="mt-3 text-center text-xs text-white/70">
          {img.name} {images.length > 1 && `· ${index + 1} / ${images.length}`}
        </figcaption>
      </figure>
    </div>,
    document.body,
  )
}

function UpdateMedia({ media }: { media: ProgressMedia[] }) {
  const [open, setOpen] = useState<number | null>(null)
  const images = media.filter((m) => m.kind === 'image')
  const videos = media.filter((m) => m.kind === 'video')
  if (media.length === 0) return null
  return (
    <div className="mt-3 space-y-3">
      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {images.map((m, i) => (
            <button key={m.id} type="button" onClick={() => setOpen(i)} className="group relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-navy-500/25" aria-label={`Enlarge photo ${m.name}`}>
              <img src={m.url} alt={m.name} loading="lazy" className="size-full object-cover transition duration-300 group-hover:scale-105" />
            </button>
          ))}
        </div>
      )}
      {videos.map((m) => (
        <video key={m.id} src={m.url} controls preload="metadata" playsInline className="aspect-video w-full rounded-xl bg-navy-950" aria-label={m.name}>
          Your browser cannot play this video.
        </video>
      ))}
      {open !== null && <Lightbox images={images} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </div>
  )
}

/** Progress timeline shared by customer, company and admin views. */
export function ProgressFeed({ updates, emptyText = 'No progress updates yet.' }: { updates: ProgressUpdate[]; emptyText?: string }) {
  const items = [...updates].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  if (items.length === 0) return <EmptyState icon={<Hammer className="size-6" />} title="No updates yet" description={emptyText} />
  return (
    <ol className="relative space-y-6 border-l-2 border-gold-200 pl-6">
      {items.map((u) => (
        <li key={u.id} className="relative">
          <span className="absolute -left-[33px] top-0.5 flex size-6 items-center justify-center rounded-full bg-gold-500 text-navy-950 ring-4 ring-white">
            <Hammer className="size-3.5" />
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="gold">{PROGRESS_STAGES[u.stage] ?? u.stage}</Badge>
            <time dateTime={u.createdAt} className="text-xs text-slate-500">
              {fmtDateTime(u.createdAt)}
            </time>
          </div>
          <h4 className="mt-1.5 font-display text-base font-bold text-navy-900">{u.title}</h4>
          <p className="text-xs text-slate-500">{u.authorLabel}</p>
          {u.note && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">{u.note}</p>}
          <UpdateMedia media={u.media} />
        </li>
      ))}
    </ol>
  )
}
