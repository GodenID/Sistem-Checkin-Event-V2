import { useMemo, useRef, useState } from 'react'
import { IconAlert, IconCheck, IconDownload, IconUpload } from '../components/Icons'
import {
  normalizeText,
  normalizeTicketType,
  nextQrToken,
  nextRegistrationId,
} from '../shared/eventData.js'
import TicketTypeBadge from '../components/TicketTypeBadge'
import {
  detectColumns,
  downloadParticipantTemplate,
  readSheetRows,
} from '../shared/spreadsheet'

function parseRows(rows, mode, participants) {
  const detected = detectColumns(rows, ['name', 'nik'])
  if (!detected) {
    return {
      error: 'Kolom wajib "Nama Karyawan" dan "NIK" tidak ditemukan. Gunakan template agar format sesuai.',
      items: [],
    }
  }

  const { columns, headerRowIndex } = detected
  const base = mode === 'append' ? [...participants] : []
  const seenNik = new Set(base.map((item) => String(item?.nik ?? '').toLowerCase()))
  const seenReg = new Set(base.map((item) => String(item?.registrationId ?? '').toUpperCase()))
  const seenToken = new Set(
    base.map((item) => String(item?.qrToken ?? '').toUpperCase()).filter(Boolean),
  )
  const working = [...base]
  const items = []

  for (let index = headerRowIndex + 1; index < rows.length; index += 1) {
    const row = rows[index]
    const get = (field) => (field in columns ? normalizeText(row[columns[field]]) : '')
    const name = get('name')
    const nik = get('nik')
    const regInput = get('registrationId')
    const tokenInput = get('qrToken')
    const division = get('division')
    const familyRaw = Number.parseInt(get('familyTotal'), 10)
    const familyTotal = Number.isFinite(familyRaw) && familyRaw > 0 ? familyRaw : 1
    const ticketType = normalizeTicketType(get('ticketType'))

    if (!name && !nik && !regInput && !tokenInput && !division) continue

    let message = ''
    if (!name) message = 'Nama wajib diisi'
    else if (!nik) message = 'NIK wajib diisi'
    else if (seenNik.has(nik.toLowerCase())) message = 'NIK sudah terdaftar / duplikat'
    else if (regInput && seenReg.has(regInput.toUpperCase())) message = 'Registration ID duplikat'
    else if (tokenInput && seenToken.has(tokenInput.toUpperCase())) message = 'QR Token duplikat'

    const registrationId = regInput || nextRegistrationId(working)
    const qrToken = tokenInput || nextQrToken(working, registrationId)
    const data = { registrationId, name, nik, division, familyTotal, ticketType, qrToken }

    if (!message) {
      seenNik.add(nik.toLowerCase())
      seenReg.add(registrationId.toUpperCase())
      seenToken.add(qrToken.toUpperCase())
      working.push(data)
    }

    items.push({
      rowNumber: index + 1,
      status: message ? 'error' : 'valid',
      message,
      data,
    })
  }

  if (items.length === 0) {
    return { error: 'Tidak ada baris data di bawah header.', items: [] }
  }

  return { error: '', items }
}

export default function ImportPanel({
  participants,
  attendance,
  updateParticipants,
  updateAttendance,
  notify,
}) {
  const [rows, setRows] = useState(null)
  const [fileName, setFileName] = useState('')
  const [mode, setMode] = useState('replace')
  const [error, setError] = useState('')
  const [isReading, setIsReading] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef(null)

  const result = useMemo(() => {
    if (!rows) return { error: '', items: [] }
    return parseRows(rows, mode, participants)
  }, [rows, mode, participants])

  const validItems = result.items.filter((item) => item.status === 'valid')
  const errorItems = result.items.filter((item) => item.status === 'error')

  async function handleFile(file) {
    if (!file) return
    setError('')
    setIsReading(true)
    try {
      const sheetRows = await readSheetRows(file)
      setRows(sheetRows)
      setFileName(file.name)
    } catch {
      setRows(null)
      setFileName('')
      setError('Gagal membaca file. Pastikan format .xls, .xlsx, atau .csv valid dan tidak rusak.')
    } finally {
      setIsReading(false)
    }
  }

  function handleDrop(event) {
    event.preventDefault()
    setIsDragging(false)
    handleFile(event.dataTransfer.files?.[0])
  }

  function handleCommit() {
    if (validItems.length === 0) return
    const incoming = validItems.map((item) => item.data)
    const nextList = mode === 'replace' ? incoming : [...participants, ...incoming]
    const nextIds = new Set(nextList.map((item) => item.registrationId))
    const nextAttendance = {}
    Object.entries(attendance).forEach(([id, time]) => {
      if (nextIds.has(id)) nextAttendance[id] = time
    })

    updateParticipants(nextList, mode === 'replace' ? 'replace' : 'append')
    updateAttendance(nextAttendance)
    notify(`${validItems.length} peserta berhasil diimpor (${mode === 'replace' ? 'mengganti' : 'menambah'} data).`)
    setRows(null)
    setFileName('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  return (
    <div>
      <div className="panel-toolbar">
        <div className="toolbar-left">
          <h2>Impor Peserta dari Excel</h2>
          <span className="toolbar-count">Mendukung .xls, .xlsx, dan .csv</span>
        </div>
        <button type="button" className="btn btn--outline btn--sm" onClick={downloadParticipantTemplate}>
          <IconDownload size={16} />
          <span>Unduh Template .xls</span>
        </button>
      </div>

      <div className="format-hints">
        <span><strong>Wajib:</strong> Nama Karyawan, NIK (bebas panjang digit)</span>
        <span><strong>Opsional:</strong> Registration ID, Total Keluarga (default 1), Tipe Tiket (default Biru), QR Token, Department</span>
        <span>Registration ID &amp; QR Token dibuat otomatis jika dikosongkan.</span>
      </div>

      <div
        className={`dropzone ${isDragging ? 'is-dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <span className="dropzone-icon" aria-hidden="true">
          <IconUpload size={22} />
        </span>
        <strong>{isReading ? 'Membaca file…' : fileName || 'Tarik file Excel ke sini'}</strong>
        <span>atau pilih file dari perangkat Anda</span>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xls,.xlsx,.csv"
          className="visually-hidden"
          id="import-file"
          onChange={(event) => handleFile(event.target.files?.[0])}
        />
        <label className="btn btn--primary btn--sm" htmlFor="import-file">
          Pilih File
        </label>
      </div>

      {(error || result.error) && (
        <div className="alert alert--error" role="alert">
          <IconAlert size={17} />
          <span>{error || result.error}</span>
        </div>
      )}

      {result.items.length > 0 && (
        <section className="import-preview">
          <div className="preview-head">
            <div>
              <h3>Pratinjau Data</h3>
              <span className="muted">{result.items.length} baris terbaca</span>
            </div>
            <div className="preview-badges">
              <span className="table-badge table-badge--done">{validItems.length} valid</span>
              {errorItems.length > 0 && (
                <span className="table-badge table-badge--error">{errorItems.length} ditolak</span>
              )}
            </div>
          </div>

          <div className="mode-switch" role="radiogroup" aria-label="Metode impor">
            <button
              type="button"
              className={mode === 'replace' ? 'is-active' : ''}
              onClick={() => setMode('replace')}
              role="radio"
              aria-checked={mode === 'replace'}
            >
              Ganti seluruh data
            </button>
            <button
              type="button"
              className={mode === 'append' ? 'is-active' : ''}
              onClick={() => setMode('append')}
              role="radio"
              aria-checked={mode === 'append'}
            >
              Tambah ke data saat ini
            </button>
          </div>

          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 52 }}>Baris</th>
                  <th>Registration ID</th>
                  <th>Nama Karyawan</th>
                  <th>NIK</th>
                  <th>Total Keluarga</th>
                  <th>Tipe Tiket</th>
                  <th>QR Token</th>
                  <th>Department</th>
                  <th>Hasil</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((item) => (
                  <tr key={item.rowNumber} className={item.status === 'error' ? 'row--error' : ''}>
                    <td className="muted tabular">{item.rowNumber}</td>
                    <td className="tabular">{item.data.registrationId}</td>
                    <td className="strong">{item.data.name || '—'}</td>
                    <td className="tabular">{item.data.nik || '—'}</td>
                    <td className="tabular">{item.data.familyTotal ?? 1}</td>
                    <td><TicketTypeBadge ticketType={item.data.ticketType} /></td>
                    <td className="mono">{item.data.qrToken || '—'}</td>
                    <td>{item.data.division || '—'}</td>
                    <td>
                      {item.status === 'valid' ? (
                        <span className="table-badge table-badge--done"><IconCheck size={13} /> Siap</span>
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
            <button type="button" className="btn btn--outline" onClick={() => { setRows(null); setFileName(''); if (fileInputRef.current) fileInputRef.current.value = '' }}>
              Batal
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={validItems.length === 0}
              onClick={handleCommit}
            >
              Simpan {validItems.length} Peserta
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
