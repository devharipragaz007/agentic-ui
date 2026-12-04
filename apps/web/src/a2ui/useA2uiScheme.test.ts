import { renderHook, act } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { readColorScheme, useA2uiScheme } from './useA2uiScheme'

const original = Object.getOwnPropertyDescriptor(window, 'matchMedia')

afterEach(() => {
  if (original === undefined) {
    Reflect.deleteProperty(window, 'matchMedia')
  } else {
    Object.defineProperty(window, 'matchMedia', original)
  }
})

function installMedia(initial: boolean) {
  let matches = initial
  const listeners = new Set<() => void>()
  window.matchMedia = (query: string) =>
    ({
      get matches() {
        return matches
      },
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: EventListener) => {
        listeners.add(listener as () => void)
      },
      removeEventListener: (_type: string, listener: EventListener) => {
        listeners.delete(listener as () => void)
      },
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList
  return {
    setMatches(next: boolean) {
      matches = next
      for (const listener of listeners) {
        listener()
      }
    },
    get size() {
      return listeners.size
    },
  }
}

describe('useA2uiScheme', () => {
  it('stays light when matchMedia is missing', () => {
    Reflect.deleteProperty(window, 'matchMedia')
    expect(readColorScheme()).toBe('light')
    const { result } = renderHook(() => useA2uiScheme())
    expect(result.current).toBe('light')
  })

  it('follows the dark query and switches back', () => {
    const media = installMedia(true)
    expect(readColorScheme()).toBe('dark')
    const { result, unmount } = renderHook(() => useA2uiScheme())
    expect(result.current).toBe('dark')
    act(() => {
      media.setMatches(false)
    })
    expect(readColorScheme()).toBe('light')
    expect(result.current).toBe('light')
    act(() => {
      media.setMatches(true)
    })
    expect(result.current).toBe('dark')
    expect(media.size).toBe(1)
    unmount()
    expect(media.size).toBe(0)
  })
})
