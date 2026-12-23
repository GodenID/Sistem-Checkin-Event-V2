import { useRef, useState } from 'react'
import { IconAlert, IconCheck, IconRefresh, IconUpload, IconVolume } from '../components/Icons'
import {
  DISPLAY_THEMES,
  createDefaultSettings,
  findDuplicateGates,
  loadDisplaySettings,
  saveDisplaySettings,
} from '../shared/displaySettings'
import { GATES } from '../shared/officers'
import {
  MAX_CUSTOM_SOUND_BYTES,
  loadCustomSound,
  playChime,
  readSoundFile,
  requestClearCustomSound,
  requestSaveCustomSound,
} from '../shared/sound'

export default function DisplayPanel({ notify }) {
  const [settings, setSettings] = useState(loadDisplaySettings)
  const [customSound, setCustomSound] = useState(loadCustomSound)
  const [soundError, setSoundError] = useState('')
  const soundInputRef = useRef(null)

  const duplicates = findDuplicateGates(settings.tvGates)
  const hasDuplicates = duplicates.length > 0

  function updateGate(tv, index, value) {
    setSettings((previous) => ({
      ...previous,
      tvGates: {
        ...previous.tvGates,
        [tv]: previous.tvGates[tv].map((gate, i) => (i === index ? Number(value) : gate)),
      },
    }))
  }

  function updateSettings(patch) {
    setSettings((previous) => ({ ...previous, ...patch }))
  }

  function handleSave() {
    if (hasDuplicates) return
    setSettings(saveDisplaySettings(settings))
    notify('Pengaturan display disimpan.')
  }

  function handleReset() {
    const defaults = createDefaultSettings()
    setSettings(defaults)
    saveDisplaySettings(defaults)
    notify('Pengaturan display dikembalikan ke default.', 'warning')
  }

  async function handleSoundFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setSoundError('')

    if (!file.type.startsWith('audio/')) {
      setSoundError('File harus berupa audio (MP3, WAV, OGG, atau M4A).')
      event.target.value = ''
      return
    }
    if (file.size > MAX_CUSTOM_SOUND_BYTES) {
      setSoundError('Ukuran suara maksimal 1,5 MB agar muat di penyimpanan browser.')
      event.target.value = ''
      return
    }

    try {
      const source = await readSoundFile(file)
      const result = await requestSaveCustomSound(source, file.name)
      if (!result.ok) {
        setSoundError(result.message ?? 'Gagal menyimpan suara. Penyimpanan mungkin penuh.')
        return
      }
      setCustomSound({ source, name: file.name })
      notify('Suara chime kustom disimpan.')
    } catch {
      setSoundError('File suara tidak dapat dibaca.')
    } finally {
      if (soundInputRef.current) soundInputRef.current.value = ''
    }
  }

  async function handleRemoveSound() {
    const result = await requestClearCustomSound()
    if (!result.ok) {
      setSoundError(result.message ?? 'Gagal menghapus suara.')
      return
    }
    setCustomSound(null)
    setSoundError('')
    notify('Suara chime kembali ke bawaan.', 'warning')
  }

  return (
    <div>
      <div className="panel-toolbar">
        <div className="toolbar-left">
          <h2>Pengaturan Display TV</h2>
          <span className="toolbar-count">Berlaku untuk halaman /display di browser ini</span>
        </div>
      </div>

      <p className="panel-description">
        Atur pembagian gate per TV, durasi sambutan, background, dan suara. Perubahan tersimpan
        di perangkat ini dan langsung dipakai display yang sedang terbuka.
      </p>

      <section className="sub-card">
        <h3>Pemetaan Gate per TV</h3>
        <div className="display-gate-grid">
          {[1, 2, 3].map((tv) => (
            <div className="display-gate-row" key={tv}>
              <span className="display-tv-label">TV {tv}</span>
              <div className="display-gate-selects">
                <select
                  className="select-control"
                  value={settings.tvGates[tv][0]}
                  onChange={(event) => updateGate(tv, 0, event.target.value)}
                  aria-label={`Gate pertama TV ${tv}`}
                >
                  {GATES.map((gate) => (
                    <option key={gate} value={gate}>Gate {gate}</option>
                  ))}
                </select>
                <span className="muted">&amp;</span>
                <select
                  className="select-control"
                  value={settings.tvGates[tv][1]}
                  onChange={(event) => updateGate(tv, 1, event.target.value)}
                  aria-label={`Gate kedua TV ${tv}`}
                >
                  {GATES.map((gate) => (
                    <option key={gate} value={gate}>Gate {gate}</option>
                  ))}
                </select>
              </div>
              <div className="display-gate-links">
                <a className="btn btn--outline btn--sm" href={`/display?tv=${tv}`} target="_blank" rel="noreferrer">
                  Buka TV
                </a>
                <a className="btn btn--outline btn--sm" href={`/display?tv=${tv}&kiosk=1`} target="_blank" rel="noreferrer">
                  Kiosk
                </a>
              </div>
            </div>
          ))}
        </div>
        {hasDuplicates && (
          <div className="alert alert--error" role="alert">
            <IconAlert size={16} />
            <span>
              Gate {duplicates.join(', ')} dipakai lebih dari sekali. Setiap gate sebaiknya hanya
              ada di satu TV.
            </span>
          </div>
        )}
      </section>

      <section className="sub-card sub-card--spaced">
        <h3>Tampilan &amp; Suara</h3>
        <div className="display-settings-grid">
          <div>
            <label className="field-label" htmlFor="display-duration">Durasi sambutan (detik)</label>
            <input
              id="display-duration"
              className="text-input text-input--block"
              type="number"
              min="4"
              max="30"
              value={Math.round(settings.durationMs / 1000)}
              onChange={(event) => {
                const seconds = Number(event.target.value)
                updateSettings({ durationMs: Math.min(30, Math.max(4, seconds || 4)) * 1000 })
              }}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="display-theme">Background display</label>
            <select
              id="display-theme"
              className="select-control select-control--block"
              value={settings.theme}
              onChange={(event) => updateSettings({ theme: event.target.value })}
            >
              {DISPLAY_THEMES.map((theme) => (
                <option key={theme.id} value={theme.id}>{theme.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="display-volume">
              Volume suara ({Math.round(settings.volume * 100)}%)
            </label>
            <input
              id="display-volume"
              className="range-control"
              type="range"
              min="0"
              max="100"
              value={Math.round(settings.volume * 100)}
              onChange={(event) => updateSettings({ volume: Number(event.target.value) / 100 })}
            />
          </div>
          <div>
            <label className="field-label">Suara sambutan</label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={settings.sound}
                onChange={(event) => updateSettings({ sound: event.target.checked })}
              />
              <span>Aktifkan chime di display</span>
            </label>
          </div>
        </div>
      </section>

      <section className="sub-card sub-card--spaced">
        <h3>Suara Chime</h3>
        <p className="panel-description panel-description--tight">
          Chime bawaan berbunyi saat check in berhasil dan saat sambutan muncul di TV. Unggah
          MP3/WAV/OGG (maks 1,5 MB) untuk menggantinya di browser ini.
        </p>
        <div className="sound-uploader">
          <input
            ref={soundInputRef}
            id="custom-sound"
            type="file"
            accept="audio/*"
            className="visually-hidden"
            onChange={handleSoundFile}
          />
          <label className="btn btn--outline btn--sm" htmlFor="custom-sound">
            <IconUpload size={15} />
            <span>Pilih Suara</span>
          </label>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => playChime(settings.volume)}
          >
            <IconVolume size={15} />
            <span>Putar</span>
          </button>
          {customSound && (
            <button type="button" className="btn btn--outline btn--sm" onClick={handleRemoveSound}>
              Hapus
            </button>
          )}
          <span className="sound-file-name" title={customSound?.name}>
            {customSound?.name || 'Chime bawaan'}
          </span>
        </div>
        {soundError && (
          <div className="alert alert--error" role="alert">
            <IconAlert size={16} />
            <span>{soundError}</span>
          </div>
        )}
      </section>

      <div className="preview-actions">
        <button type="button" className="btn btn--outline" onClick={handleReset}>
          <IconRefresh size={16} />
          <span>Reset Default</span>
        </button>
        <button
          type="button"
          className="btn btn--primary"
          onClick={handleSave}
          disabled={hasDuplicates}
        >
          <IconCheck size={16} />
          <span>Simpan Pengaturan</span>
        </button>
      </div>
    </div>
  )
}
