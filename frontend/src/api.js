const API_BASE = import.meta.env.VITE_API_BASE_URL || ''

const LOAD_ERROR = 'We could not load this section right now. Please try again.'
const SUBMIT_ERROR = 'We could not send your message right now. Please try again.'

const studioRequests = new Set()

export function abortStudioRequests() {
  studioRequests.forEach((controller) => controller.abort())
  studioRequests.clear()
}

export function getCookie(name) {
  if (typeof document === 'undefined' || !document.cookie) return ''
  const prefix = `${encodeURIComponent(name)}=`
  const cookies = String(document.cookie).split(';')
  for (const cookie of cookies) {
    const trimmed = cookie.trim()
    if (trimmed.startsWith(prefix)) {
      try {
        return decodeURIComponent(trimmed.slice(prefix.length))
      } catch {
        return trimmed.slice(prefix.length)
      }
    }
  }
  return ''
}

function apiUrl(path) {
  return `${API_BASE}/api/${path.replace(/^\/+/, '')}`
}

function humanise(value) {
  return String(value)
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (character) => character.toUpperCase())
}

export function apiMessages(data) {
  const messages = []

  const add = (value, prefix = '') => {
    if (value === null || value === undefined || value === '') return
    if (Array.isArray(value)) {
      value.forEach((item) => add(item, prefix))
      return
    }
    if (typeof value === 'object') {
      Object.entries(value).forEach(([key, item]) => {
        add(item, prefix ? `${prefix} ${humanise(key)}` : humanise(key))
      })
      return
    }
    messages.push(prefix ? `${prefix}: ${String(value)}` : String(value))
  }

  if (data && typeof data === 'object') {
    if (typeof data.detail === 'string' && data.detail) messages.push(data.detail)
    Object.entries(data).forEach(([key, value]) => {
      if (key !== 'detail') add(value, humanise(key))
    })
  } else {
    add(data)
  }

  return [...new Set(messages)]
}

export class ApiError extends Error {
  constructor(message, { status = 0, messages = [], data = null, cause } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.messages = messages
    this.data = data
    if (cause !== undefined) this.cause = cause
  }
}

function makeApiError(status, data, fallback) {
  const messages = apiMessages(data)
  return new ApiError(messages.join(' ') || fallback, { status, messages, data })
}

async function readJson(response) {
  return response.json().catch(() => ({}))
}

function cancelledError(cause) {
  const error = new ApiError('Request cancelled.', { status: 0, messages: [], cause })
  error.silent = true
  return error
}

async function performRequest(method, path, { body, json = false, fallback } = {}) {
  const url = apiUrl(path)
  const headers = { Accept: 'application/json' }
  if (method !== 'GET' && method !== 'HEAD') {
    headers['X-CSRFToken'] = getCookie('csrftoken')
  }
  if (json) headers['Content-Type'] = 'application/json'

  const config = { method, credentials: 'include', headers }
  if (body !== undefined) config.body = body

  const controller = path.startsWith('studio/') ? new AbortController() : null
  if (controller) {
    config.signal = controller.signal
    studioRequests.add(controller)
  }

  try {
    let response
    try {
      response = await fetch(url, config)
    } catch (error) {
      if (error?.name === 'AbortError') throw cancelledError(error)
      const message = method === 'GET' ? LOAD_ERROR : SUBMIT_ERROR
      console.error('API request failed', method, url, error)
      throw new ApiError(message, { status: 0, messages: [], cause: error })
    }

    const data = await readJson(response)
    if (!response.ok) {
      if (controller?.signal.aborted) throw cancelledError()
      const message = fallback || (method === 'GET' ? LOAD_ERROR : SUBMIT_ERROR)
      console.error('API request returned an error', response.status, method, url, data)
      throw makeApiError(response.status, data, message)
    }
    return data
  } finally {
    if (controller) studioRequests.delete(controller)
  }
}

export async function getJSON(path) {
  return performRequest('GET', path)
}

export async function postJSON(path, payload) {
  return performRequest('POST', path, { body: JSON.stringify(payload), json: true })
}

export async function putJSON(path, payload) {
  return performRequest('PUT', path, { body: JSON.stringify(payload), json: true })
}

export async function patchJSON(path, payload) {
  return performRequest('PATCH', path, { body: JSON.stringify(payload), json: true })
}

export async function deleteJSON(path, payload) {
  if (payload === undefined) return performRequest('DELETE', path)
  return performRequest('DELETE', path, { body: JSON.stringify(payload), json: true })
}

export async function postForm(path, formData) {
  return performRequest('POST', path, { body: formData })
}

/**
 * Upload a form with browser upload progress. The regular fetch helpers cannot
 * report how much of a file has been sent, so the media queue uses XHR while
 * keeping the same CSRF, credentials and error shape as the rest of the studio.
 */
export function postFormWithProgress(path, formData, onProgress, { fallback = SUBMIT_ERROR } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', apiUrl(path))
    xhr.withCredentials = true
    xhr.setRequestHeader('Accept', 'application/json')
    xhr.setRequestHeader('X-CSRFToken', getCookie('csrftoken'))

    if (xhr.upload && typeof onProgress === 'function') {
      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable || !event.total) return
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)))
      }
    }

    xhr.onerror = () => {
      reject(new ApiError(fallback, { status: 0, messages: [] }))
    }
    xhr.onabort = () => {
      const error = new ApiError('Upload cancelled.', { status: 0, messages: [] })
      error.silent = true
      reject(error)
    }
    xhr.onload = () => {
      let data = {}
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : {}
      } catch {
        data = {}
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        if (typeof onProgress === 'function') onProgress(100)
        resolve(data)
        return
      }
      reject(makeApiError(xhr.status, data, fallback))
    }

    xhr.send(formData)
  })
}

export async function putForm(path, formData) {
  return performRequest('PUT', path, { body: formData })
}

export async function patchForm(path, formData) {
  return performRequest('PATCH', path, { body: formData })
}

export function queryString(params) {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      search.set(key, String(value))
    }
  })
  const result = search.toString()
  return result ? `?${result}` : ''
}
