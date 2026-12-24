import { useEffect, useState } from 'react'
import LoginScreen from './components/LoginScreen'
import PassScreen from './components/PassScreen'
import { SYNC_EVENT } from './shared/serverSync'
import {
  ATTENDANCE_KEY,
  PARTICIPANTS_KEY,
  clearSession,
  loadParticipants,
  loadSession,
  requestParticipantPass,
  saveSession,
} from './shared/eventData'

export default function App() {
  const [participants, setParticipants] = useState(loadParticipants)
  const [sessionNik, setSessionNik] = useState(loadSession)
  const [pass, setPass] = useState(null)
  const [isLoading, setIsLoading] = useState(() => Boolean(loadSession()))

  useEffect(() => {
    let cancelled = false

    async function refresh() {
      setParticipants(loadParticipants())
      if (!sessionNik) {
        setPass(null)
        setIsLoading(false)
        return
      }

      const result = await requestParticipantPass(sessionNik)
      if (cancelled) return

      if (result.ok) {
        setPass({
          participant: result.participant,
          attendanceEntry: result.attendanceEntry,
        })
      } else {
        clearSession()
        setSessionNik('')
        setPass(null)
      }
      setIsLoading(false)
    }

    refresh()

    function handleSync() {
      refresh()
    }

    window.addEventListener(SYNC_EVENT, handleSync)
    return () => {
      cancelled = true
      window.removeEventListener(SYNC_EVENT, handleSync)
    }
  }, [sessionNik])

  useEffect(() => {
    function handleStorage(event) {
      if (event.key === ATTENDANCE_KEY || event.key === PARTICIPANTS_KEY) {
        window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { scopes: ['storage'] } }))
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  async function handleLogin(nik) {
    const result = await requestParticipantPass(nik)
    if (!result.ok) return { ok: false, error: result.error }
    saveSession(result.participant.nik)
    setIsLoading(true)
    setSessionNik(result.participant.nik)
    return { ok: true }
  }

  function handleLogout() {
    clearSession()
    setSessionNik('')
    setPass(null)
  }

  if (isLoading && sessionNik) {
    return (
      <main className="login-page">
        <p className="pass-loading">Memuat tiket…</p>
      </main>
    )
  }

  if (!pass) {
    const employees = participants.length
    const familyMembers = participants.reduce(
      (sum, item) => sum + (Number(item?.familyTotal) || 1),
      0,
    )
    return (
      <LoginScreen
        onLogin={handleLogin}
        stats={{ employees, familyMembers }}
      />
    )
  }

  return (
    <PassScreen
      participant={pass.participant}
      attendanceEntry={pass.attendanceEntry}
      onLogout={handleLogout}
    />
  )
}
