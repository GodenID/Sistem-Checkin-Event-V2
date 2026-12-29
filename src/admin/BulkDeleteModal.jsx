import { useMemo, useState } from 'react'
import { IconAlert, IconCheck, IconClose } from '../components/Icons'
import TicketTypeBadge from '../components/TicketTypeBadge'
import { getAttendanceEntry } from '../shared/eventData.js'
import { apiRequest } from '../shared/serverSync.js'

function parseTargets(text) {
  return [...new Set(
    String(text ?? '')
      .split(/[\s,;]+/)
      .map((part) => part.trim().toLowerCase())
      .filter(Boolean),
  )]
}

export default function BulkDeleteModal({ participants, attendance, onClose, onDone }) {
  const [input, setInput] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const targets = useMemo(() => parseTargets(input), [input])

  const preview = useMemo(() => {
    if (targets.length === 0) return { matched: [], unmatched: [] }
    const matched = []
    const matchedIds = new Set()
    const unmatchedTokens = new Set(targets)

    for (const item of participants) {
      const ids = [item.registrationId, item.nik, item.qrToken]
        .filter(Boolean)
        .map((value) => String(value).toLowerCase())

      if (ids.some((value) => targets.includes(value))) {
        matched.push(item)
        matchedIds.add(item.registrationId)
        ids.forEach((value) => unmatchedTokens.delete(value))
      }
    }

    return {
      matched,
      unmatched: [...unmatchedTokens],
      checkedCount: matched.filter((item) =>
        Boolean(getAttendanceEntry(attendance, item.registrationId)),
      ).length,
    }
  }, [targets, participants, attendance])

  async function handleSubmit(event) {
    event.preventDefault()
    if (loading || preview.matched.length === 0 || !password) return
    setLoading(true)
    setError('')
    try {
      const data = await apiRequest('/admin/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({
          identifiers: preview.matched.map((item) => item.registrationId),
          password,
        }),
      })
      onDone(data)
    } catch (err) {
      setError(err.message ?? 'Gagal menghapus data.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal modal--wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-delete-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="section-caption">Hapus Banyak Peserta</span>
            <h2 id="bulk-delete-title">Hapus berdasarkan ID / NIK</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Tutup">
            <IconClose size={19} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="bulk-delete-body">
            <label className="field-label" htmlFor="bulk-delete-input">
              Tempel daftar Registration ID atau NIK
            </label>
            <textarea
              id="bulk-delete-input"
              className="text-input text-input--block bulk-textarea"
              rows={5}
              value={input}
              onChange={(event) => { setInput(event.target.value); setError('') }}
              placeholder={'FD27-00001\nFD27-00002\n20230001'}
            />
            <p className="format-hint">
              Satu baris satu ID/NIK. Pemisah bisa baris baru, koma, atau spasi. Boleh dicampur
              Registration ID, NIK, atau QR Token.
            </p>

            {targets.length > 0 && (
              <div className="bulk-preview">
                <div className="preview-badges">
                  <span className="table-badge table-badge--done">
                    <IconCheck size={13} /> {preview.matched.length} cocok
                  </span>
                  <span className="table-badge table-badge--error">
                    {preview.unmatched.length} tidak ditemukan
                  </span>
                  {preview.checkedCount > 0 && (
                    <span className="table-badge table-badge--pending">
                      {preview.checkedCount} sudah check-in
                    </span>
                  )}
                </div>

                {preview.matched.length > 0 && (
                  <div className="table-scroll">
                    <table className="data-table data-table--narrow">
                      <thead>
                        <tr>
                          <th>Registration ID</th>
                          <th>Nama</th>
                          <th>NIK</th>
                          <th>Tipe Tiket</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.matched.slice(0, 50).map((item) => (
                          <tr key={item.registrationId}>
                            <td className="strong tabular">{item.registrationId}</td>
                            <td className="strong">{item.name}</td>
                            <td className="tabular">{item.nik}</td>
                            <td><TicketTypeBadge ticketType={item.ticketType} /></td>
                            <td>
                              {getAttendanceEntry(attendance, item.registrationId)
                                ? 'Sudah check-in'
                                : 'Belum'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {preview.matched.length > 50 && (
                      <p className="format-hint">
                        Menampilkan 50 dari {preview.matched.length} peserta yang cocok.
                      </p>
                    )}
                  </div>
                )}

                {preview.unmatched.length > 0 && (
                  <p className="format-hint">
                    Tidak ditemukan (dilewati): {preview.unmatched.slice(0, 15).join(', ')}
                    {preview.unmatched.length > 15 ? ' …' : ''}
                  </p>
                )}
              </div>
            )}

            {preview.matched.length > 0 && (
              <div className="alert alert--error">
                <IconAlert size={17} />
                <span>
                  {preview.matched.length} peserta dan riwayat check-in mereka akan dihapus permanen.
                  Data lain tidak tersentuh.
                </span>
              </div>
            )}

            <label className="field-label" htmlFor="bulk-delete-password">
              Password admin untuk mengonfirmasi
            </label>
            <input
              id="bulk-delete-password"
              className="text-input text-input--block"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => { setPassword(event.target.value); setError('') }}
              placeholder="Password admin"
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
            <button
              type="submit"
              className="btn btn--danger"
              disabled={loading || preview.matched.length === 0 || !password}
            >
              {loading
                ? 'Menghapus…'
                : `Hapus ${preview.matched.length} Peserta`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
