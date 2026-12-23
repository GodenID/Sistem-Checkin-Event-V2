import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ATTENDANCE_KEY,
  PARTICIPANTS_KEY,
  formatClock,
  getAttendanceEntry,
  loadAttendance,
  loadParticipants,
} from '../shared/eventData'
import { EVENT_NAME } from '../shared/eventInfo'
import {
  DISPLAY_SETTINGS_KEY,
  DISPLAY_THEMES,
  getTvGates,
  loadDisplaySettings,
  saveDisplaySettings,
} from '../shared/displaySettings'
import { ensureAudio, playChime } from '../shared/sound'
import { SYNC_EVENT } from '../shared/serverSync'
import ConnectionStatus from '../components/ConnectionStatus'
import {
  IconExpand,
  IconMinimize,
  IconPlane,
  IconPlay,
  IconStop,
  IconVolume,
  IconVolumeOff,
} from '../components/Icons'
import Logo from '../components/Logo'

const POLL_INTERVAL_MS = 1500

const SIMULATION_GUESTS = [
  { name: 'Raka Pratama', familyTotal: 3 },
  { name: 'Nadia Kusuma', familyTotal: 2 },
  { name: 'Budi Santoso', familyTotal: 4 },
  { name: 'Siti Rahmawati', familyTotal: 1 },
  { name: 'Dimas Aditya', familyTotal: 5 },
  { name: 'Putri Lestari', familyTotal: 2 },
]

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

function pad(value) {
  return String(value).padStart(2, '0')
}

function formatClockSeconds(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function formatDisplayDate(date) {
  return `${DAY_NAMES[date.getDay()]}, ${date.getDate()} ${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`
}

function readTvNumber() {
  const value = Number(new URLSearchParams(window.location.search).get('tv'))
  return [1, 2, 3].includes(value) ? value : 1
}

function readKioskMode() {
  return new URLSearchParams(window.location.search).get('kiosk') === '1'
}

function isStorageAvailable() {
  try {
    const key = '__evt_checkin_test__'
    localStorage.setItem(key, '1')
    localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

function nameSizeClass(name) {
  // Include the "Bapak/Ibu " prefix when estimating rendered length.
  const length = String(name ?? '').trim().length + 10
  if (length > 36) return 'display-name--xs'
  if (length > 26) return 'display-name--sm'
  if (length > 18) return 'display-name--md'
  return ''
}

export default function DisplayApp() {
  const [tv] = useState(readTvNumber)
  const [kioskReady, setKioskReady] = useState(() => !readKioskMode())
  const [settings, setSettings] = useState(loadDisplaySettings)
  const [participants, setParticipants] = useState(loadParticipants)
  const [attendance, setAttendance] = useState(loadAttendance)
  const [currentItem, setCurrentItem] = useState(null)
  const [queueCount, setQueueCount] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isSimulating, setIsSimulating] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [storageAvailable] = useState(isStorageAvailable)

  const gates = getTvGates(settings, tv)
  const duration = settings.durationMs
  const theme = settings.theme
  const soundEnabled = settings.sound

  const participantsRef = useRef(participants)
  const snapshotRef = useRef(undefined)
  const currentRef = useRef(null)
  const queueRef = useRef([])
  const simulationIndexRef = useRef(0)
  const soundedKeyRef = useRef(null)

  useEffect(() => {
    participantsRef.current = participants
  }, [participants])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let sentinel = null

    async function acquireWakeLock() {
      try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') {
          sentinel = await navigator.wakeLock.request('screen')
        }
      } catch {
        // Wake Lock is best-effort; unsupported TVs simply stay as-is.
      }
    }

    function handleVisibility() {
      if (document.visibilityState === 'visible') acquireWakeLock()
    }

    acquireWakeLock()
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      sentinel?.release?.().catch(() => {})
    }
  }, [])

  const enqueue = useCallback((gate, item) => {
    const entry = { ...item, gate }
    if (currentRef.current) {
      queueRef.current = [...queueRef.current, entry]
    } else {
      currentRef.current = entry
      setCurrentItem(entry)
    }
    setQueueCount(queueRef.current.length)
  }, [])

  useEffect(() => {
    function checkAttendance() {
      const map = loadAttendance()
      setAttendance(map)
      const previous = snapshotRef.current
      snapshotRef.current = map
      if (!previous) return

      const arrivals = Object.keys(map)
        .map((registrationId) => ({
          registrationId,
          entry: getAttendanceEntry(map, registrationId),
          before: getAttendanceEntry(previous, registrationId),
        }))
        .filter(({ entry, before }) => {
          if (!entry || !gates.includes(Number(entry.gate))) return false
          const nowKey = entry.checkedInAt || entry.time
          const beforeKey = before ? before.checkedInAt || before.time : ''
          return Boolean(nowKey) && nowKey !== beforeKey
        })
        .sort((a, b) => String(a.entry.checkedInAt).localeCompare(String(b.entry.checkedInAt)))

      arrivals.forEach(({ registrationId, entry }) => {
        const participant =
          participantsRef.current.find((item) => item.registrationId === registrationId) ??
          loadParticipants().find((item) => item.registrationId === registrationId)
        if (!participant) return
        enqueue(Number(entry.gate), {
          name: participant.name,
          familyTotal: participant.familyTotal ?? 1,
          time: entry.time,
          key: `${registrationId}-${entry.checkedInAt || entry.time}`,
        })
      })
    }

    checkAttendance()
    const timer = window.setInterval(checkAttendance, POLL_INTERVAL_MS)

    function handleStorage(event) {
      if (event.key === ATTENDANCE_KEY) checkAttendance()
      if (event.key === PARTICIPANTS_KEY) setParticipants(loadParticipants())
      if (event.key === DISPLAY_SETTINGS_KEY) setSettings(loadDisplaySettings())
    }

    function handleSync() {
      setParticipants(loadParticipants())
      setSettings(loadDisplaySettings())
      checkAttendance()
    }

    window.addEventListener('storage', handleStorage)
    window.addEventListener(SYNC_EVENT, handleSync)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener(SYNC_EVENT, handleSync)
    }
  }, [gates, enqueue])

  useEffect(() => {
    if (!currentItem) return undefined
    const timer = window.setTimeout(() => {
      const next = queueRef.current[0] ?? null
      queueRef.current = queueRef.current.slice(1)
      currentRef.current = next
      setCurrentItem(next)
      setQueueCount(queueRef.current.length)
    }, duration)
    return () => window.clearTimeout(timer)
  }, [currentItem, duration])

  useEffect(() => {
    function handleFullscreenChange() {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  }, [])

  useEffect(() => {
    if (!isSimulating) return undefined

    function pushSimulation() {
      const index = simulationIndexRef.current
      simulationIndexRef.current += 1
      const gate = gates[index % gates.length]
      const guest = SIMULATION_GUESTS[index % SIMULATION_GUESTS.length]
      enqueue(gate, {
        name: guest.name,
        familyTotal: guest.familyTotal,
        time: formatClock(new Date()),
        key: `simulation-${index}`,
      })
    }

    pushSimulation()
    const timer = window.setInterval(pushSimulation, duration + 2000)
    return () => window.clearInterval(timer)
  }, [isSimulating, gates, enqueue, duration])

  useEffect(() => {
    if (!currentItem || !soundEnabled) return
    if (soundedKeyRef.current === currentItem.key) return
    soundedKeyRef.current = currentItem.key
    playChime(settings.volume)
  }, [currentItem, soundEnabled, settings.volume])

  useEffect(() => {
    function unlock() {
      ensureAudio()
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])

  function updateSettings(patch) {
    const next = saveDisplaySettings({ ...settings, ...patch })
    setSettings(next)
  }

  function toggleSound() {
    const next = !soundEnabled
    updateSettings({ sound: next })
    if (next) playChime(settings.volume)
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {})
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {})
    }
  }

  function startKiosk() {
    ensureAudio()
    document.documentElement.requestFullscreen?.().catch(() => {})
    setKioskReady(true)
  }

  const gateStats = useMemo(() => {
    const registered = new Set(participants.map((item) => item.registrationId))
    return gates.map((gate) => ({
      gate,
      checked: Object.keys(attendance).filter((registrationId) => {
        if (!registered.has(registrationId)) return false
        return Number(getAttendanceEntry(attendance, registrationId)?.gate) === gate
      }).length,
    }))
  }, [attendance, participants, gates])

  const checkedInCount = gateStats.reduce((sum, item) => sum + item.checked, 0)
  const totalFamilies = participants.length
  const percent = totalFamilies > 0 ? Math.round((checkedInCount / totalFamilies) * 100) : 0

  const dataStatus = !storageAvailable
    ? { tone: 'error', text: 'Penyimpanan tidak tersedia' }
    : totalFamilies === 0
      ? { tone: 'warning', text: 'Belum ada data peserta' }
      : { tone: 'ok', text: 'Data lokal aktif' }

  const canFullscreen =
    typeof document !== 'undefined' &&
    typeof document.documentElement.requestFullscreen === 'function'

  if (!kioskReady) {
    return (
      <div className={`display-page theme-${theme}`}>
        <div className="kiosk-card">
          <Logo variant={theme === 'navy' ? 'original' : 'ink'} className="gateon-logo--tv" />
          <span className="kiosk-caption">TV {tv} · Gate {gates.join(' & ')}</span>
          <h1>{EVENT_NAME}</h1>
          <p>
            Tekan tombol untuk memulai mode TV: layar penuh, suara aktif, dan layar tetap menyala.
          </p>
          <button type="button" className="kiosk-button" onClick={startKiosk}>
            Mulai Mode TV
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className={`display-page theme-${theme} ${isFullscreen ? 'is-fullscreen' : ''}`}>
      <IconPlane className="display-plane" size={48} />
      <div className="display-frame">
        <header className="display-header">
          <div className="display-brand">
            <Logo variant={theme === 'navy' ? 'original' : 'ink'} className="gateon-logo--tv" />
          </div>
          <div className="display-event">{EVENT_NAME}</div>
          <div className="display-header-right">
            <div className="display-tv">
              <span className="display-tv-pill">TV {tv}</span>
              <span className="display-tv-gates">Gate {gates.join(' & ')}</span>
            </div>
            <div className="display-controls">
              <div className="display-themes" role="group" aria-label="Background display">
                {DISPLAY_THEMES.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`display-theme-dot display-theme-dot--${option.id} ${theme === option.id ? 'is-active' : ''}`}
                    onClick={() => updateSettings({ theme: option.id })}
                    aria-label={`Background ${option.label}`}
                    aria-pressed={theme === option.id}
                    title={`Background ${option.label}`}
                  />
                ))}
              </div>
              <button
                type="button"
                className={`display-control ${isSimulating ? 'is-active' : ''}`}
                onClick={() => setIsSimulating((value) => !value)}
                aria-pressed={isSimulating}
              >
                {isSimulating ? <IconStop size={16} /> : <IconPlay size={16} />}
                <span>{isSimulating ? 'Stop' : 'Simulasi'}</span>
              </button>
              <button
                type="button"
                className="display-control display-control--icon"
                onClick={toggleSound}
                aria-label={soundEnabled ? 'Matikan suara' : 'Aktifkan suara'}
                aria-pressed={soundEnabled}
                title={soundEnabled ? 'Matikan suara' : 'Aktifkan suara'}
              >
                {soundEnabled ? <IconVolume size={16} /> : <IconVolumeOff size={16} />}
              </button>
              {canFullscreen && (
                <button
                  type="button"
                  className="display-control display-control--icon"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                  title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                >
                  {isFullscreen ? <IconMinimize size={16} /> : <IconExpand size={16} />}
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="display-stage">
          <div className="display-topline">
            <div className="display-live">
              <span className="display-live-dot" aria-hidden="true" />
              <span className="display-live-text">LIVE</span>
              <span className="display-terminal">Terminal · Gate {gates.join(' & ')}</span>
              <span className="display-stat">
                <b className="tabular">{checkedInCount}</b>
                <span className="display-stat-sep">/</span>
                <span className="tabular">{totalFamilies}</span>
                <span>keluarga sudah check in · {percent}%</span>
              </span>
              <span className={`display-data-status display-data-status--${dataStatus.tone}`}>
                <span className="display-data-dot" aria-hidden="true" />
                {dataStatus.text}
              </span>
              <ConnectionStatus />
            </div>
            <div className="display-clock">
              <span className="display-clock-time tabular">{formatClockSeconds(now)}</span>
              <span className="display-clock-date">{formatDisplayDate(now)}</span>
            </div>
          </div>

          {currentItem ? (
            <section
              key={currentItem.key}
              className="display-welcome-card"
              aria-live="polite"
              aria-label={`Sambutan Gate ${currentItem.gate}`}
            >
              <span className="display-card-watermark tabular" aria-hidden="true">
                {String(currentItem.gate).padStart(2, '0')}
              </span>
              <IconPlane className="display-takeoff" size={26} />
              <div className="display-card-top">
                <span className="display-gate">
                  <IconPlane size={14} />
                  Gate {currentItem.gate}
                </span>
                <div className="display-card-top-right">
                  <span className="display-time tabular">{currentItem.time}</span>
                  <span className="display-stamp">Checked in</span>
                </div>
              </div>
              <div className="display-welcome">
                <span className="display-welcome-kicker">
                  <span className="display-kicker-dot" aria-hidden="true" />
                  Check in berhasil
                </span>
                <span className="display-welcome-label">Selamat datang keluarga</span>
                <strong className={`display-name ${nameSizeClass(currentItem.name)}`}>
                  Bapak/Ibu {currentItem.name}
                </strong>
                <span className="display-family">
                  Total keluarga <b className="tabular">{currentItem.familyTotal}</b> orang
                </span>
              </div>
              <div className="display-card-bottom">
                <div className="display-progress" aria-hidden="true">
                  <span
                    className="display-progress-fill"
                    style={{ animationDuration: `${duration}ms` }}
                  />
                </div>
                <div className="display-card-meta">
                  <span className={`display-queue ${queueCount > 0 ? 'is-waiting' : ''}`}>
                    <IconPlane size={12} />
                    {queueCount > 0 ? `+${queueCount} keluarga menunggu` : 'Tidak ada antrean'}
                  </span>
                  <span className="display-card-meta-gate tabular">
                    Gate {currentItem.gate} · {currentItem.time}
                  </span>
                </div>
              </div>
            </section>
          ) : (
            <section className="display-idle-card" aria-label="Menunggu peserta check in">
              <div className="display-board">
                <div className="display-board-head">
                  <span>Gate</span>
                  <span>Status</span>
                </div>
                {gateStats.map(({ gate, checked }) => (
                  <div key={gate} className="display-board-row">
                    <span className="display-board-gate">
                      <span className="display-board-number tabular">
                        {String(gate).padStart(2, '0')}
                      </span>
                      <span>Gate {gate}</span>
                    </span>
                    <span className="display-board-status">
                      <span className="display-board-dot" aria-hidden="true" />
                      {checked} keluarga check in
                    </span>
                  </div>
                ))}
              </div>
              <p className="display-idle-text">Menunggu peserta check in</p>
            </section>
          )}
        </main>
      </div>
    </div>
  )
}
