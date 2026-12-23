import { EVENT_NAME } from '../shared/eventInfo'
import { IconArrowRight, IconPlane } from '../components/Icons'
import Logo from '../components/Logo'

export default function NotFoundPage() {
  return (
    <main className="nf-page">
      <div className="nf-frame">
        <header className="nf-header">
          <Logo className="nf-logo" />
          <span className="nf-event">{EVENT_NAME}</span>
        </header>

        <section className="nf-hero" aria-labelledby="nf-title">
          <span className="nf-kicker">
            <span className="nf-kicker-dot" aria-hidden="true" />
            Papan Informasi
          </span>
          <div className="nf-code" aria-hidden="true">
            <span>4</span>
            <span className="nf-code-zero">0</span>
            <span>4</span>
          </div>
          <h1 id="nf-title">Halaman tidak ditemukan</h1>
          <p>
            Alamat yang Anda tuju tidak ada di papan keberangkatan. Periksa kembali URL, atau
            kembali ke halaman utama event.
          </p>
          <div className="nf-actions">
            <a className="nf-btn nf-btn--primary" href="/">
              <span>Kembali ke Beranda</span>
              <IconArrowRight size={17} />
            </a>
          </div>
        </section>

        <div className="nf-runway" aria-hidden="true">
          <span className="nf-runway-line" />
          <span className="nf-runway-plane">
            <IconPlane size={18} />
          </span>
        </div>

        <footer className="nf-footer">
          Copyright 2027 dibuat oleh Goden - Prasasti Group
        </footer>
      </div>
    </main>
  )
}
