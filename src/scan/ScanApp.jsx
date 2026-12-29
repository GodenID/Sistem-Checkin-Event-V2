import { useCallback, useEffect, useRef, useState } from 'react'
import ConnectionStatus from '../components/ConnectionStatus'
import { IconAlert, IconCheck, IconClose, IconLogout, IconQr, IconSearch } from '../components/Icons'
import Logo from '../components/Logo'
import TicketTypeBadge from '../components/TicketTypeBadge'
import {
  ATTENDANCE_KEY,
  getAttendanceEntry,
  loadAttendance,
  normalizeText,
  requestScanCheckIn,
  requestScanLookup,
} from '../shared/eventData'
import {
  clearScanSession,
  loadScanSession,
  requestOfficerLogin,
  requestOfficerLogout,
  saveScanSession,
} from '../shared/officers'
import { SYNC_EVENT } from '../shared/serverSync'
import { EVENT_NAME } from '../shared/eventInfo'
import { playChime } from '../shared/sound'
import CameraScanner from './CameraScanner'

function OfficerLogin({ onLogin }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSubmitting) return
    setIsSubmitting(true)
    try {
      const session = await requestOfficerLogin(username, password)
      onLogin(session)
    } catch (err) {
      setError(err.message || 'Username atau password salah. Hubungi admin jika belum memiliki akun.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="scan-login">
      <div className="scan-login-card">
        <div className="scan-brand">
          <div>
            <Logo className="gateon-logo--login" />
            <div className="scan-brand-sub">Halaman Petugas Scan</div>
          </div>
        </div>

        <div className="scan-accent" aria-hidden="true" />

        <p className="event-name">{EVENT_NAME}</p>
        <h1 className="scan-login-title">Masuk sebagai petugas</h1>
        <p className="scan-login-desc">
          Gunakan akun yang dibuat admin. Gate penugasan Anda akan otomatis tercatat pada check in peserta.
        </p>

        <form className="scan-form" onSubmit={handleSubmit}>
          <label className="scan-label" htmlFor="officer-username">Username</label>
          <input
            id="officer-username"
            className="scan-input"
            type="text"
            autoComplete="username"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Contoh: andi"
            value={username}
            onChange={(event) => { setUsername(event.target.value); setError('') }}
          />

          <label className="scan-label" htmlFor="officer-password">Password</label>
          <input
            id="officer-password"
            className="scan-input"
            type="password"
            autoComplete="current-password"
            placeholder="Password petugas"
            value={password}
            onChange={(event) => { setPassword(event.target.value); setError('') }}
          />

          {error && (
            <p className="scan-error" role="alert">
              <IconAlert size={15} />
              <span>{error}</span>
            </p>
          )}

          <button
            type="submit"
            className="scan-btn scan-btn--primary"
            disabled={!username.trim() || !password || isSubmitting}
          >
            {isSubmitting ? 'Memeriksa…' : 'Masuk'}
          </button>
        </form>

        <p className="scan-footnote">Dikelola oleh admin melalui panel /backdoor.</p>
      </div>
    </main>
  )
}

function ResultModal({ result, onConfirm, onCancel }) {
  const { participant, entry, gate } = result
  const alreadyUsed = Boolean(entry)

  return (
    <div className="scan-modal-backdrop" onClick={onCancel} role="presentation">
      <div
        className="scan-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="scan-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="scan-modal-head">
          <div>
            <span className="scan-caption">Hasil Scan</span>
            <h2 id="scan-modal-title">{participant.name}</h2>
          </div>
          <button type="button" className="scan-icon-btn" onClick={onCancel} aria-label="Tutup">
            <IconClose size={19} />
          </button>
        </div>

        <div className="scan-ticket-band">
          <span className="scan-ticket-label">Berikan tiket kepada peserta</span>
          <TicketTypeBadge ticketType={participant.ticketType} large />
        </div>

        <div className="scan-modal-meta">
          <div>
            <span>Registration ID</span>
            <strong className="tabular">{participant.registrationId}</strong>
          </div>
          <div>
            <span>NIK</span>
            <strong className="tabular">{participant.nik}</strong>
          </div>
          <div>
            <span>Total Keluarga</span>
            <strong className="tabular">{participant.familyTotal ?? 1}</strong>
          </div>
        </div>

        {alreadyUsed ? (
          <div className="scan-alert scan-alert--error" role="alert">
            <IconAlert size={17} />
            <span>
              Sudah check in pukul {entry.time}
              {entry.gate ? ` di Gate ${entry.gate}` : ''}
              {entry.officerName ? ` oleh ${entry.officerName}` : ''}. QR tidak dapat dipakai lagi.
            </span>
          </div>
        ) : (
          <div className="scan-alert scan-alert--info">
            <IconQr size={17} />
            <span>Konfirmasi check in akan tercatat di <strong>Gate {gate}</strong>.</span>
          </div>
        )}

        <div className="scan-modal-actions">
          <button type="button" className="scan-btn scan-btn--outline" onClick={onCancel}>
            Batal
          </button>
          <button
            type="button"
            className="scan-btn scan-btn--primary"
            disabled={alreadyUsed}
            onClick={onConfirm}
          >
            <IconCheck size={17} />
            <span>Konfirmasi</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export default function ScanApp() {
  const [scanSession, setScanSession] = useState(loadScanSession)
  const officer = scanSession?.officer ?? null
  const [attendance, setAttendance] = useState(loadAttendance)
  const [code, setCode] = useState('')
  const [result, setResult] = useState(null)
  const [notFound, setNotFound] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [recent, setRecent] = useState([])
  const [cameraOpen, setCameraOpen] = useState(false)
  const lastSourceRef = useRef('manual')
  const inputRef = useRef(null)

  const focusInput = useCallback(() => {
    window.setTimeout(() => inputRef.current?.focus(), 30)
  }, [])

  useEffect(() => {
    if (officer) focusInput()
  }, [officer, focusInput])

  useEffect(() => {
    if (!feedback) return undefined
    const timer = window.setTimeout(() => setFeedback(null), 3200)
    return () => window.clearTimeout(timer)
  }, [feedback])

  useEffect(() => {
    function refresh() {
      setAttendance(loadAttendance())
    }
    function handleStorage(event) {
      if (event.key === ATTENDANCE_KEY) refresh()
    }
    window.addEventListener('storage', handleStorage)
    window.addEventListener(SYNC_EVENT, refresh)
    return () => {
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener(SYNC_EVENT, refresh)
    }
  }, [])

  function handleLogin(session) {
    saveScanSession(session)
    setScanSession(session)
  }

  function handleLogout() {
    requestOfficerLogout()
    clearScanSession()
    setScanSession(null)
    setCode('')
    setResult(null)
  }

  const processValue = useCallback(
    async (rawValue) => {
      const value = normalizeText(rawValue)
      if (!value) return

      const response = await requestScanLookup(value, scanSession)
      if (!response.ok) {
        if (response.reason === 'unauthorized') {
          clearScanSession()
          setScanSession(null)
          setFeedback({ tone: 'error', message: 'Sesi petugas berakhir. Silakan login ulang.' })
          return
        }
        setNotFound(value)
        setCode('')
        focusInput()
        return
      }

      setNotFound('')
      setResult({
        participant: response.participant,
        entry: response.entry,
        gate: officer?.gate ?? null,
        rawCode: value,
      })
      setCode('')
    },
    [scanSession, officer, focusInput],
  )

  function handleScanSubmit(event) {
    event.preventDefault()
    lastSourceRef.current = 'manual'
    processValue(code)
  }

  const handleCameraDecoded = useCallback(
    (value) => {
      lastSourceRef.current = 'camera'
      setCameraOpen(false)
      processValue(value)
    },
    [processValue],
  )

  async function handleConfirm() {
    if (!result || result.entry) return
    const response = await requestScanCheckIn(result.rawCode, scanSession)

    if (!response.ok) {
      if (response.reason === 'used') {
        setResult((previous) =>
          previous
            ? { ...previous, entry: response.entry ?? { time: '', gate: null, officerName: '' } }
            : previous,
        )
        setFeedback({ tone: 'error', message: 'QR sudah terpakai dan tidak dapat dipakai lagi.' })
      } else if (response.reason === 'not_found') {
        setResult(null)
        setNotFound(result.rawCode)
        setFeedback({ tone: 'error', message: 'Peserta tidak ditemukan.' })
      } else if (response.reason === 'unauthorized') {
        setFeedback({ tone: 'error', message: 'Sesi petugas berakhir. Silakan login ulang.' })
        handleLogout()
      } else {
        setFeedback({ tone: 'error', message: 'Gagal menyimpan check in. Coba lagi.' })
      }
      return
    }

    setAttendance(response.attendance)
    playChime()
    setRecent((list) => [
      {
        registrationId: response.participant?.registrationId ?? result.participant.registrationId,
        name: response.participant?.name ?? result.participant.name,
        ticketType: response.participant?.ticketType ?? result.participant.ticketType,
        gate: result.gate,
        time:
          response.entry?.time ??
          getAttendanceEntry(response.attendance, result.participant.registrationId)?.time ??
          '',
      },
      ...list,
    ].slice(0, 5))
    setFeedback({
      tone: 'success',
      message: `${response.participant?.name ?? result.participant.name} berhasil check in di Gate ${result.gate}.`,
    })
    setResult(null)
    if (lastSourceRef.current === 'camera') setCameraOpen(true)
    else focusInput()
  }

  function handleCancel() {
    setResult(null)
    setNotFound('')
    if (lastSourceRef.current === 'camera') setCameraOpen(true)
    else focusInput()
  }

  if (!officer) {
    return <OfficerLogin onLogin={handleLogin} />
  }

  const checkedCount = Object.keys(attendance).length

  return (
    <div className="scan-page">
      <header className="scan-header">
        <div className="scan-brand scan-brand--compact">
          <Logo className="gateon-logo--header" />
          <span className="scan-pill">SCAN</span>
        </div>
        <div className="scan-header-right">
          <ConnectionStatus />
          <button type="button" className="scan-logout" onClick={handleLogout}>
            <IconLogout size={15} />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      <main className="scan-main">
        <p className="event-name">{EVENT_NAME}</p>
        <section className="scan-officer-card" aria-label="Petugas aktif">
          <div className="scan-officer-avatar" aria-hidden="true">
            {officer.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}
          </div>
          <div className="scan-officer-info">
            <strong>{officer.name}</strong>
            <span className="muted">@{officer.username}</span>
          </div>
          <span className="scan-gate">Gate {officer.gate}</span>
        </section>

        <section className="scan-card" aria-labelledby="scan-title">
          <div className="scan-card-head">
            <div>
              <span className="scan-caption">Check In Peserta</span>
              <h1 id="scan-title">Scan QR Code</h1>
            </div>
            <span className="scan-counter tabular">{checkedCount} hadir</span>
          </div>

          <p className="scan-desc">
            Arahkan scanner ke QR Code peserta, atau tempel isi QR / Registration ID / NIK di bawah.
          </p>

          <form className="scan-input-form" onSubmit={handleScanSubmit}>
            <div className="scan-input-wrap">
              <IconSearch size={18} />
              <input
                ref={inputRef}
                type="text"
                placeholder="QR Token, Registration ID, atau NIK"
                value={code}
                onChange={(event) => { setCode(event.target.value); setNotFound('') }}
                aria-label="Hasil scan QR"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <button type="submit" className="scan-btn scan-btn--primary" disabled={!code.trim()}>
              Cari
            </button>
          </form>

          <button
            type="button"
            className="scan-camera-btn"
            onClick={() => setCameraOpen(true)}
          >
            <IconQr size={18} />
            <span>Scan dengan Kamera HP</span>
          </button>

          {notFound && (
            <div className="scan-alert scan-alert--error" role="alert">
              <IconAlert size={17} />
              <span>Tidak ada peserta untuk &ldquo;{notFound}&rdquo;. QR belum tersambung atau salah scan.</span>
            </div>
          )}

          {feedback && (
            <div className={`scan-alert scan-alert--${feedback.tone}`} role="status">
              <IconCheck size={17} />
              <span>{feedback.message}</span>
            </div>
          )}
        </section>

        {recent.length > 0 && (
          <section className="scan-recent" aria-labelledby="recent-title">
            <h2 id="recent-title">Check In Terakhir</h2>
            <ul>
              {recent.map((item, index) => (
                <li key={`${item.registrationId}-${index}`}>
                  <div>
                    <strong>{item.name}</strong>
                    <span className="muted tabular">{item.registrationId}</span>
                  </div>
                  <div className="scan-recent-meta">
                    {item.ticketType && (
                      <TicketTypeBadge ticketType={item.ticketType} label={false} />
                    )}
                    <span className="scan-gate scan-gate--sm">Gate {item.gate}</span>
                    <span className="tabular">{item.time}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      {result && (
        <ResultModal result={result} onConfirm={handleConfirm} onCancel={handleCancel} />
      )}

      {cameraOpen && (
        <CameraScanner
          onDecoded={handleCameraDecoded}
          onClose={() => { setCameraOpen(false); focusInput() }}
        />
      )}
    </div>
  )
}
