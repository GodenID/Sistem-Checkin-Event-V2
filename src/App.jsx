import { useEffect, useState } from 'react'
import LoginScreen from './components/LoginScreen'
import PassScreen from './components/PassScreen'
import { SYNC_EVENT } from './shared/serverSync'
import {
  ATTENDANCE_KEY,
  PARTICIPANTS_KEY,
  clearSession,
  findByNik,
  getAttendanceEntry,
  loadAttendance,
  loadParticipants,
  loadSession,
  saveSession,
} from './shared/eventData'

export default function App() {
  const [participants, setParticipants] = useState(loadParticipants)
  const [attendance, setAttendance] = useState(loadAttendance)
  const [sessionNik, setSessionNik] = useState(loadSession)

  useEffect(() => {
    function refresh() {
      setParticipants(loadParticipants())
      setAttendance(loadAttendance())
    }
    function handleStorage(event) {
      if (event.key === PARTICIPANTS_KEY || event.key === ATTENDANCE_KEY) refresh()
    }
    window.addEventListener('storage', handleStorage)
    window.addEventListener(SYNC_EVENT, refresh)
    return () => {
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener(SYNC_EVENT, refresh)
    }
  }, [])

  const participant = findByNik(participants, sessionNik)
  const attendanceEntry = participant
    ? getAttendanceEntry(attendance, participant.registrationId)
    : null

  function handleLogin(selected) {
    saveSession(selected.nik)
    setSessionNik(selected.nik)
  }

  function handleLogout() {
    clearSession()
    setSessionNik('')
  }

  if (!participant) {
    return <LoginScreen participants={participants} onLogin={handleLogin} />
  }

  return (
    <PassScreen
      participant={participant}
      attendanceEntry={attendanceEntry}
      onLogout={handleLogout}
    />
  )
}
