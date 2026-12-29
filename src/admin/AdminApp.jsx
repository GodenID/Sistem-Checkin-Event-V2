import { useEffect, useMemo, useRef, useState } from 'react'
import ConnectionStatus from '../components/ConnectionStatus'
import { IconCheck, IconClose, IconDownload, IconRefresh } from '../components/Icons'
import Logo from '../components/Logo'
import TicketTypeBadge from '../components/TicketTypeBadge'
import QrCanvas from '../components/QrCanvas'
import QrLightbox from '../components/QrLightbox'
import { downloadQrPng } from '../shared/qrExport'
import {
  ATTENDANCE_KEY,
  PARTICIPANTS_KEY,
  getAttendanceEntry,
  normalizeTicketType,
  loadAttendance,
  loadParticipants,
  requestCheckIn,
  requestDeleteParticipant,
  requestUndoCheckIn,
  saveAttendance,
  saveParticipants,
} from '../shared/eventData'
import { EVENT_NAME } from '../shared/eventInfo'
import {
  ADMIN_UNAUTHORIZED_EVENT,
  SYNC_EVENT,
  apiRequest,
  clearAdminSession,
  isServerMode,
  loadAdminSession,
  refreshServerState,
} from '../shared/serverSync'
import { playChime } from '../shared/sound'
import { downloadTokenTemplate, downloadParticipantTemplate } from '../shared/spreadsheet'
import AdminLogin from './AdminLogin'
import BulkDeleteModal from './BulkDeleteModal'
import DisplayPanel from './DisplayPanel'
import ImportPanel from './ImportPanel'
import OfficersPanel from './OfficersPanel'
import ParticipantsPanel from './ParticipantsPanel'
import TokenPanel from './TokenPanel'
import VerifyPanel from './VerifyPanel'
import WipeDataModal from './WipeDataModal'

const TABS = [
  { id: 'participants', label: 'Peserta' },
  { id: 'import', label: 'Impor Data' },
  { id: 'tokens', label: 'QR Token' },
  { id: 'officers', label: 'Petugas' },
  { id: 'display', label: 'Display' },
  { id: 'verify', label: 'Verifikasi' },
]

function CodeModal({ participant, attendance, onClose }) {
  const [copied, setCopied] = useState(false)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const canvasRef = useRef(null)
  const entry = getAttendanceEntry(attendance, participant.registrationId)
  const checkedInAt = entry?.time ?? null
  const isUsed = Boolean(checkedInAt)
  const gateText = entry?.gate ? ` · Gate ${entry.gate}` : ''
  const token = participant.qrToken ?? ''

  function handleCopy() {
    if (!token || !navigator.clipboard) return
    navigator.clipboard.writeText(token).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    }).catch(() => {})
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="code-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="section-caption">QR Code Check In</span>
            <h2 id="code-modal-title">{participant.name}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Tutup">
            <IconClose size={19} />
          </button>
        </div>

        <div className="modal-ticket-row">
          <TicketTypeBadge ticketType={participant.ticketType} large />
        </div>

        <div className="modal-meta">
          <div>
            <span>Registration ID</span>
            <strong className="tabular">{participant.registrationId}</strong>
          </div>
          <div>
            <span>NIK</span>
            <strong className="tabular">{participant.nik}</strong>
          </div>
          <div>
            <span>Status</span>
            <strong className={checkedInAt ? 'text-green' : 'text-red'}>
              {checkedInAt ? `Sudah Check In · ${checkedInAt}${gateText}` : 'Belum Check In'}
            </strong>
          </div>
        </div>

        <div className="modal-code-block">
          <span className="section-caption">QR Token</span>
          {token ? (
            <div className="modal-qr">
              <button
                type="button"
                className="qr-frame qr-frame--button"
                onClick={() => setLightboxOpen(true)}
                aria-label="Ketuk untuk memperbesar QR Code"
              >
                <QrCanvas
                  ref={canvasRef}
                  value={token}
                  size={220}
                  used={isUsed}
                  title={`QR Code ${participant.registrationId}`}
                />
              </button>
              <strong className="mono">{token}</strong>
              <button type="button" className="text-link no-print" onClick={handleCopy}>
                {copied ? 'Token disalin' : 'Salin token'}
              </button>
              <button
                type="button"
                className="text-link no-print"
                onClick={() => downloadQrPng(canvasRef.current, { used: isUsed, filename: `qr-${participant.registrationId}.png` })}
              >
                <IconDownload size={15} />
                <span>Unduh QR</span>
              </button>
            </div>
          ) : (
            <div className="alert alert--error">QR Token belum tersambung ke peserta ini.</div>
          )}
        </div>

        <div className="modal-actions no-print">
          <button type="button" className="btn btn--outline" onClick={() => window.print()}>
            Cetak
          </button>
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Selesai
          </button>
        </div>
      </div>

      {lightboxOpen && token && (
        <QrLightbox
          value={token}
          label={participant.registrationId}
          name={participant.name}
          used={isUsed}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  )
}

export default function AdminApp() {
  const [participants, setParticipants] = useState(loadParticipants)
  const [attendance, setAttendance] = useState(loadAttendance)
  const [activeTab, setActiveTab] = useState('participants')
  const [codeParticipant, setCodeParticipant] = useState(null)
  const [wipeOpen, setWipeOpen] = useState(false)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const [adminSession, setAdminSession] = useState(() =>
    isServerMode() ? loadAdminSession() : { username: 'Lokal', token: null },
  )

  useEffect(() => {
    function handleUnauthorized() {
      setAdminSession(null)
    }
    window.addEventListener(ADMIN_UNAUTHORIZED_EVENT, handleUnauthorized)
    return () => window.removeEventListener(ADMIN_UNAUTHORIZED_EVENT, handleUnauthorized)
  }, [])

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

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 3500)
    return () => window.clearTimeout(timer)
  }, [toast])

  function notify(message, tone = 'success') {
    setToast({ message, tone })
  }

  function updateParticipants(next, mode = 'sync') {
    setParticipants(next)
    saveParticipants(next, mode)
  }

  function updateAttendance(next) {
    setAttendance(next)
    saveAttendance(next)
  }

  async function handleCheckIn(participant) {
    if (getAttendanceEntry(attendance, participant.registrationId)) {
      notify('QR ini sudah terpakai dan tidak dapat digunakan lagi.', 'warning')
      return
    }
    const result = await requestCheckIn(participant.registrationId, {
      gate: null,
      officerName: 'Admin',
    })
    if (!result.ok) {
      notify(
        result.reason === 'used'
          ? 'QR ini sudah terpakai dan tidak dapat digunakan lagi.'
          : 'Gagal menyimpan check in. Coba lagi.',
        'warning',
      )
      return
    }
    setAttendance(result.attendance)
    playChime()
    notify(`${participant.name} berhasil di-check in.`)
  }

  async function handleUndoCheckIn(participant) {
    const result = await requestUndoCheckIn(participant.registrationId)
    if (!result.ok) {
      notify('Gagal membatalkan check in.', 'warning')
      return
    }
    setAttendance(result.attendance)
    notify(`Status check in ${participant.name} dibatalkan.`, 'warning')
  }

  async function handleDeleteParticipant(participant) {
    const result = await requestDeleteParticipant(participant.registrationId)
    if (!result.ok) {
      notify('Gagal menghapus peserta.', 'warning')
      return
    }
    setParticipants(result.participants)
    setAttendance(result.attendance)
    notify(`${participant.name} dihapus.`, 'warning')
  }

  function handleRefresh() {
    setParticipants(loadParticipants())
    setAttendance(loadAttendance())
    notify('Data peserta diperbarui.')
  }

  function handleWipeDone() {
    setParticipants(loadParticipants())
    setAttendance(loadAttendance())
    setCodeParticipant(null)
    setWipeOpen(false)
    notify('Seluruh data peserta & check-in telah dihapus.', 'warning')
  }

  async function handleAdminLogout() {
    try {
      await apiRequest('/admin/logout', { method: 'POST' })
    } catch {
      // Session may already be expired.
    }
    clearAdminSession()
    setAdminSession(null)
  }

  const stats = useMemo(() => {
    const checked = participants.filter((item) =>
      Boolean(getAttendanceEntry(attendance, item.registrationId)),
    ).length
    return {
      total: participants.length,
      checked,
      pending: participants.length - checked,
      tokens: participants.filter((item) => Boolean(item.qrToken)).length,
      biru: participants.filter((item) => normalizeTicketType(item.ticketType) !== 'hijau').length,
      hijau: participants.filter((item) => normalizeTicketType(item.ticketType) === 'hijau').length,
    }
  }, [participants, attendance])

  function handleAdminLogin(session) {
    setAdminSession(session)
    refreshServerState().catch(() => {})
  }

  if (isServerMode() && !adminSession) {
    return <AdminLogin onLogin={handleAdminLogin} />
  }

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <div className="admin-header-inner">
          <div className="brand-lockup brand-lockup--compact">
            <Logo className="gateon-logo--header" />
            <span className="admin-pill">ADMIN</span>
          </div>
          <div className="header-links">
            <a className="header-link" href="/display?tv=1">TV 1</a>
            <a className="header-link" href="/display?tv=2">TV 2</a>
            <a className="header-link" href="/display?tv=3">TV 3</a>
            <a className="header-link" href="/scan">Halaman Scan</a>
            <a className="header-link" href="/">Halaman Peserta</a>
            <ConnectionStatus />
            {adminSession?.token && (
              <button type="button" className="header-link header-link--button" onClick={handleAdminLogout}>
                Keluar ({adminSession.username})
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="admin-main">
        <div className="admin-heading">
          <div>
            <p className="eyebrow">Panel Pengelolaan</p>
            <h1>{EVENT_NAME}</h1>
            <p>Kelola daftar peserta, import data XLS, petugas gate, dan sambungkan QR token.</p>
          </div>
          <div className="heading-actions no-print">
            <button type="button" className="btn btn--outline btn--sm" onClick={downloadParticipantTemplate}>
              Template Peserta
            </button>
            <button type="button" className="btn btn--outline btn--sm" onClick={downloadTokenTemplate}>
              Template QR Token
            </button>
          </div>
        </div>

        <section className="summary-grid" aria-label="Ringkasan peserta">
          <div className="summary-cell">
            <span>Total Peserta</span>
            <strong className="tabular">{stats.total}</strong>
          </div>
          <div className="summary-cell">
            <span>Sudah Check In</span>
            <strong className="tabular text-green">{stats.checked}</strong>
          </div>
          <div className="summary-cell">
            <span>Belum Check In</span>
            <strong className="tabular text-red">{stats.pending}</strong>
          </div>
          <div className="summary-cell">
            <span>QR Token Tertaut</span>
            <strong className="tabular">{stats.tokens}</strong>
          </div>
          <div className="summary-cell">
            <span>Tiket Biru</span>
            <strong className="tabular" style={{ color: 'var(--blue)' }}>{stats.biru}</strong>
          </div>
          <div className="summary-cell">
            <span>Tiket Hijau</span>
            <strong className="tabular text-green">{stats.hijau}</strong>
          </div>
        </section>

        <nav className="admin-tabs" aria-label="Menu admin">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`admin-tab ${activeTab === tab.id ? 'is-active' : ''}`}
              aria-current={activeTab === tab.id ? 'page' : undefined}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="admin-panel">
          {activeTab === 'participants' && (
            <ParticipantsPanel
              participants={participants}
              attendance={attendance}
              onCheckIn={handleCheckIn}
              onUndoCheckIn={handleUndoCheckIn}
              onDeleteParticipant={handleDeleteParticipant}
              onSaveParticipants={updateParticipants}
              onOpenCode={setCodeParticipant}
              onGoImport={() => setActiveTab('import')}
              onBulkDelete={() => setBulkDeleteOpen(true)}
              onWipeData={() => setWipeOpen(true)}
              onRefresh={handleRefresh}
              notify={notify}
            />
          )}
          {activeTab === 'import' && (
            <ImportPanel
              participants={participants}
              updateParticipants={updateParticipants}
              notify={notify}
            />
          )}
          {activeTab === 'tokens' && (
            <TokenPanel
              participants={participants}
              updateParticipants={updateParticipants}
              notify={notify}
            />
          )}
          {activeTab === 'officers' && <OfficersPanel notify={notify} />}
          {activeTab === 'display' && <DisplayPanel notify={notify} />}
          {activeTab === 'verify' && (
            <VerifyPanel
              participants={participants}
              attendance={attendance}
              onCheckIn={handleCheckIn}
              onUndoCheckIn={handleUndoCheckIn}
              onGoTokens={() => setActiveTab('tokens')}
              onOpenCode={setCodeParticipant}
            />
          )}
        </div>
      </main>

      {codeParticipant && (
        <CodeModal
          participant={codeParticipant}
          attendance={attendance}
          onClose={() => setCodeParticipant(null)}
        />
      )}

      {bulkDeleteOpen && (
        <BulkDeleteModal
          participants={participants}
          attendance={attendance}
          onClose={() => setBulkDeleteOpen(false)}
          onDone={(result) => {
            setBulkDeleteOpen(false)
            setParticipants(loadParticipants())
            setAttendance(loadAttendance())
            notify(
              `${result.deleted} peserta dihapus${result.attendanceRemoved ? ` (${result.attendanceRemoved} check-in ikut terhapus)` : ''}.`,
              'warning',
            )
          }}
        />
      )}

      {wipeOpen && (
        <WipeDataModal onClose={() => setWipeOpen(false)} onDone={handleWipeDone} />
      )}

      {toast && (
        <div className={`toast toast--${toast.tone}`} role="status" aria-live="polite">
          <span className="toast-icon" aria-hidden="true">
            {toast.tone === 'warning' ? <IconRefresh size={17} /> : <IconCheck size={17} />}
          </span>
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  )
}
