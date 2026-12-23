const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
}

export function IconBrand({ size = 20 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M4 20V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v15" />
      <path d="M2 20h20" />
      <path d="m9 10 2 2 3.5-3.5" />
      <path d="M20 8v5" />
    </svg>
  )
}

export function IconHome({ size = 20 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="m3 10 9-7 9 7" />
      <path d="M5 9.5V20h14V9.5" />
      <path d="M9.5 20v-6h5v6" />
    </svg>
  )
}

export function IconHistory({ size = 20 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M3 12a9 9 0 1 0 2.64-6.36L3 8.28" />
      <path d="M3 4v4.5h4.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  )
}

export function IconUser({ size = 20 }) {
  return (
    <svg {...base} width={size} height={size}>
      <circle cx="12" cy="8" r="3.75" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </svg>
  )
}

export function IconIdCard({ size = 20 }) {
  return (
    <svg {...base} width={size} height={size}>
      <rect x="2.5" y="5" width="19" height="14" rx="2" />
      <circle cx="8" cy="11" r="2" />
      <path d="M4.75 16a3.25 3.25 0 0 1 6.5 0" />
      <path d="M14 10h4.5M14 13.5h4.5M14 16.5h2.5" />
    </svg>
  )
}

export function IconClock({ size = 20 }) {
  return (
    <svg {...base} width={size} height={size}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </svg>
  )
}

export function IconCalendar({ size = 20 }) {
  return (
    <svg {...base} width={size} height={size}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  )
}

export function IconMapPin({ size = 20 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  )
}

export function IconArrowRight({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M4 12h15" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  )
}

export function IconChevronLeft({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="m14 6-6 6 6 6" />
    </svg>
  )
}

export function IconChevronRight({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="m10 6 6 6-6 6" />
    </svg>
  )
}

export function IconCheck({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  )
}

export function IconAlert({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4.5M12 16h.01" />
    </svg>
  )
}

export function IconLogout({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5" />
      <path d="M15 16l4-4-4-4" />
      <path d="M9 12h10" />
    </svg>
  )
}

export function IconTrash({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M4 7h16M9 7V4.5h6V7" />
      <path d="M6 7l1 12.5h10L18 7" />
      <path d="M10 11v5M14 11v5" />
    </svg>
  )
}

export function IconBriefcase({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M3 12h18" />
    </svg>
  )
}

export function IconDownload({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M12 4v11" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M4 19h16" />
    </svg>
  )
}

export function IconUpload({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M12 15V4" />
      <path d="m7.5 8.5 4.5-4.5 4.5 4.5" />
      <path d="M4 19h16" />
    </svg>
  )
}

export function IconSearch({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 4.5 4.5" />
    </svg>
  )
}

export function IconClose({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}

export function IconQr({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" />
      <path d="M8 8h3v3H8zM13 8h3v3h-3zM8 13h3v3H8zM13 13h3v3h-3z" />
    </svg>
  )
}

export function IconExpand({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M9 4H5a1 1 0 0 0-1 1v4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M4 15v4a1 1 0 0 0 1 1h4" />
    </svg>
  )
}

export function IconMinimize({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M4 9h4a1 1 0 0 0 1-1V4M20 9h-4a1 1 0 0 1-1-1V4M15 20v-4a1 1 0 0 1 1-1h4M9 20v-4a1 1 0 0 0-1-1H4" />
    </svg>
  )
}

export function IconPlay({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M7 4.8v14.4L19 12 7 4.8Z" />
    </svg>
  )
}

export function IconPlane({ size = 18, className }) {
  return (
    <svg {...base} className={className} width={size} height={size}>
      <path d="M21 3 3 10.5l6.8 2.7L12.5 20 21 3Z" />
      <path d="M21 3 9.8 13.2" />
    </svg>
  )
}

export function IconVolume({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M4 9.5v5h3l4 3.5v-12L7 9.5H4Z" />
      <path d="M14.5 9a4 4 0 0 1 0 6" />
      <path d="M17 6.5a7.5 7.5 0 0 1 0 11" />
    </svg>
  )
}

export function IconVolumeOff({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M4 9.5v5h3l4 3.5v-12L7 9.5H4Z" />
      <path d="m15 10 4 4M19 10l-4 4" />
    </svg>
  )
}

export function IconStop({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
    </svg>
  )
}

export function IconRefresh({ size = 18 }) {
  return (
    <svg {...base} width={size} height={size}>
      <path d="M20 11a8 8 0 1 0-2.3 5.7L20 14" />
      <path d="M20 8v6h-6" />
    </svg>
  )
}
