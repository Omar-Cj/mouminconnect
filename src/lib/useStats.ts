import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import type { Stats } from '@/lib/types'
import { useStore } from '@/store/store-context'

interface State<T> {
  /** The fetch key this result belongs to. */
  key: string
  userId: string | null
  stats: T | null
  error: string | null
}

/**
 * Dashboard numbers from GET /api/stats (shape depends on the caller's role).
 * Re-fetches whenever the role-scoped inquiry list changes (any id or
 * updatedAt), so KPIs follow actions taken elsewhere in the app. Previous
 * numbers stay on screen while a re-fetch is in flight.
 */
export function useStats<T extends Stats = Stats>() {
  const { user, inquiries } = useStore()
  const [nonce, setNonce] = useState(0)

  const dataKey = useMemo(() => {
    let h = 0
    for (const i of inquiries) {
      const s = `${i.id}@${i.updatedAt}|`
      for (let k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) | 0
    }
    return `${inquiries.length}:${h}`
  }, [inquiries])
  const userId = user?.id ?? null
  const fetchKey = `${userId ?? 'anon'}#${dataKey}#${nonce}`

  const [state, setState] = useState<State<T>>({ key: '', userId: null, stats: null, error: null })

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    api
      .get<T>('/stats')
      .then((stats) => {
        if (!cancelled) setState({ key: fetchKey, userId, stats, error: null })
      })
      .catch((e: unknown) => {
        if (!cancelled) setState((s) => ({ key: fetchKey, userId, stats: s.userId === userId ? s.stats : null, error: errorMessage(e) }))
      })
    return () => {
      cancelled = true
    }
  }, [fetchKey, userId])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  const pending = !!userId && state.key !== fetchKey
  // Never show another account's numbers (e.g. right after switching user).
  const stats = userId && state.userId === userId ? state.stats : null
  const error = userId && state.userId === userId ? state.error : null

  return {
    stats,
    /** True until the first result (or error) arrives. */
    loading: pending && stats === null && error === null,
    /** True while any fetch, including a background re-fetch, is in flight. */
    refreshing: pending,
    error,
    reload,
  }
}
