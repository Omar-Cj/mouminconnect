import { useState, type FormEvent } from 'react'
import { MessageSquare, Send } from 'lucide-react'
import type { Message } from '@/lib/types'
import { cx, fmtDateTime } from '@/lib/format'
import { Button } from './Button'
import { Avatar } from './Misc'

interface Props {
  messages: Message[]
  /** Resolve when sent; reject to keep the text in the box (the caller shows the error toast). */
  onSend: (text: string) => Promise<unknown>
  placeholder?: string
  emptyText?: string
}

export function MessageThread({ messages, onSend, placeholder = 'Write a message…', emptyText = 'No messages yet. Start the conversation below.' }: Props) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true)
    try {
      await onSend(text)
      setText('')
    } catch {
      /* error shown by caller */
    } finally {
      setBusy(false)
    }
  }
  const sorted = [...messages].sort((a, b) => a.at.localeCompare(b.at))
  return (
    <div>
      {sorted.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl bg-slate-50 px-4 py-8 text-center">
          <MessageSquare className="size-6 text-slate-400" />
          <p className="mt-2 text-sm text-slate-500">{emptyText}</p>
        </div>
      ) : (
        <ul className="max-h-[32rem] space-y-4 overflow-y-auto pr-1">
          {sorted.map((m) => (
            <li key={m.id} className={cx('flex items-end gap-2.5', m.mine && 'flex-row-reverse')}>
              <Avatar name={m.fromName} size="sm" />
              <div className={cx('max-w-[80%] rounded-2xl px-4 py-2.5 text-sm', m.mine ? 'rounded-br-md bg-navy-800 text-white' : 'rounded-bl-md bg-slate-100 text-slate-800')}>
                <p className={cx('text-[11px] font-semibold', m.mine ? 'text-white/70' : 'text-slate-500')}>{m.mine ? 'You' : m.fromName}</p>
                <p className="mt-0.5 whitespace-pre-line break-words">{m.text}</p>
                <p className={cx('mt-1 text-[11px]', m.mine ? 'text-white/60' : 'text-slate-400')}>{fmtDateTime(m.at)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="mt-4 flex items-end gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit(e)
          }}
          rows={2}
          placeholder={placeholder}
          className="field-input flex-1 resize-none"
          aria-label="Message"
          disabled={busy}
        />
        <Button type="submit" variant="primary" disabled={!text.trim()} loading={busy} aria-label="Send message">
          {!busy && <Send className="size-4" />}
        </Button>
      </form>
      <p className="mt-1.5 text-[11px] text-slate-400">Press Ctrl + Enter to send.</p>
    </div>
  )
}
