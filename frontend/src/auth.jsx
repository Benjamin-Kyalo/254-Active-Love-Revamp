import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { abortStudioRequests, ApiError, getJSON, postJSON } from './api'

const SessionContext = createContext(null)

export function hasStudioAccess(user) {
  return Boolean(user && (user.is_staff || user.is_superuser))
}

export function SessionProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const bootstrapped = useRef(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const session = await getJSON('studio/session/')
      const nextUser = session?.authenticated === false ? null : session?.user ?? null
      if (!hasStudioAccess(nextUser)) {
        setUser(nextUser ? { ...nextUser, is_staff: false } : null)
        return nextUser
      }
      setUser(nextUser)
      return nextUser
    } catch (requestError) {
      setError(requestError)
      setUser(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (bootstrapped.current) return
    bootstrapped.current = true
    refresh()
  }, [refresh])

  const login = useCallback(async (username, password) => {
    setError(null)
    try {
      const data = await postJSON('studio/login/', { username, password })
      const nextUser = data?.user ?? data ?? null
      if (!hasStudioAccess(nextUser)) {
        const accessError = new ApiError('This account does not have studio access.', {
          status: 403,
          messages: ['This account does not have studio access.'],
        })
        setError(accessError)
        setUser(nextUser ? { ...nextUser, is_staff: false } : null)
        throw accessError
      }
      setUser(nextUser)
      return nextUser
    } catch (requestError) {
      if (requestError !== error) setError(requestError)
      throw requestError
    }
  }, [error])

  const logout = useCallback(async () => {
    try {
      await postJSON('studio/logout/', {})
    } catch (requestError) {
      if (requestError?.status !== 401) {
        setError(requestError)
        throw requestError
      }
    } finally {
      abortStudioRequests()
      setUser(null)
    }
  }, [])

  const clearError = useCallback(() => setError(null), [])

  const value = useMemo(
    () => ({
      user,
      loading,
      error,
      login,
      logout,
      refresh,
      clearError,
      authenticated: hasStudioAccess(user),
    }),
    [user, loading, error, login, logout, refresh, clearError],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession() {
  const context = useContext(SessionContext)
  if (!context) throw new Error('useSession must be used inside SessionProvider')
  return context
}

export function RequireAuth({ children }) {
  const { user, loading } = useSession()
  const location = useLocation()

  if (loading) {
    return (
      <div className="studio-boot" role="status">
        <span className="studio-spinner" aria-hidden="true" />
        <span>Checking your studio session…</span>
      </div>
    )
  }

  if (!hasStudioAccess(user)) {
    return <Navigate to="/studio/login" replace state={{ from: location }} />
  }

  return children
}
