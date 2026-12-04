import { useEffect, useState } from 'react'

const DARK_QUERY = '(prefers-color-scheme: dark)'

export function readColorScheme(): 'light' | 'dark' {
  if (typeof window.matchMedia !== 'function') {
    return 'light'
  }
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light'
}

export function useA2uiScheme(): 'light' | 'dark' {
  const [scheme, setScheme] = useState(readColorScheme)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return undefined
    }
    const media = window.matchMedia(DARK_QUERY)
    const apply = () => {
      setScheme(media.matches ? 'dark' : 'light')
    }
    media.addEventListener('change', apply)
    return () => {
      media.removeEventListener('change', apply)
    }
  }, [])
  return scheme
}
