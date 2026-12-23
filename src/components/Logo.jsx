import logoInk from '../assets/gateon-logo-ink.png'
import logoOriginal from '../assets/gateon-logo.png'

export default function Logo({ className = '', variant = 'ink' }) {
  return (
    <img
      src={variant === 'original' ? logoOriginal : logoInk}
      alt="GATEON"
      className={`gateon-logo ${className}`.trim()}
    />
  )
}
