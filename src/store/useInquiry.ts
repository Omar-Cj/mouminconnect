import { useEffect, useState } from 'react'
import { useStore } from './store-context'

/**
 * Finds an inquiry in the store and refreshes it from GET /inquiries/:id on
 * mount (so detail pages always show the latest messages / progress).
 * `missing` turns true once the server says it does not exist for this user.
 */
export function useInquiry(id: string | undefined) {
  const { inquiries, loading, loadInquiry } = useStore()
  const [checkedId, setCheckedId] = useState<string | null>(null)
  const [missingId, setMissingId] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    let alive = true
    loadInquiry(id)
      .catch(() => alive && setMissingId(id))
      .finally(() => alive && setCheckedId(id))
    return () => {
      alive = false
    }
    // loadInquiry changes identity every render; only refetch when the id changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const inquiry = inquiries.find((i) => i.id === id) ?? null
  const missing = !id || (!inquiry && (missingId === id || (checkedId === id && !loading)))
  return { inquiry, missing }
}
