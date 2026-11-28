import { useState } from 'react'
import { errorMessage } from '@/lib/api'
import { useToast } from './toast-context'

/**
 * Wraps an async store action: tracks which action is pending (to disable
 * buttons) and shows a toast on success / failure. Resolves with the result,
 * or `undefined` when the action failed.
 */
export function useAction() {
  const { toast } = useToast()
  const [pending, setPending] = useState<string | null>(null)

  const run = async <T,>(key: string, fn: () => Promise<T>, success?: string | { title: string; description?: string }): Promise<T | undefined> => {
    setPending(key)
    try {
      const res = await fn()
      if (success) toast(typeof success === 'string' ? { kind: 'success', title: success } : { kind: 'success', ...success })
      return res
    } catch (e) {
      toast({ kind: 'error', title: 'Something went wrong', description: errorMessage(e) })
      return undefined
    } finally {
      setPending(null)
    }
  }

  /** Like `run`, but rejects after the error toast (e.g. so a message box keeps its text). */
  const must = async <T,>(key: string, fn: () => Promise<T>, success?: string | { title: string; description?: string }): Promise<T> => {
    const res = await run(key, fn, success)
    if (res === undefined) throw new Error('Action failed')
    return res
  }

  return { pending, busy: pending !== null, run, must }
}
