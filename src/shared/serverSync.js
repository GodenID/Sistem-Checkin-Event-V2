let mode = 'local'
let state = { participants: [], attendance: {}, officers: [], settings: null }
let customSound = null
let socket = null
let reconnectTimer = 0

export const SYNC_EVENT = 'gateon:sync'
export const ADMIN_UNAUTHORIZED_EVENT = 'gateon:admin-unauthorized'

const ADMIN_SESSION_KEY = 'gateon_admin_session_v1'

export function loadAdminSession() {
  try {
    const raw = localStorage.getItem(ADMIN_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed?.token ? parsed : null
  } catch {
    return null
  }
}

export function saveAdminSession(session) {
  try {
    localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session))
  } catch {
    // Ignore storage errors.
  }
}

export function clearAdminSession() {
  try {
    localStorage.removeItem(ADMIN_SESSION_KEY)
  } catch {
    // Ignore storage errors.
  }
}

export function isServerMode() {
  return mode === 'server'
}

export function getServerState() {
  return state
}

export function setServerState(patch) {
  state = { ...state, ...patch }
}

export function getServerSound() {
  return customSound
}

export function setServerSound(value) {
  customSound = value
}

export function dispatchSync(scopes = []) {
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { scopes } }))
}

async function fetchJson(path, options) {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 4000)
  try {
    const response = await fetch(path, {
      ...options,
      signal: controller.signal,
      headers: { Accept: 'application/json', ...(options?.headers ?? {}) },
    })
    const body = await response.json().catch(() => null)
    return { response, body }
  } finally {
    window.clearTimeout(timer)
  }
}

async function fetchState() {
  const session = loadAdminSession()
  const { response, body } = await fetchJson('/api/state', {
    headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
  })
  if (!response.ok || !body) throw new Error(`Tidak dapat memuat data (${response.status})`)
  return body
}

async function fetchSound() {
  const { response, body } = await fetchJson('/api/sound')
  if (!response.ok) return
  customSound = body
}

function scheduleReconnect() {
  window.clearTimeout(reconnectTimer)
  reconnectTimer = window.setTimeout(() => {
    if (mode === 'server') connectSocket()
  }, 2500)
}

function connectSocket() {
  if (mode !== 'server') return
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  try {
    socket = new WebSocket(`${protocol}//${window.location.host}/ws`)
  } catch {
    scheduleReconnect()
    return
  }

  socket.addEventListener('message', async (event) => {
    let message
    try {
      message = JSON.parse(event.data)
    } catch {
      return
    }
    if (message?.type !== 'invalidate') return
    try {
      const data = await fetchState()
      state = { ...state, ...data }
      if ((message.scopes ?? []).includes('sound')) await fetchSound()
      dispatchSync(message.scopes ?? [])
    } catch {
      // Ignore transient refresh errors; the next broadcast retries.
    }
  })

  socket.addEventListener('close', () => {
    socket = null
    scheduleReconnect()
  })

  socket.addEventListener('error', () => {
    socket?.close()
  })
}

export async function initServerSync() {
  try {
    const data = await fetchState()
    state = { ...state, ...data }
    mode = 'server'
    connectSocket()
    fetchSound().catch(() => {})
    return true
  } catch {
    mode = 'local'
    return false
  }
}

export async function refreshServerState() {
  if (!isServerMode()) return null
  const data = await fetchState()
  state = { ...state, ...data }
  dispatchSync(['state'])
  return state
}

export async function apiRequest(path, options = {}) {
  const session = loadAdminSession()
  const hasExplicitAuth = Boolean(options.headers?.Authorization)
  const { response, body } = await fetchJson(`/api${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
      ...(options.headers ?? {}),
    },
  })
  if (!response.ok) {
    if (
      response.status === 401 &&
      !hasExplicitAuth &&
      path !== '/admin/login' &&
      path !== '/officers/login' &&
      path !== '/checkin' &&
      path !== '/officers/session'
    ) {
      clearAdminSession()
      window.dispatchEvent(new CustomEvent(ADMIN_UNAUTHORIZED_EVENT))
    }
    const error = new Error(body?.error ?? `Permintaan gagal (${response.status})`)
    error.status = response.status
    error.body = body
    throw error
  }
  return body
}
