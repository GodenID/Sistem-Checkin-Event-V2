import {
  apiRequest,
  dispatchSync,
  getServerState,
  isServerMode,
  setServerState,
} from './serverSync.js'

export const PARTICIPANTS_KEY = 'evt_checkin_participants_v3'
export const ATTENDANCE_KEY = 'evt_checkin_attendance_v3'
export const SESSION_KEY = 'evt_checkin_session_v3'

export const REGISTRATION_PREFIX = 'FD27'
export const EXAMPLE_QR_TOKEN = 'F443266493DC43F383569B3A2B7A77FB'

function hashChunk(input, salt) {
  let hash = (2166136261 ^ salt) >>> 0
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0').toUpperCase()
}

export function generateHexToken(seed) {
  const value = String(seed ?? '')
  return [1, 2, 3, 4]
    .map((salt) => hashChunk(value, Math.imul(salt, 0x9e3779b1)))
    .join('')
}

const DEMO_ROWS = [
  ['FD27-00001', 'Raka Pratama', '1024', 'Operasional', 3, EXAMPLE_QR_TOKEN],
  ['FD27-00002', 'Nadia Kusuma', '20230001', 'Teknologi Informasi', 2, ''],
  ['FD27-00003', 'Budi Santoso', '981234567890', 'Keuangan', 4, ''],
  ['FD27-00004', 'Siti Rahmawati', '8821', 'Sumber Daya Manusia', 1, ''],
  ['FD27-00005', 'Dimas Aditya', '20230145', 'Operasional', 5, ''],
  ['FD27-00006', 'Putri Lestari', '45001987', 'Pemasaran', 2, ''],
  ['FD27-00007', 'Andi Wijaya', '77102', 'Teknologi Informasi', 3, ''],
  ['FD27-00008', 'Dewi Anggraini', '2022999912', 'Keuangan', 1, ''],
  ['FD27-00009', 'Fajar Nugroho', '9901', 'Operasional', 4, ''],
  ['FD27-00010', 'Intan Permata', '20230456', 'Pemasaran', 2, ''],
  ['FD27-00011', 'Hendra Gunawan', '330045', 'Logistik', 6, ''],
  ['FD27-00012', 'Maya Sari', '20230278', 'Sumber Daya Manusia', 3, ''],
  ['FD27-00013', 'Reza Mahendra', '6099', 'Teknologi Informasi', 1, ''],
  ['FD27-00014', 'Lina Marlina', '20230099', 'Keuangan', 2, ''],
  ['FD27-00015', 'Taufik Hidayat', '1234567', 'Operasional', 4, ''],
]

export const DEMO_PARTICIPANTS = DEMO_ROWS.map(
  ([registrationId, name, nik, division, familyTotal, token], index) => ({
    registrationId,
    name,
    nik,
    division,
    familyTotal,
    ticketType: index % 2 === 0 ? 'biru' : 'hijau',
    qrToken: token || generateHexToken(registrationId),
  }),
)

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return parsed ?? fallback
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

function removeKey(key) {
  try {
    localStorage.removeItem(key)
  } catch {
    // Ignore storage errors.
  }
}

export function normalizeText(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ')
}

export function normalizeTicketType(value) {
  const raw = String(value ?? '').trim().toLowerCase()
  return raw === 'hijau' || raw === 'green' || raw === 'hijau tua' ? 'hijau' : 'biru'
}

export function loadParticipants() {
  if (isServerMode()) return getServerState().participants ?? []
  const stored = readJson(PARTICIPANTS_KEY, null)
  if (Array.isArray(stored)) {
    return stored.map((item) => ({
      registrationId: normalizeText(item.registrationId),
      name: normalizeText(item.name),
      nik: normalizeText(item.nik),
      division: normalizeText(item?.division),
      familyTotal: Math.max(1, Number.parseInt(item?.familyTotal, 10) || 1),
      qrToken: normalizeText(item?.qrToken),
      ticketType: normalizeTicketType(item?.ticketType),
    }))
  }
  const seeded = DEMO_PARTICIPANTS.map((item) => ({ ...item }))
  saveParticipants(seeded)
  return seeded
}

export function saveParticipants(list, mode = 'sync') {
  if (isServerMode()) {
    setServerState({ participants: list })
    apiRequest('/participants', {
      method: 'PUT',
      body: JSON.stringify({ participants: list, mode }),
    }).catch((error) => console.error('Gagal menyimpan peserta:', error))
    return
  }
  writeJson(PARTICIPANTS_KEY, list)
}

export function resetDemoData() {
  if (isServerMode()) {
    apiRequest('/reset-demo', { method: 'POST' }).catch((error) =>
      console.error('Gagal mereset data:', error),
    )
    clearSession()
    return
  }
  saveParticipants(DEMO_PARTICIPANTS.map((item) => ({ ...item })))
  saveAttendance({})
  clearSession()
}

export function loadAttendance() {
  if (isServerMode()) return getServerState().attendance ?? {}
  const stored = readJson(ATTENDANCE_KEY, {})
  return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}
}

export function saveAttendance(map) {
  if (isServerMode()) {
    setServerState({ attendance: map })
    return
  }
  writeJson(ATTENDANCE_KEY, map)
}

export async function requestCheckIn(registrationId, options = {}) {
  if (!isServerMode()) {
    return { ok: true, attendance: markAttendance(registrationId, options) }
  }
  try {
    const data = await apiRequest(`/attendance/${encodeURIComponent(registrationId)}`, {
      method: 'PUT',
      body: JSON.stringify(options),
    })
    setServerState({ attendance: data.attendance })
    dispatchSync(['attendance'])
    return { ok: true, attendance: data.attendance, entry: data.entry }
  } catch (error) {
    if (error.status === 409) {
      return { ok: false, reason: 'used', entry: error.body?.entry }
    }
    return { ok: false, reason: 'error', message: error.message }
  }
}

export async function requestParticipantPass(nik) {
  const value = normalizeText(nik)
  if (!value) return { ok: false, error: 'NIK wajib diisi.' }

  if (!isServerMode()) {
    const participant = findByNik(loadParticipants(), value)
    if (!participant) return { ok: false, error: 'NIK tidak terdaftar.' }
    return {
      ok: true,
      participant,
      attendanceEntry: getAttendanceEntry(loadAttendance(), participant.registrationId),
    }
  }

  try {
    const data = await apiRequest('/participants/pass', {
      method: 'POST',
      body: JSON.stringify({ nik: value }),
    })
    return {
      ok: true,
      participant: data.participant,
      attendanceEntry: data.attendanceEntry ?? null,
    }
  } catch (error) {
    return {
      ok: false,
      error: error.status === 404 ? 'NIK tidak terdaftar.' : 'Gagal memuat tiket. Coba lagi.',
    }
  }
}

export async function requestScanLookup(code, session = null) {
  if (!isServerMode()) {
    const participant = findByNik(loadParticipants(), code)
    if (!participant) return { ok: false, reason: 'not_found' }
    return {
      ok: true,
      participant,
      entry: getAttendanceEntry(loadAttendance(), participant.registrationId),
    }
  }

  try {
    const data = await apiRequest('/officers/lookup', {
      method: 'POST',
      headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
      body: JSON.stringify({ code }),
    })
    return { ok: true, participant: data.participant, entry: data.entry ?? null }
  } catch (error) {
    if (error.status === 401) return { ok: false, reason: 'unauthorized' }
    return { ok: false, reason: 'not_found' }
  }
}

export async function requestScanCheckIn(code, session = null) {
  const officer = session?.officer ?? null

  if (!isServerMode()) {
    const participant = findByNik(loadParticipants(), code)
    if (!participant) return { ok: false, reason: 'not_found' }
    const entry = getAttendanceEntry(loadAttendance(), participant.registrationId)
    if (entry) return { ok: false, reason: 'used', entry, participant }
    const attendance = markAttendance(participant.registrationId, {
      gate: officer?.gate ?? null,
      officerName: officer?.name ?? '',
    })
    return {
      ok: true,
      participant,
      entry: getAttendanceEntry(attendance, participant.registrationId),
      attendance,
    }
  }

  try {
    const data = await apiRequest('/checkin', {
      method: 'POST',
      headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
      body: JSON.stringify({ code }),
    })
    setServerState({ attendance: data.attendance })
    dispatchSync(['attendance'])
    return {
      ok: true,
      participant: data.participant,
      entry: data.entry,
      attendance: data.attendance,
    }
  } catch (error) {
    if (error.status === 409) {
      return {
        ok: false,
        reason: 'used',
        entry: error.body?.entry,
        participant: error.body?.participant,
      }
    }
    if (error.status === 404) return { ok: false, reason: 'not_found' }
    if (error.status === 401) return { ok: false, reason: 'unauthorized' }
    return { ok: false, reason: 'error', message: error.message }
  }
}

export async function requestUndoCheckIn(registrationId) {
  if (!isServerMode()) {
    return { ok: true, attendance: unmarkAttendance(registrationId) }
  }
  try {
    const data = await apiRequest(`/attendance/${encodeURIComponent(registrationId)}`, {
      method: 'DELETE',
    })
    setServerState({ attendance: data.attendance })
    dispatchSync(['attendance'])
    return { ok: true, attendance: data.attendance }
  } catch (error) {
    return { ok: false, message: error.message }
  }
}

export async function requestDeleteParticipant(registrationId) {
  if (!isServerMode()) {
    const participants = loadParticipants().filter(
      (item) => item.registrationId !== registrationId,
    )
    saveParticipants(participants)
    const attendance = loadAttendance()
    delete attendance[registrationId]
    saveAttendance(attendance)
    return { ok: true, participants, attendance }
  }

  try {
    await apiRequest(`/participants/${encodeURIComponent(registrationId)}`, {
      method: 'DELETE',
    })
    const participants = (getServerState().participants ?? []).filter(
      (item) => item.registrationId !== registrationId,
    )
    const attendance = { ...(getServerState().attendance ?? {}) }
    delete attendance[registrationId]
    setServerState({ participants, attendance })
    return { ok: true, participants, attendance }
  } catch (error) {
    return { ok: false, message: error.message }
  }
}

export function getAttendanceEntry(attendance, registrationId) {
  const value = attendance?.[registrationId]
  if (!value) return null
  if (typeof value === 'string') {
    return { time: value, gate: null, officerName: '', checkedInAt: value }
  }
  return {
    time: String(value.time ?? ''),
    gate: value.gate ?? null,
    officerName: String(value.officerName ?? ''),
    checkedInAt: String(value.checkedInAt ?? value.time ?? ''),
  }
}

export function markAttendance(
  registrationId,
  { gate = null, officerName = '' } = {},
  date = new Date(),
) {
  const attendance = loadAttendance()
  attendance[registrationId] = {
    time: formatClock(date),
    gate,
    officerName,
    checkedInAt: date.toISOString(),
  }
  saveAttendance(attendance)
  return attendance
}

export function unmarkAttendance(registrationId) {
  const attendance = loadAttendance()
  delete attendance[registrationId]
  saveAttendance(attendance)
  return attendance
}

export function loadSession() {
  try {
    return localStorage.getItem(SESSION_KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveSession(nik) {
  try {
    localStorage.setItem(SESSION_KEY, nik)
  } catch {
    // Ignore storage errors.
  }
}

export function clearSession() {
  removeKey(SESSION_KEY)
}

export function formatClock(date) {
  const pad = (value) => String(value).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function findByNik(participants, nik) {
  const target = normalizeText(nik).toLowerCase()
  if (!target) return null
  return (
    participants.find((item) => String(item?.nik ?? '').toLowerCase() === target) ??
    participants.find((item) => String(item?.registrationId ?? '').toLowerCase() === target) ??
    participants.find(
      (item) => item?.qrToken && String(item.qrToken).toLowerCase() === target,
    ) ??
    null
  )
}

export function findByRegistrationId(participants, registrationId) {
  const target = normalizeText(registrationId).toLowerCase()
  if (!target) return null
  return (
    participants.find((item) => String(item?.registrationId ?? '').toLowerCase() === target) ??
    null
  )
}

export function findByToken(participants, token) {
  const target = normalizeText(token).toLowerCase()
  if (!target) return null
  return (
    participants.find(
      (item) => item?.qrToken && String(item.qrToken).toLowerCase() === target,
    ) ?? null
  )
}

export function nextRegistrationId(list) {
  const used = new Set(list.map((item) => String(item.registrationId ?? '').toUpperCase()))
  let number = 1
  while (used.has(`${REGISTRATION_PREFIX}-${String(number).padStart(5, '0')}`)) number += 1
  return `${REGISTRATION_PREFIX}-${String(number).padStart(5, '0')}`
}

export function nextQrToken(list, registrationId) {
  const used = new Set(
    list.map((item) => String(item.qrToken ?? '').toUpperCase()).filter(Boolean),
  )
  let candidate = generateHexToken(registrationId)
  let attempt = 2
  while (used.has(candidate)) {
    candidate = generateHexToken(`${registrationId}-${attempt}`)
    attempt += 1
  }
  return candidate
}
