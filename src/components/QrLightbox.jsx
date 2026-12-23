import { useEffect, useRef } from 'react'
import { IconClose, IconDownload } from './Icons'
import QrCanvas from './QrCanvas'
import { downloadQrPng } from '../shared/qrExport'

export default function QrLightbox({ value, label, name, used = false, onClose }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    function handleKey(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  return (
    <div
      className="lightbox-backdrop"
      onClick={(event) => {
        event.stopPropagation()
        onClose()
      }}
      role="presentation"
    >
      <div
        className="lightbox"
        role="dialog"
        aria-modal="true"
        aria-label={`QR Code ${label}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="lightbox-head">
          <div>
            <span className="section-caption">QR Code Check In</span>
            <h2>{name}</h2>
            <p className="tabular">{label}</p>
          </div>
          <button type="button" className="lightbox-close" onClick={onClose} aria-label="Tutup">
            <IconClose size={18} />
          </button>
        </div>

        <div className="lightbox-body">
          <div className="qr-frame qr-frame--large">
            <QrCanvas ref={canvasRef} value={value} size={320} used={used} title={`QR Code ${label}`} />
          </div>
          {used && <p className="qr-used-note">QR Code ini sudah terpakai dan tidak dapat digunakan lagi.</p>}
        </div>

        <div className="lightbox-actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => downloadQrPng(canvasRef.current, { used, filename: `qr-${label}.png` })}
          >
            <IconDownload size={17} />
            <span>Unduh QR</span>
          </button>
          <button type="button" className="btn btn--outline" onClick={onClose}>
            Tutup
          </button>
        </div>
      </div>
    </div>
  )
}
