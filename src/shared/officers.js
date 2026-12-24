import { apiRequest, getServerState, isServerMode, refreshServerState } from './serverSync.js'

export const OFFICERS_KEY = 'evt_checkin_officers_v3'
export const SCAN_SESSION_KEY = 'evt_checkin_scan_session_v3'
export const GATES = [1, 2, 3, 4, 5, 6]

export const DEMO_OFFICERS = [
  { id: 'ofc-andi', name: 'Andi Wijaya', username: 'andi', password: 'andi123', gate: 6 },
  { id: 'ofc-siti', name: 'Siti Rahmawati', username: 'siti', password: 'siti123', gate: 1 },
]

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) ?? fallback
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage may be unavailable in private browsing.
  }
}

export function loadOfficers() {
  if (isServerMode()) return getServerState().officers ?? []
  const stored = readJson(OFFICERS_KEY, null)
  if (Array.isArray(stored)) {
    return stored.map((item) => ({
      id: String(item.id ?? ''),
      name: String(item.name ?? '').trim(),
      username: String(item.username ?? '').trim(),
      password: String(item.password ?? ''),
      gate: GATES.includes(Number(item.gate)) ? Number(item.gate) : 1,
    }))
  }
  saveOfficers(DEMO_OFFICERS.map((item) => ({ ...item })))
  return DEMO_OFFICERS.map((item) => ({ ...item }))
}

export function saveOfficers(list) {
  if (isServerMode()) {
    console.warn('saveOfficers tidak dipakai pada mode server; gunakan requestSaveOfficer.')
    return
  }
  writeJson(OFFICERS_KEY, list)
}

export function createOfficerId() {
  return `ofc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

export function authenticateOfficer(username, password) {
  const target = String(username ?? '').trim().toLowerCase()
  const secret = String(password ?? '')
  if (!target || !secret) return null
  return (
    loadOfficers().find(
      (officer) =>
        String(officer.username ?? '').toLowerCase() === target &&
        String(officer.password ?? '') === secret,
    ) ?? null
  )
}

export async function requestOfficerLogin(username, password) {
  if (!isServerMode()) {
    const officer = authenticateOfficer(username, password)
    if (!officer) throw new Error('Username atau password salah.')
    return { officer, token: null }
  }
  const data = await apiRequest('/officers/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
  if (!data?.officer) throw new Error('Username atau password salah.')
  return { officer: data.officer, token: data.token ?? null }
}

export async function requestOfficerLogout() {
  if (!isServerMode()) return
  const session = loadScanSession()
  try {
    await apiRequest('/officers/session', {
      method: 'DELETE',
      headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
    })
  } catch {
    // Session may already be expired.
  }
}

export async function requestSaveOfficer(officer) {
  if (!isServerMode()) {
    const list = loadOfficers()
    const next = officer.id
      ? list.map((item) =>
          item.id === officer.id
            ? { ...item, ...officer, password: officer.password || item.password }
            : item,
        )
      : [...list, { ...officer, id: createOfficerId() }]
    saveOfficers(next)
    return { ok: true }
  }

  try {
    await apiRequest('/officers', {
      method: 'POST',
      body: JSON.stringify(officer),
    })
    await refreshServerState()
    return { ok: true }
  } catch (error) {
    return { ok: false, message: error.message }
  }
}

export async function requestDeleteOfficer(id) {
  if (!isServerMode()) {
    saveOfficers(loadOfficers().filter((officer) => officer.id !== id))
    return { ok: true }
  }
  try {
    await apiRequest(`/officers/${encodeURIComponent(id)}`, { method: 'DELETE' })
    await refreshServerState()
    return { ok: true }
  } catch (error) {
    return { ok: false, message: error.message }
  }
}

export function loadScanSession() {
  if (isServerMode()) {
    const stored = readJson(SCAN_SESSION_KEY, null)
    if (!stored?.token || !stored?.officer) return null
    return stored
  }
  const id = readJson(SCAN_SESSION_KEY, '')
  if (!id) return null
  const officer = loadOfficers().find((item) => item.id === id) ?? null
  return officer ? { officer, token: null } : null
}

export function saveScanSession(session) {
  if (isServerMode()) {
    writeJson(SCAN_SESSION_KEY, session)
    return
  }
  writeJson(SCAN_SESSION_KEY, session.officer.id)
}

export function clearScanSession() {
  try {
    localStorage.removeItem(SCAN_SESSION_KEY)
  } catch {
    // Ignore storage errors.
  }
}
