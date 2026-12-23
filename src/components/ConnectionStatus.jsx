import { useOnlineStatus } from '../shared/useOnlineStatus'
import './ConnectionStatus.css'

export default function ConnectionStatus({ className = '' }) {
  const online = useOnlineStatus()

  return (
    <span
      className={`connection-status ${online ? 'is-online' : 'is-offline'} ${className}`.trim()}
      role="status"
      aria-live="polite"
      title={online ? 'Terhubung ke internet' : 'Tidak ada koneksi internet'}
    >
      <span className="connection-dot" aria-hidden="true" />
      {online ? 'Online' : 'Offline'}
    </span>
  )
}
