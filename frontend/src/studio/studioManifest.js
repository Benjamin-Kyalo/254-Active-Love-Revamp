import { useCallback, useEffect, useState } from 'react'
import { getJSON } from '../api'

function byOrder(a, b) {
  const order = (Number(a?.order) || 0) - (Number(b?.order) || 0)
  if (order !== 0) return order
  return String(a?.label ?? a?.key ?? '').localeCompare(String(b?.label ?? b?.key ?? ''))
}

export function sortedGroups(manifest) {
  if (!Array.isArray(manifest?.groups)) return []
  return [...manifest.groups].sort(byOrder)
}

export function resourcesForGroup(manifest, groupKey) {
  if (!Array.isArray(manifest?.resources)) return []
  return manifest.resources
    .filter((resource) => resource?.group === groupKey)
    .sort(byOrder)
}

export function findResource(manifest, key) {
  if (!Array.isArray(manifest?.resources)) return null
  return manifest.resources.find((resource) => resource?.key === key) ?? null
}

export function resourceApiPath(resourceOrKey) {
  const resource = typeof resourceOrKey === 'object' && resourceOrKey !== null ? resourceOrKey : null
  const fallback = resource?.key ?? resourceOrKey ?? ''
  const raw = resource?.endpoint || fallback
  const clean = String(raw)
    .trim()
    .replace(/^\/+/, '')
    .replace(/^api\//i, '')
    .replace(/^studio\//i, '')
    .replace(/\/+$/, '')
  return `studio/${clean}/`
}

export function useStudioManifest() {
  const [manifest, setManifest] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getJSON('studio/manifest/')
      setManifest(data ?? { groups: [], resources: [] })
      return data
    } catch (requestError) {
      setError(requestError)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  return { manifest, loading, error, refresh }
}
