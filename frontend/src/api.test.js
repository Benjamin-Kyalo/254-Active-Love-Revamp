import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { abortStudioRequests, deleteJSON, getCookie, getJSON, patchJSON, postForm, postJSON, putJSON } from './api'

function response(body = {}, { ok = true, status = 200 } = {}) {
  return { ok, status, json: vi.fn().mockResolvedValue(body) }
}

beforeEach(() => {
  vi.stubGlobal('document', { cookie: 'csrftoken=test-token; sessionid=abc123' })
  vi.stubGlobal('fetch', vi.fn())
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('getCookie', () => {
  it('reads the Django CSRF cookie', () => {
    expect(getCookie('csrftoken')).toBe('test-token')
  })

  it('returns an empty string when the cookie is absent', () => {
    expect(getCookie('missing')).toBe('')
  })
})

describe('api helpers', () => {
  it('includes credentials on GET requests without a CSRF header', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(response({ authenticated: false }))

    const data = await getJSON('studio/session/')

    expect(data).toEqual({ authenticated: false })
    expect(fetch).toHaveBeenCalledWith('/api/studio/session/', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'include',
      signal: expect.any(AbortSignal),
    })
  })

  it('aborts in-flight studio requests without logging a console error', async () => {
    vi.mocked(fetch).mockImplementationOnce((url, config) => new Promise((resolve, reject) => {
      config.signal.addEventListener('abort', () => {
        const error = new Error('aborted')
        error.name = 'AbortError'
        reject(error)
      })
    }))

    const pending = getJSON('studio/manifest/')
    abortStudioRequests()

    await expect(pending).rejects.toMatchObject({ name: 'ApiError', status: 0 })
    expect(console.error).not.toHaveBeenCalled()
  })

  it('sends credentials and the CSRF header with POST requests', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(response({ id: 1 }))

    await postJSON('studio/login/', { username: 'ada', password: 'secret' })

    const config = vi.mocked(fetch).mock.calls[0][1]
    expect(config.method).toBe('POST')
    expect(config.credentials).toBe('include')
    expect(config.headers['Content-Type']).toBe('application/json')
    expect(config.headers['X-CSRFToken']).toBe('test-token')
    expect(config.body).toBe(JSON.stringify({ username: 'ada', password: 'secret' }))
  })

  it.each([
    ['PUT', putJSON],
    ['PATCH', patchJSON],
    ['DELETE', deleteJSON],
  ])('sends credentials and the CSRF header with %s requests', async (method, helper) => {
    vi.mocked(fetch).mockResolvedValueOnce(response({ detail: 'ok' }))

    await helper('studio/pages/1/', { title: 'Updated' })

    const config = vi.mocked(fetch).mock.calls[0][1]
    expect(config.method).toBe(method)
    expect(config.credentials).toBe('include')
    expect(config.headers['X-CSRFToken']).toBe('test-token')
    expect(config.headers['Content-Type']).toBe('application/json')
    expect(config.body).toBe(JSON.stringify({ title: 'Updated' }))
  })

  it('sends a bodyless DELETE with the CSRF header', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(response({ detail: 'deleted' }))

    await deleteJSON('studio/pages/1/')

    const config = vi.mocked(fetch).mock.calls[0][1]
    expect(config.method).toBe('DELETE')
    expect(config.credentials).toBe('include')
    expect(config.headers['X-CSRFToken']).toBe('test-token')
    expect(config.body).toBeUndefined()
  })

  it('posts multipart data without setting a Content-Type header', async () => {
    const formData = new FormData()
    formData.append('title', 'Cover image')
    vi.mocked(fetch).mockResolvedValueOnce(response({ id: 7 }))

    await postForm('studio/upload/', formData)

    const config = vi.mocked(fetch).mock.calls[0][1]
    expect(config.method).toBe('POST')
    expect(config.credentials).toBe('include')
    expect(config.headers['X-CSRFToken']).toBe('test-token')
    expect(config.headers['Content-Type']).toBeUndefined()
    expect(config.body).toBe(formData)
  })

  it('normalises server errors with status and field messages', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      response({ old_password: ['Wrong password.'], detail: 'Please correct the errors.' }, { ok: false, status: 400 }),
    )

    await expect(postJSON('studio/password/', {})).rejects.toMatchObject({
      status: 400,
      messages: ['Please correct the errors.', 'Old password: Wrong password.'],
    })
  })

  it('normalises network failures with a zero status', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'))

    await expect(getJSON('studio/dashboard/')).rejects.toMatchObject({ status: 0 })
  })
})
