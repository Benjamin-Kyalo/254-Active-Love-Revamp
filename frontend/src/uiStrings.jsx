import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { getJSON } from './api'
import uiStringSeed from './uiStringSeed'

let cache = { ...uiStringSeed }

export async function loadUiStrings() {
  try {
    const data = await getJSON('ui-strings/')
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      cache = { ...uiStringSeed, ...data }
    }
  } catch {
    // The bundled seed keeps the interface usable when the API is unavailable.
  }
  return cache
}

export function getUiStrings() {
  return cache
}

export function t(key) {
  return cache[key] ?? ''
}

const UiStringsContext = createContext({
  strings: cache,
  t,
})

export function UiStringsProvider({ children }) {
  const [strings, setStrings] = useState(cache)

  const getText = useCallback((key) => strings[key] ?? '', [strings])
  const value = useMemo(() => ({ strings, t: getText }), [strings, getText])

  return <UiStringsContext.Provider value={value}>{children}</UiStringsContext.Provider>
}

export function useUiStrings() {
  return useContext(UiStringsContext)
}

export function useUiText() {
  return useUiStrings().t
}
