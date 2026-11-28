import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Film, ImagePlus, Send, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { PROGRESS_STAGES, PROGRESS_STAGE_LIST, UPLOAD_LIMITS } from '@/lib/constants'
import { cx, fmtBytes } from '@/lib/format'
import type { ProgressStage } from '@/lib/types'
import type { ProgressInput } from '@/store/store-context'

interface Item {
  id: string
  file: File
  url: string
  kind: 'image' | 'video'
}

const ACCEPT = [...UPLOAD_LIMITS.imageTypes, ...UPLOAD_LIMITS.videoTypes].join(',')
const isImage = (t: string) => (UPLOAD_LIMITS.imageTypes as readonly string[]).includes(t)
const isVideo = (t: string) => (UPLOAD_LIMITS.videoTypes as readonly string[]).includes(t)

/** Company-side form for posting a progress update with photos / videos. */
export function ProgressComposer({ onSubmit, defaultStage = 'site_preparation' }: { onSubmit: (input: ProgressInput) => Promise<unknown>; defaultStage?: ProgressStage }) {
  const [stage, setStage] = useState<ProgressStage>(defaultStage)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [fileErrors, setFileErrors] = useState<string[]>([])
  const [errors, setErrors] = useState<{ title?: string; note?: string }>({})
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // revoke preview URLs when the composer goes away
  const itemsRef = useRef<Item[]>([])
  useEffect(() => {
    itemsRef.current = items
  }, [items])
  useEffect(() => () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.url)), [])

  const addFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? [])
    e.target.value = ''
    const problems: string[] = []
    const next: Item[] = []
    for (const file of picked) {
      if (items.length + next.length >= UPLOAD_LIMITS.maxFiles) {
        problems.push(`Only ${UPLOAD_LIMITS.maxFiles} files per update; “${file.name}” was skipped.`)
        continue
      }
      if (isImage(file.type)) {
        if (file.size > UPLOAD_LIMITS.imageBytes) {
          problems.push(`“${file.name}” is ${fmtBytes(file.size)}; photos can be up to ${fmtBytes(UPLOAD_LIMITS.imageBytes)}.`)
          continue
        }
        next.push({ id: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`, file, url: URL.createObjectURL(file), kind: 'image' })
      } else if (isVideo(file.type)) {
        if (file.size > UPLOAD_LIMITS.videoBytes) {
          problems.push(`“${file.name}” is ${fmtBytes(file.size)}; videos can be up to ${fmtBytes(UPLOAD_LIMITS.videoBytes)}.`)
          continue
        }
        next.push({ id: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`, file, url: URL.createObjectURL(file), kind: 'video' })
      } else {
        problems.push(`“${file.name}” is not a supported type. Use JPG, PNG, WebP, MP4, WebM or MOV.`)
      }
    }
    setFileErrors(problems)
    if (next.length) setItems((prev) => [...prev, ...next])
  }

  const remove = (id: string) => {
    setItems((prev) => {
      const gone = prev.find((i) => i.id === id)
      if (gone) URL.revokeObjectURL(gone.url)
      return prev.filter((i) => i.id !== id)
    })
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next: typeof errors = {}
    if (title.trim().length < 3) next.title = 'Give the update a short title.'
    if (!note.trim() && items.length === 0) next.note = 'Add a note or at least one photo or video.'
    setErrors(next)
    if (Object.keys(next).length || busy) return
    setBusy(true)
    try {
      await onSubmit({ stage, title, note, files: items.map((i) => i.file) })
      items.forEach((i) => URL.revokeObjectURL(i.url))
      setItems([])
      setTitle('')
      setNote('')
      setFileErrors([])
    } catch {
      /* the caller shows the error; keep the form as it is */
    } finally {
      setBusy(false)
    }
  }

  const totalSize = items.reduce((n, i) => n + i.file.size, 0)

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <Select label="Stage" value={stage} onChange={(e) => setStage(e.target.value as ProgressStage)}>
          {PROGRESS_STAGE_LIST.map((s) => (
            <option key={s} value={s}>
              {PROGRESS_STAGES[s]}
            </option>
          ))}
        </Select>
        <Input label="Title" required value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} placeholder="e.g. Foundation poured" maxLength={160} />
      </div>
      <Textarea label="Note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} error={errors.note} placeholder="What was done, what comes next, anything the client should know…" />

      <div>
        <p className="field-label">Photos and videos</p>
        <input ref={inputRef} type="file" multiple accept={ACCEPT} onChange={addFiles} className="sr-only" id="progress-media" />
        <label
          htmlFor="progress-media"
          className={cx(
            'flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition hover:border-navy-400 hover:bg-navy-50/40',
            items.length >= UPLOAD_LIMITS.maxFiles && 'pointer-events-none opacity-50',
          )}
        >
          <ImagePlus className="size-6 text-navy-600" />
          <span className="mt-2 text-sm font-semibold text-navy-900">Add photos or videos</span>
          <span className="mt-0.5 text-xs text-slate-500">
            JPG, PNG, WebP up to 10 MB · MP4, WebM, MOV up to 100 MB · max {UPLOAD_LIMITS.maxFiles} files
          </span>
        </label>
        {fileErrors.length > 0 && (
          <ul className="mt-2 space-y-1" role="alert">
            {fileErrors.map((m) => (
              <li key={m} className="field-error">
                {m}
              </li>
            ))}
          </ul>
        )}
        {items.length > 0 && (
          <>
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {items.map((i) => (
                <li key={i.id} className="group relative overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200">
                  {i.kind === 'image' ? (
                    <img src={i.url} alt={i.file.name} className="aspect-square w-full object-cover" />
                  ) : (
                    <div className="relative">
                      <video src={i.url} muted preload="metadata" className="aspect-square w-full bg-navy-950 object-cover" />
                      <Film className="absolute left-2 top-2 size-5 text-white drop-shadow" />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy-950/80 to-transparent px-2 pb-1.5 pt-4 text-[11px] text-white">
                    <p className="truncate font-semibold">{i.file.name}</p>
                    <p className="text-white/70">{fmtBytes(i.file.size)}</p>
                  </div>
                  <button type="button" onClick={() => remove(i.id)} disabled={busy} className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1 text-slate-700 shadow hover:bg-white hover:text-red-600" aria-label={`Remove ${i.file.name}`}>
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate-500">
              {items.length} file{items.length === 1 ? '' : 's'} · {fmtBytes(totalSize)}
            </p>
          </>
        )}
      </div>

      <div className="flex justify-end">
        <Button type="submit" variant="gold" loading={busy}>
          {!busy && <Send className="size-4" />} {busy ? 'Uploading…' : 'Post update'}
        </Button>
      </div>
    </form>
  )
}
