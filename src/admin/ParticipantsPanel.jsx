import { useMemo, useState } from 'react'
import {
  IconDownload,
  IconQr,
  IconRefresh,
  IconSearch,
  IconUpload,
} from '../components/Icons'
import { getAttendanceEntry } from '../shared/eventData'
import { downloadParticipantExport, downloadParticipantTemplate } from '../shared/spreadsheet'

export default function ParticipantsPanel({
  participants,
  attendance,
  onCheckIn,
  onUndoCheckIn,
  onOpenCode,
  onGoImport,
  onResetDemo,
  onRefresh,
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [gate, setGate] = useState('all')
  const [confirmReset, setConfirmReset] = useState(false)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return participants.filter((item) => {
      const entry = getAttendanceEntry(attendance, item.registrationId)
      const checked = Boolean(entry)
      if (status === 'checked' && !checked) return false
      if (status === 'pending' && checked) return false
      if (gate !== 'all' && Number(entry?.gate) !== Number(gate)) return false
      if (!needle) return true
      return [item.registrationId, item.name, item.nik, item.division, item.qrToken]
        .some((value) => value.toLowerCase().includes(needle))
    })
  }, [participants, attendance, query, status, gate])

  const filterLabel = useMemo(() => {
    const parts = []
    if (query.trim()) parts.push(`Pencarian "${query.trim()}"`)
    if (status === 'checked') parts.push('Status: Sudah Check In')
    if (status === 'pending') parts.push('Status: Belum Check In')
    if (gate !== 'all') parts.push(`Gate ${gate}`)
    return parts.length > 0 ? parts.join(' · ') : 'Semua peserta'
  }, [query, status, gate])

  return (
    <div>
      <div className="panel-toolbar">
        <div className="toolbar-left">
          <h2>Daftar Peserta</h2>
          <span className="toolbar-count">{filtered.length} dari {participants.length} peserta</span>
        </div>
        <div className="toolbar-actions">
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
                <th>Divisi</th>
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
                    <td className="muted">{item.division || '—'}</td>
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
