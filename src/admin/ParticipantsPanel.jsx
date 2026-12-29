import { useMemo, useState } from 'react'
import {
  IconAlert,
  IconDownload,
  IconQr,
  IconRefresh,
  IconSearch,
  IconUpload,
} from '../components/Icons'
import { getAttendanceEntry, nextQrToken, nextRegistrationId, normalizeTicketType } from '../shared/eventData.js'
import TicketTypeBadge from '../components/TicketTypeBadge'
import { downloadParticipantExport, downloadParticipantTemplate } from '../shared/spreadsheet'

const EMPTY_FORM = {
  registrationId: '',
  name: '',
  nik: '',
  familyTotal: '1',
  ticketType: 'biru',
  division: '',
  qrToken: '',
}

function parseBulkRows(text, participants) {
  const rows = []
  const working = [...participants]
  const usedNik = new Set(
    participants.map((item) => String(item?.nik ?? '').toLowerCase()),
  )
  const usedTokens = new Set(
    participants.map((item) => (item.qrToken ?? '').toLowerCase()).filter(Boolean),
  )

  String(text ?? '')
    .split(/\r?\n/)
    .forEach((line, index) => {
      const raw = line.trim()
      if (!raw || raw.startsWith('#')) return

      const parts = raw.split(/\s*\|\s*|\t/).map((part) => part.trim())
      if (index === 0 && /^nama/i.test(parts[0] ?? '') && /^nik/i.test(parts[1] ?? '')) return

      const [name = '', nik = '', familyRaw = '', ticketInput = '', department = '', tokenInput = ''] = parts
      const familyTotal = Math.max(1, Number.parseInt(familyRaw, 10) || 1)
      const ticketType = normalizeTicketType(ticketInput)

      let message = ''
      if (!name) message = 'Nama kosong'
      else if (!nik) message = 'NIK kosong'
      else if (usedNik.has(nik.toLowerCase())) message = 'NIK duplikat'
      else if (tokenInput && usedTokens.has(tokenInput.toLowerCase())) message = 'QR Token duplikat'

      const registrationId = nextRegistrationId(working)
      const qrToken = tokenInput || nextQrToken(working, registrationId)
      const data = {
        registrationId,
        name,
        nik,
        familyTotal,
        ticketType,
        division: department,
        qrToken,
      }

      if (!message) {
        usedNik.add(nik.toLowerCase())
        usedTokens.add(qrToken.toLowerCase())
        working.push(data)
      }

      rows.push({
        lineNumber: index + 1,
        status: message ? 'error' : 'valid',
        message,
        data,
      })
    })

  return rows
}

export default function ParticipantsPanel({
  participants,
  attendance,
  onCheckIn,
  onUndoCheckIn,
  onDeleteParticipant,
  onSaveParticipants,
  onOpenCode,
  onGoImport,
  onResetDemo,
  onRefresh,
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [gate, setGate] = useState('all')
  const [ticketFilter, setTicketFilter] = useState('all')
  const [confirmReset, setConfirmReset] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [formMode, setFormMode] = useState('single')
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [bulkText, setBulkText] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)

  const bulkRows = useMemo(() => parseBulkRows(bulkText, participants), [bulkText, participants])
  const bulkValid = bulkRows.filter((row) => row.status === 'valid')

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return participants.filter((item) => {
      const entry = getAttendanceEntry(attendance, item.registrationId)
      const checked = Boolean(entry)
      if (status === 'checked' && !checked) return false
      if (status === 'pending' && checked) return false
      if (gate !== 'all' && Number(entry?.gate) !== Number(gate)) return false
      if (ticketFilter !== 'all' && normalizeTicketType(item.ticketType) !== ticketFilter) {
        return false
      }
      if (!needle) return true
      return [item.registrationId, item.name, item.nik, item.division, item.qrToken]
        .some((value) => String(value ?? '').toLowerCase().includes(needle))
    })
  }, [participants, attendance, query, status, gate, ticketFilter])

  const ticketCounts = useMemo(
    () => ({
      biru: participants.filter((item) => normalizeTicketType(item.ticketType) !== 'hijau').length,
      hijau: participants.filter((item) => normalizeTicketType(item.ticketType) === 'hijau').length,
    }),
    [participants],
  )

  const filterLabel = useMemo(() => {
    const parts = []
    if (query.trim()) parts.push(`Pencarian "${query.trim()}"`)
    if (status === 'checked') parts.push('Status: Sudah Check In')
    if (status === 'pending') parts.push('Status: Belum Check In')
    if (gate !== 'all') parts.push(`Gate ${gate}`)
    if (ticketFilter !== 'all') parts.push(`Tiket ${ticketFilter === 'biru' ? 'Biru' : 'Hijau'}`)
    return parts.length > 0 ? parts.join(' · ') : 'Semua peserta'
  }, [query, status, gate, ticketFilter])

  function handleFormChange(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    if (formError) setFormError('')
  }

  function handleAddSubmit(event) {
    event.preventDefault()
    const name = form.name.trim()
    const nik = form.nik.trim()
    if (!name || !nik) {
      setFormError('Nama Karyawan dan NIK wajib diisi.')
      return
    }

    const registrationId = form.registrationId.trim() || nextRegistrationId(participants)
    const qrToken = form.qrToken.trim() || nextQrToken(participants, registrationId)
    const duplicate = participants.find(
      (item) =>
        String(item.registrationId ?? '').toLowerCase() === registrationId.toLowerCase() ||
        String(item.nik ?? '').toLowerCase() === nik.toLowerCase() ||
        (qrToken &&
          item.qrToken &&
          String(item.qrToken).toLowerCase() === qrToken.toLowerCase()),
    )
    if (duplicate) {
      setFormError(`Data bentrok dengan ${duplicate.name} (${duplicate.registrationId}).`)
      return
    }

    onSaveParticipants(
      [
        ...participants,
        {
          registrationId,
          name,
          nik,
          ticketType: normalizeTicketType(form.ticketType),
          division: form.division.trim(),
          familyTotal: Math.max(1, Number.parseInt(form.familyTotal, 10) || 1),
          qrToken,
        },
      ],
      'sync',
    )
    setForm(EMPTY_FORM)
    setFormError('')
    setShowForm(false)
  }

  function handleBulkSubmit(event) {
    event.preventDefault()
    if (bulkValid.length === 0) return
    onSaveParticipants([...participants, ...bulkValid.map((row) => row.data)], 'sync')
    setBulkText('')
    setFormMode('single')
    setShowForm(false)
  }

  function handleCloseForm() {
    setShowForm(false)
    setForm(EMPTY_FORM)
    setBulkText('')
    setFormMode('single')
    setFormError('')
  }

  return (
    <div>
      <div className="panel-toolbar">
        <div className="toolbar-left">
          <h2>Daftar Peserta</h2>
          <span className="toolbar-count">{filtered.length} dari {participants.length} peserta</span>
        </div>
        <div className="toolbar-actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => { setShowForm((value) => !value); setFormError('') }}
            aria-expanded={showForm}
          >
            {showForm ? 'Tutup Form' : 'Tambah Peserta'}
          </button>
          <button type="button" className="btn btn--outline btn--sm" onClick={onRefresh}>
            <IconRefresh size={16} />
            <span>Muat Ulang</span>
          </button>
          <button type="button" className="btn btn--outline btn--sm" onClick={downloadParticipantTemplate}>
            <IconDownload size={16} />
            <span>Template .xls</span>
          </button>
          <button type="button" className="btn btn--outline btn--sm" onClick={onGoImport}>
            <IconUpload size={16} />
            <span>Impor .xls</span>
          </button>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            disabled={filtered.length === 0}
            onClick={() => downloadParticipantExport(filtered, attendance, { filterLabel })}
            title={`Ekspor ${filtered.length} baris sesuai filter aktif`}
          >
            <IconDownload size={16} />
            <span>Ekspor Excel ({filtered.length})</span>
          </button>
        </div>
      </div>

      {showForm && (
        <form
          className="manual-form-card"
          onSubmit={formMode === 'single' ? handleAddSubmit : handleBulkSubmit}
        >
          <div className="manual-form-head">
            <h3>Tambah Peserta Langsung</h3>
            <span className="muted">Tanpa file Excel</span>
          </div>
          <div className="mode-switch" role="tablist" aria-label="Mode tambah peserta">
            <button
              type="button"
              className={formMode === 'single' ? 'is-active' : ''}
              onClick={() => setFormMode('single')}
            >
              Satu Peserta
            </button>
            <button
              type="button"
              className={formMode === 'bulk' ? 'is-active' : ''}
              onClick={() => setFormMode('bulk')}
            >
              Banyak Sekaligus
            </button>
          </div>
          {formMode === 'single' ? (
          <>
          <div className="manual-form-grid">
            <div>
              <label className="field-label" htmlFor="add-registration">Registration ID</label>
              <input
                id="add-registration"
                className="text-input text-input--block"
                name="registrationId"
                value={form.registrationId}
                onChange={handleFormChange}
                placeholder={`Otomatis: ${nextRegistrationId(participants)}`}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="add-name">Nama Karyawan</label>
              <input
                id="add-name"
                className="text-input text-input--block"
                name="name"
                value={form.name}
                onChange={handleFormChange}
                placeholder="Nama peserta"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="add-nik">NIK</label>
              <input
                id="add-nik"
                className="text-input text-input--block"
                name="nik"
                value={form.nik}
                onChange={handleFormChange}
                placeholder="Nomor induk karyawan"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="add-family">Total Keluarga</label>
              <input
                id="add-family"
                className="text-input text-input--block"
                type="number"
                min="1"
                name="familyTotal"
                value={form.familyTotal}
                onChange={handleFormChange}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="add-ticket-type">Tipe Tiket</label>
              <select
                id="add-ticket-type"
                className="select-control select-control--block"
                name="ticketType"
                value={form.ticketType}
                onChange={handleFormChange}
              >
                <option value="biru">Biru</option>
                <option value="hijau">Hijau</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="add-division">Department</label>
              <input
                id="add-division"
                className="text-input text-input--block"
                name="division"
                value={form.division}
                onChange={handleFormChange}
                placeholder="Opsional"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="add-token">QR Token</label>
              <input
                id="add-token"
                className="text-input text-input--block"
                name="qrToken"
                value={form.qrToken}
                onChange={handleFormChange}
                placeholder="Otomatis jika kosong"
              />
            </div>
          </div>
          {formError && (
            <div className="alert alert--error" role="alert">
              <IconAlert size={16} />
              <span>{formError}</span>
            </div>
          )}
          </>
          ) : (
          <>
            <div>
              <label className="field-label" htmlFor="bulk-input">Data Peserta</label>
              <textarea
                id="bulk-input"
                className="text-input text-input--block bulk-textarea"
                rows={6}
                value={bulkText}
                onChange={(event) => setBulkText(event.target.value)}
                placeholder={'Nama Karyawan | NIK | Total Keluarga | Tipe Tiket | Department | QR Token\nRaka Pratama | 1024 | 3 | Biru | Operasional\nNadia Kusuma | 20230001 | 2 | Hijau | Teknologi Informasi'}
              />
              <p className="format-hint">
                Satu baris = satu peserta. Format:{' '}
                <strong>Nama | NIK | Total Keluarga | Tipe Tiket | Department | QR Token</strong>.
                Total Keluarga, Tipe Tiket (default Biru), Department, dan QR Token opsional.
                Pemisah bisa <code>|</code> atau Tab.
              </p>
            </div>

            {bulkRows.length > 0 && (
              <div className="bulk-preview">
                <div className="preview-badges">
                  <span className="table-badge table-badge--done">{bulkValid.length} siap</span>
                  {bulkRows.length - bulkValid.length > 0 && (
                    <span className="table-badge table-badge--error">
                      {bulkRows.length - bulkValid.length} ditolak
                    </span>
                  )}
                </div>
                <div className="table-scroll">
                  <table className="data-table data-table--narrow">
                    <thead>
                      <tr>
                        <th>Baris</th>
                        <th>Nama</th>
                        <th>NIK</th>
                        <th>Total Keluarga</th>
                        <th>Tipe Tiket</th>
                        <th>Department</th>
                        <th>Hasil</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bulkRows.map((row) => (
                        <tr key={row.lineNumber} className={row.status === 'error' ? 'row--error' : ''}>
                          <td className="muted tabular">{row.lineNumber}</td>
                          <td className="strong">{row.data.name || '—'}</td>
                          <td className="tabular">{row.data.nik || '—'}</td>
                          <td className="tabular">{row.data.familyTotal}</td>
                          <td>
                            <TicketTypeBadge ticketType={row.data.ticketType} />
                          </td>
                          <td>{row.data.division || '—'}</td>
                          <td>
                            {row.status === 'valid' ? (
                              <span className="table-badge table-badge--done">Siap</span>
                            ) : (
                              <span className="table-badge table-badge--error">{row.message}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
          )}

          <div className="manual-form-actions">
            {formMode === 'single' ? (
              <button type="submit" className="btn btn--primary btn--sm">Simpan Peserta</button>
            ) : (
              <button
                type="submit"
                className="btn btn--primary btn--sm"
                disabled={bulkValid.length === 0}
              >
                Simpan {bulkValid.length} Peserta
              </button>
            )}
            <button type="button" className="btn btn--outline btn--sm" onClick={handleCloseForm}>
              Batal
            </button>
          </div>
        </form>
      )}

      <div className="filter-bar">
        <div className="input-wrap input-wrap--sm">
          <span className="input-icon" aria-hidden="true">
            <IconSearch size={16} />
          </span>
          <input
            type="text"
            placeholder="Cari NIK, nama, Registration ID, atau token"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Cari peserta"
          />
        </div>
        <select
          className="select-control"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter status check in"
        >
          <option value="all">Semua status</option>
          <option value="checked">Sudah Check In</option>
          <option value="pending">Belum Check In</option>
        </select>
        <select
          className="select-control"
          value={gate}
          onChange={(event) => setGate(event.target.value)}
          aria-label="Filter gate check in"
        >
          <option value="all">Semua gate</option>
          {[1, 2, 3, 4, 5, 6].map((number) => (
            <option key={number} value={number}>Gate {number}</option>
          ))}
        </select>
        <select
          className="select-control"
          value={ticketFilter}
          onChange={(event) => setTicketFilter(event.target.value)}
          aria-label="Filter tipe tiket"
        >
          <option value="all">Semua tiket</option>
          <option value="biru">Tiket Biru ({ticketCounts.biru})</option>
          <option value="hijau">Tiket Hijau ({ticketCounts.hijau})</option>
        </select>
      </div>

      {filtered.length > 0 ? (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 44 }}>No</th>
                <th>Registration ID</th>
                <th>Nama Karyawan</th>
                <th>NIK</th>
                <th>Total Keluarga</th>
                <th>Tipe Tiket</th>
                <th>Department</th>
                <th>QR Token</th>
                <th>Status</th>
                <th>Jam Check In</th>
                <th>Gate / Petugas</th>
                <th className="col-actions">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, index) => {
                const entry = getAttendanceEntry(attendance, item.registrationId)
                const checkedAt = entry?.time ?? null
                return (
                  <tr key={item.registrationId}>
                    <td className="muted tabular">{index + 1}</td>
                    <td className="strong tabular">{item.registrationId}</td>
                    <td className="strong">{item.name}</td>
                    <td className="tabular">{item.nik}</td>
                    <td className="tabular">{item.familyTotal ?? 1}</td>
                    <td><TicketTypeBadge ticketType={item.ticketType} /></td>
                    <td>{item.division || '—'}</td>
                    <td className="mono">{item.qrToken || '—'}</td>
                    <td>
                      <span className={`table-badge ${checkedAt ? 'table-badge--done' : 'table-badge--pending'}`}>
                        {checkedAt ? 'Hadir' : 'Belum'}
                      </span>
                    </td>
                    <td className="tabular">{checkedAt ?? '—'}</td>
                    <td>
                      {entry?.gate || entry?.officerName ? (
                        <span className="gate-officer-cell">
                          {entry.gate && <span className="gate-pill">Gate {entry.gate}</span>}
                          {entry.officerName && <span className="muted">{entry.officerName}</span>}
                        </span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td className="col-actions">
                      <div className="row-actions">
                        <button
                          type="button"
                          className="row-btn"
                          onClick={() => {
                            const nextType = normalizeTicketType(item.ticketType) === 'hijau' ? 'biru' : 'hijau'
                            onSaveParticipants(
                              participants.map((row) =>
                                row.registrationId === item.registrationId
                                  ? { ...row, ticketType: nextType }
                                  : row,
                              ),
                              'sync',
                            )
                          }}
                          title="Ganti tipe tiket"
                        >
                          Ganti Warna
                        </button>
                        <button
                          type="button"
                          className="row-btn"
                          onClick={() => onOpenCode(item)}
                          title="Lihat QR Code"
                        >
                          <IconQr size={15} />
                          <span>QR</span>
                        </button>
                        {checkedAt ? (
                          <button
                            type="button"
                            className="row-btn row-btn--muted"
                            onClick={() => onUndoCheckIn(item)}
                          >
                            Batalkan
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="row-btn row-btn--accent"
                            onClick={() => onCheckIn(item)}
                          >
                            Check In
                          </button>
                        )}
                        {confirmDeleteId === item.registrationId ? (
                          <>
                            <button
                              type="button"
                              className="row-btn row-btn--danger"
                              onClick={() => {
                                onDeleteParticipant(item)
                                setConfirmDeleteId(null)
                              }}
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              className="row-btn row-btn--muted"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="row-btn row-btn--muted"
                            onClick={() => setConfirmDeleteId(item.registrationId)}
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state">
          <strong>{participants.length === 0 ? 'Belum ada peserta' : 'Tidak ada hasil pencarian'}</strong>
          <span>
            {participants.length === 0
              ? 'Impor file .xls peserta atau kembalikan data contoh.'
              : 'Ubah kata kunci atau filter status.'}
          </span>
          {participants.length === 0 && (
            <button type="button" className="btn btn--primary btn--sm" onClick={onGoImport}>
              Impor Sekarang
            </button>
          )}
        </div>
      )}

      <div className="panel-footer no-print">
        {confirmReset ? (
          <div className="confirm-inline">
            <span>Kembalikan ke 3 peserta contoh? Data peserta &amp; check in saat ini akan diganti.</span>
            <div className="confirm-actions">
              <button type="button" className="btn btn--outline btn--sm" onClick={() => setConfirmReset(false)}>
                Batal
              </button>
              <button
                type="button"
                className="btn btn--danger btn--sm"
                onClick={() => {
                  onResetDemo()
                  setConfirmReset(false)
                }}
              >
                Ya, Reset
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="text-muted-btn" onClick={() => setConfirmReset(true)}>
            <IconRefresh size={15} />
            <span>Reset ke data contoh</span>
          </button>
        )}
      </div>
    </div>
  )
}
