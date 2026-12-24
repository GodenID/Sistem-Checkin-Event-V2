import { useRef, useState } from 'react'
import { normalizeText } from '../shared/eventData'
import { EVENT_NAME } from '../shared/eventInfo'
import { IconAlert, IconArrowRight, IconIdCard } from './Icons'
import Logo from './Logo'

export default function LoginScreen({ onLogin, stats }) {
  const [nik, setNik] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const inputRef = useRef(null)

  function handleChange(event) {
    setNik(event.target.value)
    if (error) setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSubmitting) return

    const value = normalizeText(nik)
    if (!value) {
      setError('Nomor Induk Karyawan wajib diisi.')
      inputRef.current?.focus()
      return
    }

    setIsSubmitting(true)
    const result = await onLogin(value)
    setIsSubmitting(false)
    if (!result?.ok) {
      setError(result?.error ?? 'NIK tidak terdaftar dalam daftar peserta event.')
      inputRef.current?.focus()
    }
  }

  return (
    <main className="login-page">
      <div className="login-container">
        <div className="brand-lockup">
          <Logo className="gateon-logo--login" />
        </div>

        <div className="login-accent" aria-hidden="true" />

        <header className="login-header">
          <h1>{EVENT_NAME}</h1>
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
              aria-describedby={error ? 'nik-error' : undefined}
            />
          </div>

          {error && (
            <p className="field-error" id="nik-error" role="alert">
              <IconAlert size={15} />
              <span>{error}</span>
            </p>
          )}

          <button className="btn btn--primary btn--block" type="submit" disabled={isSubmitting}>
            <span>{isSubmitting ? 'Memverifikasi…' : 'Masuk'}</span>
            {!isSubmitting && <IconArrowRight size={18} />}
          </button>
        </form>

        <section className="login-stats" aria-label="Statistik peserta">
          <div className="login-stat">
            <span>Total Karyawan</span>
            <strong className="tabular">{stats?.employees ?? 0}</strong>
          </div>
          <div className="login-stat">
            <span>Total Anggota Keluarga</span>
            <strong className="tabular">{stats?.familyMembers ?? 0}</strong>
          </div>
        </section>
      </div>
    </main>
  )
}
