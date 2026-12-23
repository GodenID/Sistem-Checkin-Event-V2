import { apiRequest, getServerState, isServerMode, setServerState } from './serverSync.js'

export const DISPLAY_SETTINGS_KEY = 'evt_display_settings_v1'

export const DISPLAY_THEMES = [
  { id: 'soft', label: 'Hangat' },
  { id: 'navy', label: 'Navy' },
  { id: 'red', label: 'Merah' },
]

const DEFAULT_TV_GATES = {
  1: [1, 2],
  2: [3, 4],
  3: [5, 6],
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function normalizeGates(value) {
  if (!Array.isArray(value) || value.length !== 2) return null
  const gates = value.map(Number)
  if (gates.some((gate) => !Number.isInteger(gate) || gate < 1 || gate > 6)) return null
  return gates
}

export function createDefaultSettings() {
  return {
    tvGates: {
      1: [...DEFAULT_TV_GATES[1]],
      2: [...DEFAULT_TV_GATES[2]],
      3: [...DEFAULT_TV_GATES[3]],
    },
    durationMs: 10000,
    theme: 'soft',
    sound: true,
    volume: 0.7,
  }
}

export function normalizeSettings(value) {
  const defaults = createDefaultSettings()
  const tvGates = {}
  for (const tv of [1, 2, 3]) {
    tvGates[tv] = normalizeGates(value?.tvGates?.[tv]) ?? defaults.tvGates[tv]
  }

  const duration = Number(value?.durationMs)
  const volume = Number(value?.volume)

  return {
    tvGates,
    durationMs: Number.isFinite(duration) ? clamp(Math.round(duration), 4000, 30000) : defaults.durationMs,
    theme: DISPLAY_THEMES.some((theme) => theme.id === value?.theme) ? value.theme : defaults.theme,
    sound: typeof value?.sound === 'boolean' ? value.sound : defaults.sound,
    volume: Number.isFinite(volume) ? clamp(volume, 0, 1) : defaults.volume,
  }
}

export function loadDisplaySettings() {
  if (isServerMode()) {
    return normalizeSettings(getServerState().settings)
  }
  try {
    const raw = localStorage.getItem(DISPLAY_SETTINGS_KEY)
    if (!raw) return createDefaultSettings()
    return normalizeSettings(JSON.parse(raw))
  } catch {
    return createDefaultSettings()
  }
}

export function saveDisplaySettings(settings) {
  const normalized = normalizeSettings(settings)
  if (isServerMode()) {
    setServerState({ settings: normalized })
    apiRequest('/settings', {
      method: 'PUT',
      body: JSON.stringify(normalized),
    }).catch((error) => console.error('Gagal menyimpan pengaturan display:', error))
    return normalized
  }
  try {
    localStorage.setItem(DISPLAY_SETTINGS_KEY, JSON.stringify(normalized))
  } catch {
    // Storage may be unavailable in private browsing.
  }
  return normalized
}

export function getTvGates(settings, tv) {
  return settings?.tvGates?.[tv] ?? DEFAULT_TV_GATES[tv] ?? DEFAULT_TV_GATES[1]
}

export function findDuplicateGates(tvGates) {
  const counts = new Map()
  for (const tv of [1, 2, 3]) {
    for (const gate of tvGates[tv] ?? []) {
      const number = Number(gate)
      counts.set(number, (counts.get(number) ?? 0) + 1)
    }
  }
  return [...counts.entries()]
    .filter(([, count]) => count > 1)
    .map(([gate]) => gate)
    .sort((a, b) => a - b)
}
