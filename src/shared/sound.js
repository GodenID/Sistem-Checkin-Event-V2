import { apiRequest, getServerSound, isServerMode, setServerSound } from './serverSync.js'

const CUSTOM_SOUND_KEY = 'evt_checkin_custom_sound_v1'
const CUSTOM_SOUND_NAME_KEY = 'evt_checkin_custom_sound_name_v1'

export const MAX_CUSTOM_SOUND_BYTES = 1_500_000

let audioContext = null
let cachedSource = null
let cachedAudio = null

function getContext() {
  if (typeof window === 'undefined') return null
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) return null
  if (!audioContext) audioContext = new AudioCtx()
  return audioContext
}

// Browsers require a user gesture before audio can play.
export function ensureAudio() {
  const context = getContext()
  if (context && context.state === 'suspended') {
    context.resume().catch(() => {})
  }
  return context
}

export function loadCustomSound() {
  if (isServerMode()) return getServerSound()
  try {
    const source = localStorage.getItem(CUSTOM_SOUND_KEY)
    if (!source) return null
    return { source, name: localStorage.getItem(CUSTOM_SOUND_NAME_KEY) ?? '' }
  } catch {
    return null
  }
}

export async function requestSaveCustomSound(source, name) {
  if (!isServerMode()) return { ok: saveCustomSound(source, name) }
  try {
    await apiRequest('/sound', {
      method: 'PUT',
      body: JSON.stringify({ source, name }),
    })
    setServerSound({ source, name })
    cachedSource = null
    cachedAudio = null
    return { ok: true }
  } catch (error) {
    return { ok: false, message: error.message }
  }
}

export async function requestClearCustomSound() {
  if (!isServerMode()) {
    clearCustomSound()
    return { ok: true }
  }
  try {
    await apiRequest('/sound', { method: 'DELETE' })
    setServerSound(null)
    cachedSource = null
    cachedAudio = null
    return { ok: true }
  } catch (error) {
    return { ok: false, message: error.message }
  }
}

export function saveCustomSound(source, name) {
  try {
    localStorage.setItem(CUSTOM_SOUND_KEY, source)
    localStorage.setItem(CUSTOM_SOUND_NAME_KEY, name)
    cachedSource = null
    cachedAudio = null
    return true
  } catch {
    return false
  }
}

export function clearCustomSound() {
  try {
    localStorage.removeItem(CUSTOM_SOUND_KEY)
    localStorage.removeItem(CUSTOM_SOUND_NAME_KEY)
  } catch {
    // Ignore storage errors.
  }
  cachedSource = null
  cachedAudio = null
}

export function readSoundFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('Gagal membaca file suara'))
    reader.readAsDataURL(file)
  })
}

function playCustomSound(source, volume) {
  if (source !== cachedSource) {
    cachedAudio = new Audio(source)
    cachedSource = source
  }
  if (!cachedAudio) return
  try {
    cachedAudio.currentTime = 0
    cachedAudio.volume = volume
    cachedAudio.play().catch(() => {})
  } catch {
    // Ignore playback errors.
  }
}

export function playChime(volume = 1) {
  const level = Math.min(1, Math.max(0, Number(volume) || 0))
  if (level === 0) return

  const custom = loadCustomSound()
  if (custom?.source) {
    playCustomSound(custom.source, level)
    return
  }

  const context = ensureAudio()
  if (!context) return

  const start = context.currentTime + 0.02
  const notes = [
    { frequency: 987.77, offset: 0, duration: 0.42 },
    { frequency: 1318.51, offset: 0.12, duration: 0.6 },
  ]

  notes.forEach(({ frequency, offset, duration }) => {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, start + offset)
    gain.gain.exponentialRampToValueAtTime(0.16 * level, start + offset + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + duration)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(start + offset)
    oscillator.stop(start + offset + duration + 0.05)
  })
}
