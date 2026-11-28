import type { KeyboardEvent } from 'react'
import { KindIcon } from '@/components/ui/ProjectTypeIcon'
import { REQUEST_KINDS, REQUEST_KIND_LIST } from '@/lib/constants'
import { cx } from '@/lib/format'
import type { RequestKind } from '@/lib/types'

/** "What do you need?" — a keyboard-accessible radio group of three large cards. */
export function KindStep({ value, onChange, error }: { value: RequestKind | ''; onChange: (kind: RequestKind) => void; error?: string }) {
  const focusable = value || REQUEST_KIND_LIST[0]

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    let target = -1
    if (delta) target = (index + delta + REQUEST_KIND_LIST.length) % REQUEST_KIND_LIST.length
    else if (e.key === 'Home') target = 0
    else if (e.key === 'End') target = REQUEST_KIND_LIST.length - 1
    if (target < 0) return
    e.preventDefault()
    onChange(REQUEST_KIND_LIST[target]!)
    const buttons = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
    buttons?.[target]?.focus()
  }

  return (
    <div className="space-y-3">
      <p id="kind-label" className="field-label">
        What do you need?
      </p>
      <div role="radiogroup" aria-labelledby="kind-label" aria-describedby={error ? 'kind-error' : undefined} className="grid gap-3 md:grid-cols-3">
        {REQUEST_KIND_LIST.map((k, i) => {
          const active = value === k
          const info = REQUEST_KINDS[k]
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={focusable === k ? 0 : -1}
              onClick={() => onChange(k)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cx(
                'flex flex-col items-start gap-3 rounded-2xl border p-5 text-left transition focus:outline-none focus-visible:ring-4 focus-visible:ring-navy-500/20',
                active ? 'border-navy-700 bg-navy-50 ring-4 ring-navy-500/10' : 'border-slate-200 hover:border-navy-300 hover:bg-slate-50',
              )}
            >
              <span className={cx('flex size-12 shrink-0 items-center justify-center rounded-xl', active ? 'bg-navy-800 text-gold-400' : 'bg-gold-100 text-gold-700')}>
                <KindIcon kind={k} className="size-6" aria-hidden />
              </span>
              <span>
                <span className="block font-display text-base font-bold text-navy-900">{info.label}</span>
                <span className="block text-xs font-medium text-slate-500">{info.labelSo}</span>
              </span>
              <span className="block text-sm text-slate-600">{info.description}</span>
            </button>
          )
        })}
      </div>
      {error && (
        <p id="kind-error" className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
