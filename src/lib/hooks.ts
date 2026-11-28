import { useEffect, useState } from 'react'
import { BRAND } from './constants'

export function useTitle(title: string) {
  useEffect(() => {
    const prev = document.title
    document.title = title ? `${title} · ${BRAND.name}` : BRAND.name
    return () => {
      document.title = prev
    }
  }, [title])
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false))
  useEffect(() => {
    const mql = window.matchMedia(query)
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [query])
  return matches
}
