import { useEffect, useState } from 'react'
import { IconAlert, IconCheck, IconUser } from '../components/Icons'
import {
  GATES,
  loadOfficers,
  requestDeleteOfficer,
  requestSaveOfficer,
} from '../shared/officers'
import { SYNC_EVENT, apiRequest, isServerMode } from '../shared/serverSync'

const EMPTY_FORM = { name: '', username: '', password: '', gate: 1 }

export default function OfficersPanel({ notify }) {
  const [officers, setOfficers] = useState(loadOfficers)
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')
  const [revealed, setRevealed] = useState([])
  const [unlockUsername, setUnlockUsername] = useState('')
  const [unlockMessage, setUnlockMessage] = useState('')

  useEffect(() => {
    function refresh() {
      setOfficers(loadOfficers())
    }
    window.addEventListener(SYNC_EVENT, refresh)
    return () => window.removeEventListener(SYNC_EVENT, refresh)
  }, [])

  function toggleReveal(id) {
    setRevealed((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]))
  }

  function handleChange(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: name === 'gate' ? Number(value) : value }))
    if (error) setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const name = String(form.name).trim()
    const username = String(form.username).trim()
    const password = String(form.password)
    const gate = GATES.includes(Number(form.gate)) ? Number(form.gate) : 1

    if (!name || !username || (!editingId && !password)) {
      setError('Nama, username, dan password wajib diisi.')
      return
    }

    const duplicate = officers.find(
      (item) =>
        String(item.username ?? '').toLowerCase() === username.toLowerCase() &&
        item.id !== editingId,
    )
    if (duplicate) {
      setError(`Username "${username}" sudah dipakai petugas lain.`)
      return
    }

    const result = await requestSaveOfficer({
      id: editingId ?? undefined,
      name,
      username,
      password,
      gate,
    })
    if (!result.ok) {
      setError(result.message ?? 'Gagal menyimpan petugas.')
      return
    }

    setOfficers(loadOfficers())
    notify(
      editingId
        ? `Data petugas ${name} diperbarui.`
        : `Petugas ${name} ditambahkan di Gate ${gate}.`,
    )
    setForm(EMPTY_FORM)
    setEditingId(null)
  }

  function handleEdit(officer) {
    setForm({
      name: officer.name,
      username: officer.username,
      password: officer.password ?? '',
      gate: officer.gate,
    })
    setEditingId(officer.id)
    setError('')
  }

  async function handleUnlock(event) {
    event.preventDefault()
    try {
      const data = await apiRequest('/admin/unlock-login', {
        method: 'POST',
        body: JSON.stringify({ username: unlockUsername }),
      })
      setUnlockMessage(
        data.removed > 0
          ? `Kunci login dibuka untuk ${unlockUsername || 'semua username'}.`
          : 'Tidak ada kunci aktif untuk username tersebut.',
      )
      setUnlockUsername('')
    } catch {
      setUnlockMessage('Gagal membuka kunci. Pastikan sesi admin masih aktif.')
    }
  }

  async function handleDelete(officer) {
    const result = await requestDeleteOfficer(officer.id)
    if (!result.ok) {
      setError(result.message ?? 'Gagal menghapus petugas.')
      return
    }
    setOfficers(loadOfficers())
    if (editingId === officer.id) {
      setForm(EMPTY_FORM)
      setEditingId(null)
    }
    notify(`Petugas ${officer.name} dihapus.`, 'warning')
  }

  return (
    <div>
      <div className="panel-toolbar">
        <div className="toolbar-left">
          <h2>Petugas Scan</h2>
          <span className="toolbar-count">Kelola akun petugas &amp; penugasan gate 1–6</span>
        </div>
      </div>

      <p className="panel-description">
        Petugas masuk di halaman <strong>/scan</strong> memakai username dan password di bawah. Saat
        petugas mengonfirmasi check-in, gate yang ditugaskan otomatis tercatat pada data peserta.
      </p>

      <div className="two-column-grid">
        <section className="sub-card">
          <h3>{editingId ? 'Ubah Petugas' : 'Tambah Petugas'}</h3>
          <form className="officer-form" onSubmit={handleSubmit}>
            <div className="officer-form-grid">
              <div>
                <label className="field-label" htmlFor="officer-name">Nama Petugas</label>
                <input
                  id="officer-name"
                  className="text-input text-input--block"
                  type="text"
                  placeholder="Contoh: Andi Wijaya"
                  value={form.name}
                  onChange={handleChange}
                  name="name"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="officer-username">Username</label>
                <input
                  id="officer-username"
                  className="text-input text-input--block"
                  type="text"
                  placeholder="Contoh: andi"
                  value={form.username}
                  onChange={handleChange}
                  name="username"
                  autoComplete="off"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="officer-password">Password</label>
                <input
                  id="officer-password"
                  className="text-input text-input--block"
                  type="text"
                  placeholder={editingId ? 'Kosongkan jika tidak diubah' : 'Contoh: andi123'}
                  value={form.password}
                  onChange={handleChange}
                  name="password"
                  autoComplete="off"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="officer-gate">Gate</label>
                <select
                  id="officer-gate"
                  className="select-control select-control--block"
                  value={form.gate}
                  onChange={handleChange}
                  name="gate"
                >
                  {GATES.map((gate) => (
                    <option key={gate} value={gate}>Gate {gate}</option>
                  ))}
                </select>
              </div>
            </div>

            {error && (
              <div className="alert alert--error" role="alert">
                <IconAlert size={16} />
                <span>{error}</span>
              </div>
            )}

            <div className="officer-form-actions">
              <button type="submit" className="btn btn--primary btn--sm">
                <IconCheck size={15} />
                <span>{editingId ? 'Simpan Perubahan' : 'Tambah Petugas'}</span>
              </button>
              {editingId && (
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  onClick={() => { setForm(EMPTY_FORM); setEditingId(null); setError('') }}
                >
                  Batal
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="sub-card">
          <div className="section-head-simple">
            <h3>Daftar Petugas</h3>
            <span className="muted tabular">{officers.length} petugas</span>
          </div>
          {officers.length > 0 ? (
            <div className="table-scroll">
              <table className="data-table data-table--narrow">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Username</th>
                    <th>Password</th>
                    <th>Gate</th>
                    <th className="col-actions">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {officers.map((officer) => (
                    <tr key={officer.id}>
                      <td className="strong">{officer.name}</td>
                      <td className="mono">{officer.username}</td>
                      <td className="mono">
                        {officer.password ? (
                          <span className="password-cell">
                            {revealed.includes(officer.id) ? officer.password : '••••••'}
                            <button
                              type="button"
                              className="row-btn row-btn--tiny"
                              onClick={() => toggleReveal(officer.id)}
                              aria-label={revealed.includes(officer.id) ? 'Sembunyikan password' : 'Tampilkan password'}
                            >
                              {revealed.includes(officer.id) ? 'Sembunyikan' : 'Lihat'}
                            </button>
                          </span>
                        ) : (
                          <span className="muted">Tersimpan</span>
                        )}
                      </td>
                      <td>
                        <span className="gate-pill">Gate {officer.gate}</span>
                      </td>
                      <td className="col-actions">
                        <div className="row-actions">
                          <button type="button" className="row-btn" onClick={() => handleEdit(officer)}>
                            Ubah
                          </button>
                          <button
                            type="button"
                            className="row-btn row-btn--muted"
                            onClick={() => handleDelete(officer)}
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">
              <IconUser size={22} />
              <strong>Belum ada petugas</strong>
              <span>Tambahkan petugas dan tugaskan ke gate 1–6.</span>
            </div>
          )}
        </section>
      </div>

      {isServerMode() && (
        <section className="sub-card sub-card--spaced">
          <h3>Buka Kunci Login</h3>
          <p className="panel-description panel-description--tight">
            Login otomatis terkunci 2 menit setelah 5 percobaan gagal (per IP + username).
            Masukkan username untuk membukanya langsung.
          </p>
          <form className="unlock-form" onSubmit={handleUnlock}>
            <input
              className="text-input"
              type="text"
              placeholder="Username petugas atau admin"
              value={unlockUsername}
              onChange={(event) => { setUnlockUsername(event.target.value); setUnlockMessage('') }}
              aria-label="Username yang dibuka kuncinya"
            />
            <button type="submit" className="btn btn--primary btn--sm">Buka Kunci</button>
          </form>
          {unlockMessage && <p className="unlock-message">{unlockMessage}</p>}
        </section>
      )}
    </div>
  )
}
