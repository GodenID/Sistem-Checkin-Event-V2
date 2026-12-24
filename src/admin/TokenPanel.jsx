import { useMemo, useRef, useState } from 'react'
import { IconAlert, IconCheck, IconDownload, IconUpload } from '../components/Icons'
import { normalizeText } from '../shared/eventData'
import {
  detectColumns,
  downloadTokenTemplate,
  readSheetRows,
} from '../shared/spreadsheet'

function parseTokenRows(rows, participants) {
  const detected = detectColumns(rows, ['qrToken'])
  if (!detected || (!('nik' in detected.columns) && !('registrationId' in detected.columns))) {
    return {
      error: 'Kolom "QR Token" dan salah satu dari "NIK" atau "Registration ID" wajib ada.',
      items: [],
    }
  }

  const { columns, headerRowIndex } = detected
  const items = []

  for (let index = headerRowIndex + 1; index < rows.length; index += 1) {
    const row = rows[index]
    const get = (field) => (field in columns ? normalizeText(row[columns[field]]) : '')
    const token = get('qrToken')
    const nik = get('nik')
    const regId = get('registrationId')

    if (!token && !nik && !regId) continue

    let message = ''
    let target = null
    if (!token) {
      message = 'QR Token wajib diisi'
    } else {
      target = nik
        ? participants.find((item) => String(item?.nik ?? '').toLowerCase() === nik.toLowerCase())
        : participants.find(
            (item) => String(item?.registrationId ?? '').toLowerCase() === regId.toLowerCase(),
          )
      if (!target) message = 'Peserta tidak ditemukan'
      else {
        const owner = participants.find(
          (item) =>
            item.qrToken && String(item.qrToken).toLowerCase() === token.toLowerCase(),
        )
        if (owner && owner.registrationId !== target.registrationId) {
          message = 'Token sudah dipakai peserta lain'
        }
      }
    }

    items.push({
      rowNumber: index + 1,
      status: message ? 'error' : 'valid',
      message,
      token,
      registrationId: target?.registrationId ?? regId,
      name: target?.name ?? '',
      nik: target?.nik ?? nik,
    })
  }

  if (items.length === 0) return { error: 'Tidak ada baris data di bawah header.', items: [] }
  return { error: '', items }
}

export default function TokenPanel({ participants, updateParticipants, notify }) {
  const [rows, setRows] = useState(null)
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const [manualToken, setManualToken] = useState('')
  const [manualTarget, setManualTarget] = useState('')
  const fileInputRef = useRef(null)

  const result = useMemo(() => {
    if (!rows) return { error: '', items: [] }
    return parseTokenRows(rows, participants)
  }, [rows, participants])

  const validItems = result.items.filter((item) => item.status === 'valid')
  const linked = participants.filter((item) => item.qrToken)

  async function handleFile(file) {
    if (!file) return
    setError('')
    try {
      const sheetRows = await readSheetRows(file)
      setRows(sheetRows)
      setFileName(file.name)
    } catch {
      setRows(null)
      setFileName('')
      setError('Gagal membaca file. Pastikan format .xls, .xlsx, atau .csv valid.')
    }
  }

  function handleCommit() {
    if (validItems.length === 0) return
    const mapping = {}
    validItems.forEach((item) => {
      mapping[item.registrationId] = item.token
    })
    const next = participants.map((item) =>
      mapping[item.registrationId] ? { ...item, qrToken: mapping[item.registrationId] } : item,
    )
    updateParticipants(next)
    notify(`${validItems.length} QR token berhasil disambungkan.`)
    setRows(null)
    setFileName('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handleManualLink(event) {
    event.preventDefault()
    const token = normalizeText(manualToken)
    if (!token || !manualTarget) return
    const owner = participants.find(
      (item) => item.qrToken && String(item.qrToken).toLowerCase() === token.toLowerCase(),
    )
    if (owner && owner.registrationId !== manualTarget) {
      setError(`Token "${token}" sudah dipakai oleh ${owner.name}.`)
      return
    }
    setError('')
    updateParticipants(
      participants.map((item) =>
        item.registrationId === manualTarget ? { ...item, qrToken: token } : item,
      ),
    )
    notify(`QR token disambungkan ke ${participants.find((item) => item.registrationId === manualTarget)?.name ?? 'peserta'}.`)
    setManualToken('')
    setManualTarget('')
  }

  function handleUnlink(registrationId) {
    updateParticipants(
      participants.map((item) =>
        item.registrationId === registrationId ? { ...item, qrToken: '' } : item,
      ),
    )
    notify('QR token dilepaskan.')
  }

  return (
    <div>
      <div className="panel-toolbar">
        <div className="toolbar-left">
          <h2>Sambungkan QR Token</h2>
          <span className="toolbar-count">Hubungkan QR yang sudah dibuat sebelumnya ke peserta</span>
        </div>
        <button type="button" className="btn btn--outline btn--sm" onClick={downloadTokenTemplate}>
          <IconDownload size={16} />
          <span>Unduh Template QR Token</span>
        </button>
      </div>

      <p className="panel-description">
        Isi <strong>QR Token</strong> dengan isi payload QR lama, lalu pasangkan dengan <strong>NIK</strong> atau{' '}
        <strong>Registration ID</strong>. Setelah tersambung, QR lama dapat dipindai di menu Verifikasi dan
        ditampilkan pada tiket peserta.
      </p>

      <div className="two-column-grid">
        <section className="sub-card">
          <h3>Impor QR Token (.xls / .xlsx / .csv)</h3>
          <div className="inline-file">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xls,.xlsx,.csv"
              className="visually-hidden"
              id="token-file"
              onChange={(event) => handleFile(event.target.files?.[0])}
            />
            <label className="btn btn--primary btn--sm" htmlFor="token-file">
              <IconUpload size={16} />
              <span>Pilih File</span>
            </label>
            <span className="muted">{fileName || 'Belum ada file'}</span>
          </div>

          {(error || result.error) && (
            <div className="alert alert--error" role="alert">
              <IconAlert size={16} />
              <span>{error || result.error}</span>
            </div>
          )}

          {result.items.length > 0 && (
            <div className="token-preview">
              <div className="preview-badges">
                <span className="table-badge table-badge--done">{validItems.length} cocok</span>
                {result.items.length - validItems.length > 0 && (
                  <span className="table-badge table-badge--error">
                    {result.items.length - validItems.length} gagal
                  </span>
                )}
              </div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>QR Token</th>
                      <th>Peserta</th>
                      <th>Hasil</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.items.map((item) => (
                      <tr key={item.rowNumber} className={item.status === 'error' ? 'row--error' : ''}>
                        <td className="mono">{item.token || '—'}</td>
                        <td>{item.name ? `${item.name} (${item.registrationId})` : item.nik || '—'}</td>
                        <td>
                          {item.status === 'valid' ? (
                            <span className="table-badge table-badge--done"><IconCheck size={13} /> Cocok</span>
                          ) : (
                            <span className="table-badge table-badge--error">{item.message}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="preview-actions">
                <button type="button" className="btn btn--outline btn--sm" onClick={() => { setRows(null); setFileName(''); if (fileInputRef.current) fileInputRef.current.value = '' }}>
                  Batal
                </button>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  disabled={validItems.length === 0}
                  onClick={handleCommit}
                >
                  Sambungkan {validItems.length} Token
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="sub-card">
          <h3>Sambungkan Satu Per Satu</h3>
          <form className="manual-form" onSubmit={handleManualLink}>
            <label className="field-label" htmlFor="manual-token">QR Token</label>
            <input
              id="manual-token"
              className="text-input"
              type="text"
              placeholder="Contoh: F443266493DC43F383569B3A2B7A77FB"
              value={manualToken}
              onChange={(event) => { setManualToken(event.target.value); setError('') }}
            />
            <label className="field-label" htmlFor="manual-target">Peserta</label>
            <select
              id="manual-target"
              className="select-control select-control--block"
              value={manualTarget}
              onChange={(event) => setManualTarget(event.target.value)}
            >
              <option value="">Pilih peserta</option>
              {participants.map((item) => (
                <option key={item.registrationId} value={item.registrationId}>
                  {item.registrationId} — {item.name} ({item.nik})
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="btn btn--primary btn--sm"
              disabled={!manualToken.trim() || !manualTarget}
            >
              Sambungkan
            </button>
          </form>
        </section>
      </div>

      <section className="linked-section">
        <div className="section-head-simple">
          <h3>QR Token Terhubung</h3>
          <span className="muted tabular">{linked.length} token</span>
        </div>
        {linked.length > 0 ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>QR Token</th>
                  <th>Registration ID</th>
                  <th>Nama Karyawan</th>
                  <th>NIK</th>
                  <th className="col-actions">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {linked.map((item) => (
                  <tr key={item.registrationId}>
                    <td className="mono">{item.qrToken}</td>
                    <td className="strong tabular">{item.registrationId}</td>
                    <td className="strong">{item.name}</td>
                    <td className="tabular">{item.nik}</td>
                    <td className="col-actions">
                      <button type="button" className="row-btn row-btn--muted" onClick={() => handleUnlink(item.registrationId)}>
                        Lepas
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <strong>Belum ada QR token tersambung</strong>
            <span>Impor token atau sambungkan satu per satu di atas.</span>
          </div>
        )}
      </section>
    </div>
  )
}
