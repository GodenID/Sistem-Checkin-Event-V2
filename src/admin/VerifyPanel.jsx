import { useState } from 'react'
import { IconAlert, IconCheck, IconQr, IconSearch } from '../components/Icons'
import { findByNik, getAttendanceEntry, normalizeText } from '../shared/eventData.js'
import TicketTypeBadge from '../components/TicketTypeBadge'

export default function VerifyPanel({
  participants,
  attendance,
  onCheckIn,
  onUndoCheckIn,
  onGoTokens,
  onOpenCode,
}) {
  const [input, setInput] = useState('')
  const [searched, setSearched] = useState('')

  const match = searched ? findByNik(participants, searched) : null
  const entry = match ? getAttendanceEntry(attendance, match.registrationId) : null
  const checkedAt = entry?.time ?? null

  function handleSubmit(event) {
    event.preventDefault()
    setSearched(normalizeText(input))
  }

  return (
    <div>
      <div className="panel-toolbar">
        <div className="toolbar-left">
          <h2>Verifikasi &amp; Check In</h2>
          <span className="toolbar-count">Pindai atau tempel hasil scan QR Code</span>
        </div>
      </div>

      <form className="verify-form" onSubmit={handleSubmit}>
        <div className="input-wrap">
          <span className="input-icon" aria-hidden="true">
            <IconSearch size={18} />
          </span>
          <input
            type="text"
            placeholder="QR Token, Registration ID, atau NIK"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            aria-label="Masukkan hasil scan"
          />
        </div>
        <button type="submit" className="btn btn--primary" disabled={!input.trim()}>
          Cari Peserta
        </button>
      </form>

      {searched && !match && (
        <div className="alert alert--error" role="alert">
          <IconAlert size={17} />
          <span>
            Tidak ada peserta untuk &ldquo;{searched}&rdquo;. Jika ini QR token lama, sambungkan terlebih dahulu di menu QR Token.
          </span>
        </div>
      )}
      {searched && !match && (
        <button type="button" className="text-link" onClick={onGoTokens}>
          <IconQr size={16} />
          <span>Buka menu QR Token</span>
        </button>
      )}

      {match && checkedAt && (
        <div className="alert alert--error" role="alert">
          <IconAlert size={17} />
          <span>
            QR ini sudah terpakai · Check in pukul {checkedAt}
            {entry?.gate ? ` di Gate ${entry.gate}` : ''}. Tidak dapat digunakan untuk check in lagi.
          </span>
        </div>
      )}

      {match && (
        <section className="verify-result">
          <div className="verify-result-head">
            <div>
              <span className="section-caption">Data Peserta Ditemukan</span>
              <h3>{match.name}</h3>
            </div>
            <span className={`badge ${checkedAt ? 'badge--done' : 'badge--idle'}`}>
              <span className="badge-dot" aria-hidden="true" />
              {checkedAt ? `Check In ${checkedAt}` : 'Belum Check In'}
            </span>
          </div>

          <dl className="verify-detail">
            <div><dt>Registration ID</dt><dd className="tabular">{match.registrationId}</dd></div>
            <div><dt>NIK</dt><dd className="tabular">{match.nik}</dd></div>
            <div>
              <dt>Tipe Tiket</dt>
              <dd><TicketTypeBadge ticketType={match.ticketType} /></dd>
            </div>
            <div><dt>Department</dt><dd>{match.division || '—'}</dd></div>
            <div><dt>QR Token</dt><dd className="mono">{match.qrToken || 'Tidak tertaut'}</dd></div>
          </dl>

          <div className="verify-actions">
            {checkedAt ? (
              <button type="button" className="btn btn--outline" onClick={() => onUndoCheckIn(match)}>
                Batalkan Check In
              </button>
            ) : (
              <button type="button" className="btn btn--primary" onClick={() => onCheckIn(match)}>
                <IconCheck size={17} />
                <span>Check In Sekarang</span>
              </button>
            )}
            <button type="button" className="btn btn--outline" onClick={() => onOpenCode(match)}>
              <IconQr size={16} />
              <span>Lihat QR</span>
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
