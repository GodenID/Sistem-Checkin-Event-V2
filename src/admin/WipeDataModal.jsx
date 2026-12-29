import { useState } from 'react'
import { IconAlert, IconClose } from '../components/Icons'
import { apiRequest } from '../shared/serverSync.js'

export default function WipeDataModal({ onClose, onDone }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (loading || !password) return
    setLoading(true)
    setError('')
    try {
      await apiRequest('/admin/wipe', {
        method: 'POST',
        body: JSON.stringify({ password }),
      })
      onDone()
    } catch (err) {
      setError(err.message ?? 'Gagal menghapus data.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wipe-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="section-caption">Tindakan Berbahaya</span>
            <h2 id="wipe-title">Hapus Semua Data</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Tutup">
            <IconClose size={19} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="wipe-body">
            <div className="alert alert--error">
              <IconAlert size={17} />
              <span>
                Seluruh <strong>data peserta</strong> dan <strong>riwayat check-in</strong> akan
                dihapus permanen. Akun petugas dan pengaturan display tetap tersimpan.
              </span>
            </div>

            <label className="field-label" htmlFor="wipe-password">
              Masukkan password admin untuk mengonfirmasi
            </label>
            <input
              id="wipe-password"
              className="text-input text-input--block"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => { setPassword(event.target.value); setError('') }}
              placeholder="Password admin"
              autoFocus
            />
            {error && (
              <div className="alert alert--error" role="alert">
                <IconAlert size={16} />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div className="modal-actions no-print">
            <button type="button" className="btn btn--outline" onClick={onClose}>Batal</button>
            <button type="submit" className="btn btn--danger" disabled={!password || loading}>
              {loading ? 'Menghapus…' : 'Ya, Hapus Semua'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
