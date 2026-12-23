import { useRef, useState } from 'react'
import { findByNik, normalizeText } from '../shared/eventData'
import { EVENT_NAME } from '../shared/eventInfo'
import { IconAlert, IconArrowRight, IconIdCard } from './Icons'
import Logo from './Logo'

export default function LoginScreen({ participants, onLogin }) {
  const [nik, setNik] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const inputRef = useRef(null)

  function handleChange(event) {
    setNik(event.target.value)
    if (error) setError('')
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (isSubmitting) return

    const value = normalizeText(nik)
    if (!value) {
      setError('Nomor Induk Karyawan wajib diisi.')
      inputRef.current?.focus()
      return
    }

    const participant = findByNik(participants, value)
    if (!participant) {
      setError('NIK tidak terdaftar dalam daftar peserta event.')
      inputRef.current?.focus()
      return
    }

    setIsSubmitting(true)
    window.setTimeout(() => onLogin(participant), 180)
  }

  function fillDemo(value) {
    setNik(value)
    setError('')
    inputRef.current?.focus()
  }

  const examples = participants.slice(0, 3)

  return (
    <main className="login-page">
      <div className="login-container">
        <div className="brand-lockup">
          <div>
            <Logo className="gateon-logo--login" />
            <div className="brand-sub">Event Check In Karyawan</div>
          </div>
        </div>

        <div className="login-accent" aria-hidden="true" />

        <header className="login-header">
          <p className="event-name">{EVENT_NAME}</p>
          <h1>Check in event Anda</h1>
          <p>Masukkan Nomor Induk Karyawan (NIK) untuk menampilkan tiket dan QR Code peserta.</p>
        </header>

        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <label className="field-label" htmlFor="nik-input">
            Nomor Induk Karyawan (NIK)
          </label>
          <div className={`input-wrap ${error ? 'input-wrap--error' : ''}`}>
            <span className="input-icon" aria-hidden="true">
              <IconIdCard size={19} />
            </span>
            <input
              ref={inputRef}
              id="nik-input"
              name="nik"
              type="text"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="Masukkan NIK"
              value={nik}
              onChange={handleChange}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'nik-error' : 'nik-hint'}
            />
          </div>

          {error ? (
            <p className="field-error" id="nik-error" role="alert">
              <IconAlert size={15} />
              <span>{error}</span>
            </p>
          ) : (
            <p className="field-hint" id="nik-hint">
              Sesuai data peserta yang terdaftar. Tidak ada batas jumlah digit.
            </p>
          )}

          <button className="btn btn--primary btn--block" type="submit" disabled={isSubmitting}>
            <span>{isSubmitting ? 'Memverifikasi…' : 'Lihat Tiket'}</span>
            {!isSubmitting && <IconArrowRight size={18} />}
          </button>
        </form>

        {examples.length > 0 && (
          <section className="demo-section" aria-labelledby="demo-heading">
            <div className="demo-heading" id="demo-heading">
              <span>Contoh NIK terdaftar</span>
              <span className="demo-heading-note">Ketuk untuk mengisi</span>
            </div>
            <div className="demo-list">
              {examples.map((item) => (
                <button
                  key={item.registrationId}
                  type="button"
                  className={`demo-row ${normalizeText(nik) === item.nik ? 'demo-row--active' : ''}`}
                  onClick={() => fillDemo(item.nik)}
                >
                  <span className="demo-row-info">
                    <span className="demo-row-name">{item.name}</span>
                    <span className="demo-row-meta">{item.registrationId}</span>
                  </span>
                  <span className="demo-row-nik tabular">{item.nik}</span>
                </button>
              ))}
            </div>
          </section>
        )}

      </div>
    </main>
  )
}
