import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { IconClose, IconQr } from '../components/Icons'

export default function CameraScanner({ onDecoded, onClose }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const frameRef = useRef(0)
  const decodedRef = useRef(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let stream = null
    let cancelled = false
    decodedRef.current = false

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Browser ini tidak mendukung akses kamera. Gunakan scanner atau input manual.')
        return
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
            focusMode: { ideal: 'continuous' },
          },
          audio: false,
        })
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        video.setAttribute('playsinline', 'true')
        video.muted = true
        await video.play().catch(() => {})
        setReady(true)
        frameRef.current = window.requestAnimationFrame(tick)
      } catch {
        setError(
          'Kamera tidak dapat dibuka. Pastikan halaman diakses lewat HTTPS (atau localhost) dan izin kamera diaktifkan.',
        )
      }
    }

    let lastScanAt = 0

    function tick(timestamp = 0) {
      const video = videoRef.current
      const canvas = canvasRef.current
      if (decodedRef.current) return

      if (
        video &&
        canvas &&
        video.readyState === video.HAVE_ENOUGH_DATA &&
        timestamp - lastScanAt >= 120
      ) {
        lastScanAt = timestamp
        const maxWidth = 960
        const scale = Math.min(1, maxWidth / (video.videoWidth || maxWidth))
        const width = Math.round((video.videoWidth || maxWidth) * scale)
        const height = Math.round((video.videoHeight || maxWidth) * scale)

        if (width > 0 && height > 0) {
          canvas.width = width
          canvas.height = height
          const context = canvas.getContext('2d', { willReadFrequently: true })
          if (context) {
            context.drawImage(video, 0, 0, width, height)
            const imageData = context.getImageData(0, 0, width, height)
            const code = jsQR(imageData.data, width, height, {
              inversionAttempts: 'dontInvert',
            })
            if (code && code.data) {
              decodedRef.current = true
              onDecoded(code.data)
              return
            }
          }
        }
      }

      frameRef.current = window.requestAnimationFrame(tick)
    }

    start()

    return () => {
      cancelled = true
      decodedRef.current = true
      window.cancelAnimationFrame(frameRef.current)
      if (stream) stream.getTracks().forEach((track) => track.stop())
    }
  }, [onDecoded])

  return (
    <div className="camera-backdrop" role="presentation" onClick={onClose}>
      <div
        className="camera-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="camera-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="camera-head">
          <div>
            <span className="scan-caption">Scan HP Petugas</span>
            <h2 id="camera-title">Arahkan kamera ke QR Code</h2>
          </div>
          <button type="button" className="scan-icon-btn" onClick={onClose} aria-label="Tutup kamera">
            <IconClose size={19} />
          </button>
        </div>

        <div className="camera-stage">
          <video ref={videoRef} playsInline muted autoPlay aria-label="Pratinjau kamera" />
          <canvas ref={canvasRef} className="visually-hidden" aria-hidden="true" />
          {ready && (
            <div className="camera-frame" aria-hidden="true">
              <span className="camera-corner camera-corner--tl" />
              <span className="camera-corner camera-corner--tr" />
              <span className="camera-corner camera-corner--bl" />
              <span className="camera-corner camera-corner--br" />
              <span className="camera-laser" />
            </div>
          )}
          {!ready && !error && (
            <div className="camera-loading">
              <IconQr size={22} />
              <span>Membuka kamera…</span>
            </div>
          )}
          {error && (
            <div className="camera-loading camera-loading--error">
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="camera-actions">
          <p className="camera-hint">Posisikan QR peserta di dalam kotak. Scan berjalan otomatis.</p>
          <button type="button" className="scan-btn scan-btn--outline" onClick={onClose}>
            Tutup Kamera
          </button>
        </div>
      </div>
    </div>
  )
}
