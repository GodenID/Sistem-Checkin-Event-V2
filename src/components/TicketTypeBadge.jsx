import { normalizeTicketType } from '../shared/eventData.js'

export default function TicketTypeBadge({ ticketType, large = false, label = true }) {
  const type = normalizeTicketType(ticketType)
  const text = type === 'hijau' ? 'TIKET HIJAU' : 'TIKET BIRU'

  return (
    <span className={`ticket-badge ticket-badge--${type} ${large ? 'ticket-badge--lg' : ''}`}>
      <span className="ticket-badge-dot" aria-hidden="true" />
      {label && <span>{text}</span>}
    </span>
  )
}
