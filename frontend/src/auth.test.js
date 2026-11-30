import { describe, expect, it } from 'vitest'
import { hasStudioAccess } from './auth'

describe('hasStudioAccess', () => {
  it('denies anonymous visitors', () => {
    expect(hasStudioAccess(null)).toBe(false)
    expect(hasStudioAccess(undefined)).toBe(false)
  })

  it('denies authenticated users without staff permissions', () => {
    expect(hasStudioAccess({ id: 1, username: 'visitor', is_staff: false, is_superuser: false })).toBe(false)
  })

  it('allows staff and superusers', () => {
    expect(hasStudioAccess({ id: 2, username: 'editor', is_staff: true, is_superuser: false })).toBe(true)
    expect(hasStudioAccess({ id: 3, username: 'admin', is_staff: false, is_superuser: true })).toBe(true)
  })
})
