import { useState } from 'react'
import { IconAlert, IconArrowRight } from '../components/Icons'
import Logo from '../components/Logo'
import { EVENT_NAME } from '../shared/eventInfo'
import { apiRequest, saveAdminSession } from '../shared/serverSync'

export default function AdminLogin({ onLogin }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (loading) return
    setLoading(true)
    setError('')
    try {
      const data = await apiRequest('/admin/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      })
      const session = { token: data.token, username: data.admin?.username ?? username }
      saveAdminSession(session)
      onLogin(session)
    } catch (err) {
      setError(err.message ?? 'Login admin gagal.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="admin-login">
      <div className="admin-login-card">
        <Logo className="gateon-logo--login" />
        <span className="admin-login-sub">Panel Admin</span>
        <h1>Masuk sebagai admin</h1>
        <p className="admin-login-desc">{EVENT_NAME}</p>

        <form onSubmit={handleSubmit}>
          <label className="field-label" htmlFor="admin-username">Username</label>
          <input
            id="admin-username"
            className="text-input text-input--block"
            type="text"
            autoComplete="username"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Username admin"
            value={username}
            onChange={(event) => { setUsername(event.target.value); setError('') }}
          />

          <label className="field-label" htmlFor="admin-password">Password</label>
          <input
            id="admin-password"
            className="text-input text-input--block"
            type="password"
            autoComplete="current-password"
            placeholder="Password admin"
            value={password}
            onChange={(event) => { setPassword(event.target.value); setError('') }}
          />

          {error && (
            <div className="alert alert--error" role="alert">
              <IconAlert size={16} />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="btn btn--primary btn--block"
            disabled={!username.trim() || !password || loading}
          >
            <span>{loading ? 'Memeriksa…' : 'Masuk'}</span>
            {!loading && <IconArrowRight size={17} />}
          </button>
        </form>

        <p className="admin-login-footnote">Akun admin dikelola oleh penyelenggara event.</p>
      </div>
    </main>
  )
}
