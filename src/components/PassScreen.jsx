import { useRef, useState } from 'react'
import { EVENT_NAME } from '../shared/eventInfo'
import ConnectionStatus from './ConnectionStatus'
import { IconCheck, IconDownload, IconLogout, IconQr } from './Icons'
import Logo from './Logo'
import QrCanvas from './QrCanvas'
import QrLightbox from './QrLightbox'
import TicketTypeBadge from './TicketTypeBadge'
import { downloadQrPng } from '../shared/qrExport'
import { normalizeTicketType } from '../shared/eventData.js'

function Initials({ name }) {
  const parts = (name ?? '').trim().split(/\s+/)
  return (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')
}

export default function PassScreen({ participant, attendanceEntry, onLogout }) {
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const qrRef = useRef(null)
  const checkedInAt = attendanceEntry?.time ?? null
  const isUsed = Boolean(checkedInAt)
  const gateText = attendanceEntry?.gate ? ` di Gate ${attendanceEntry.gate}` : ''
  const ticketType = normalizeTicketType(participant.ticketType)

  function handleDownload() {
    downloadQrPng(qrRef.current, {
      used: isUsed,
      filename: `qr-${participant.registrationId}.png`,
    })
  }

  return (
    <div className="pass-page">
      <header className="pass-topbar">
        <div className="brand-lockup brand-lockup--compact">
          <Logo className="gateon-logo--header" />
        </div>
        <div className="topbar-right">
          <ConnectionStatus />
          <button type="button" className="topbar-logout" onClick={onLogout}>
            <IconLogout size={16} />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      <main className="pass-content">
        <div className="view-header">
          <p className="event-name">{EVENT_NAME}</p>
          <p className="eyebrow">Tiket Peserta Event</p>
          <h1 className="page-title">{participant.name}</h1>
          <p className="page-subtitle">Department : {participant.division || '-'}</p>
        </div>

        <section className={`pass-card pass-card--${ticketType}`} aria-label="Kartu check in peserta">
          <div className="pass-ticket-band">
            <TicketTypeBadge ticketType={ticketType} large />
            <span className="pass-ticket-band-note">Tunjukkan ke petugas saat check in</span>
          </div>
          <div className="pass-identity-line">
            <span className="avatar avatar--sm" aria-hidden="true">
              <Initials name={participant.name} />
            </span>
            <div>
              <span className="pass-identity-label">Peserta Event</span>
              <strong>{participant.name}</strong>
            </div>
            <span className={`badge ${isUsed ? 'badge--done' : 'badge--idle'}`}>
              <span className="badge-dot" aria-hidden="true" />
              {isUsed ? 'Sudah Check In' : 'Belum Check In'}
            </span>
          </div>

          <div className="pass-fields">
            <div className="pass-field">
              <span className="pass-field-label">Registration ID</span>
              <strong className="pass-field-value pass-field-value--accent tabular">
                {participant.registrationId}
              </strong>
            </div>
            <div className="pass-field">
              <span className="pass-field-label">Nama Karyawan</span>
              <strong className="pass-field-value">{participant.name}</strong>
            </div>
            <div className="pass-field">
              <span className="pass-field-label">NIK (Nomor Induk Karyawan)</span>
              <strong className="pass-field-value tabular">{participant.nik}</strong>
            </div>
            <div className="pass-field">
              <span className="pass-field-label">Total Anggota Keluarga</span>
              <strong className="pass-field-value tabular">{participant.familyTotal ?? 1}</strong>
              <span className="pass-field-note">orang termasuk Anda</span>
            </div>
          </div>

          <div className="pass-perforation" aria-hidden="true" />

          <div className="pass-qr-area">
            <div className="pass-qr-head">
              <span className="section-caption">QR Code Check In</span>
              <span className="pass-qr-note">Dapat dipindai petugas</span>
            </div>

            {participant.qrToken ? (
              <button
                type="button"
                className="qr-frame qr-frame--button"
                onClick={() => setLightboxOpen(true)}
                aria-label="Ketuk untuk memperbesar QR Code"
              >
                <QrCanvas
                  ref={qrRef}
                  value={participant.qrToken}
                  size={240}
                  used={isUsed}
                  title={`QR Code ${participant.registrationId}`}
                />
              </button>
            ) : (
              <div className="qr-missing">
                <IconQr size={20} />
                <span>QR Code belum tersedia untuk peserta ini.</span>
              </div>
            )}

            {participant.qrToken && (
              <>
                <p className="pass-qr-hint">Ketuk QR untuk memperbesar</p>
                <button type="button" className="text-link qr-download-link" onClick={handleDownload}>
                  <IconDownload size={15} />
                  <span>Unduh QR</span>
                </button>
              </>
            )}
          </div>
        </section>

        <section className="pass-status-card" aria-live="polite">
          {isUsed ? (
            <>
              <span className="done-icon" aria-hidden="true">
                <IconCheck size={18} />
              </span>
              <div>
                <strong>Check in berhasil pukul <span className="tabular">{checkedInAt}</span>{gateText}</strong>
                <span>QR Code sudah terpakai dan tidak dapat digunakan lagi.</span>
              </div>
            </>
          ) : (
            <>
              <span className="waiting-dot" aria-hidden="true" />
              <div>
                <strong>Menunggu check in</strong>
                <span>Status akan berubah setelah QR Code Anda dipindai petugas.</span>
              </div>
            </>
          )}
        </section>

        <footer className="pass-footer">
          Copyright 2027 dibuat oleh Goden - Prasasti Group
        </footer>
      </main>

      {lightboxOpen && participant.qrToken && (
        <QrLightbox
          value={participant.qrToken}
          label={participant.registrationId}
          name={participant.name}
          used={isUsed}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  )
}
