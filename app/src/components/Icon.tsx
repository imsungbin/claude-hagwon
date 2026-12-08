import type { ReactNode } from 'react'

/**
 * Authored icon set: 24px grid, 1.75 stroke, round caps and joins, currentColor.
 * Decorative by default (aria-hidden). Give the control around it an accessible name.
 * Add new glyphs here in the same grid and stroke rather than importing another set.
 */
const GLYPHS = {
  flag: (
    <>
      <path d="M5.5 21V4" />
      <path d="M5.5 4.5h11.5l-2.5 4.25L17 13H5.5" />
    </>
  ),
  'flag-filled': (
    <>
      <path d="M5.5 21V4" />
      <path d="M5.5 4.5h11.5l-2.5 4.25L17 13H5.5z" fill="currentColor" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  notes: (
    <>
      <path d="M6 3.5h8.5L18.5 7.5v13H6z" />
      <path d="M14.5 3.5v4h4" />
      <path d="M9 12h6.5M9 15.5h6.5" />
    </>
  ),
  keyboard: (
    <>
      <rect x="2.75" y="6" width="18.5" height="12" rx="2" />
      <path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M8 14.25h8" />
    </>
  ),
  grid: (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1" />
    </>
  ),
  'chevron-left': <path d="M14.5 6 8.5 12l6 6" />,
  'chevron-right': <path d="m9.5 6 6 6-6 6" />,
  'chevron-down': <path d="m6 9.5 6 6 6-6" />,
  'arrow-left': (
    <>
      <path d="M19 12H5.5" />
      <path d="m11 6.5-5.5 5.5 5.5 5.5" />
    </>
  ),
  'arrow-right': (
    <>
      <path d="M5 12h13.5" />
      <path d="m13 6.5 5.5 5.5-5.5 5.5" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  'check-circle': (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.25 12.25 2.5 2.5 5-5" />
    </>
  ),
  'x-circle': (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m9.25 9.25 5.5 5.5m0-5.5-5.5 5.5" />
    </>
  ),
  minus: <path d="M6 12h12" />,
  expand: <path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15" />,
  collapse: <path d="M9 4.5V9H4.5M19.5 9H15V4.5M15 19.5V15h4.5M4.5 15H9v4.5" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="3.75" />
      <path d="M12 3v1.75M12 19.25V21M3 12h1.75M19.25 12H21M5.64 5.64l1.24 1.24M17.12 17.12l1.24 1.24M5.64 18.36l1.24-1.24M17.12 6.88l1.24-1.24" />
    </>
  ),
  moon: <path d="M19.5 14.25A7.75 7.75 0 0 1 9.75 4.5a7.75 7.75 0 1 0 9.75 9.75z" />,
  volume: (
    <>
      <path d="M4 9.5h3.25L12 5.25v13.5L7.25 14.5H4z" />
      <path d="M15.5 9.25a4 4 0 0 1 0 5.5M18.25 6.5a8 8 0 0 1 0 11" />
    </>
  ),
  'volume-off': (
    <>
      <path d="M4 9.5h3.25L12 5.25v13.5L7.25 14.5H4z" />
      <path d="m15.75 9.5 5 5m0-5-5 5" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.4 2.5 3.5 5.3 3.5 8.5s-1.1 6-3.5 8.5c-2.4-2.5-3.5-5.3-3.5-8.5s1.1-6 3.5-8.5z" />
    </>
  ),
  external: (
    <>
      <path d="M14 4.5h5.5V10" />
      <path d="M19.5 4.5 11.5 12.5" />
      <path d="M17.5 13.5v5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1h5" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.25" />
      <path d="M12 7.75h.01" />
    </>
  ),
  alert: (
    <>
      <path d="M10.3 4.6 3.2 17.5A1.9 1.9 0 0 0 4.9 20.3h14.2a1.9 1.9 0 0 0 1.7-2.8L13.7 4.6a1.95 1.95 0 0 0-3.4 0z" />
      <path d="M12 9.5v4" />
      <path d="M12 16.75h.01" />
    </>
  ),
  strike: (
    <>
      <path d="M4 12h16" />
      <path d="M16.25 7.25c-.7-1.5-2.3-2.5-4.35-2.5-2.55 0-4.4 1.4-4.4 3.4 0 1.35.8 2.35 2.3 2.95" />
      <path d="M8 16.5c.75 1.65 2.4 2.75 4.5 2.75 2.7 0 4.5-1.45 4.5-3.45 0-.95-.35-1.75-1.05-2.3" />
    </>
  ),
  restore: (
    <>
      <path d="M9 14.5 4.5 10 9 5.5" />
      <path d="M4.5 10H15a4.75 4.75 0 0 1 0 9.5h-2.5" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v11" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M5 19.5h14" />
    </>
  ),
  upload: (
    <>
      <path d="M12 15V4" />
      <path d="m7.5 8.5 4.5-4.5 4.5 4.5" />
      <path d="M5 19.5h14" />
    </>
  ),
  trash: (
    <>
      <path d="M4.5 7h15" />
      <path d="M9.5 7V4.5h5V7" />
      <path d="M6.5 7l1 12.5h9l1-12.5" />
    </>
  ),
  home: (
    <>
      <path d="M4 10.5 12 4l8 6.5" />
      <path d="M6 9v10.5h4.5V14h3v5.5H18V9" />
    </>
  ),
  exam: (
    <>
      <rect x="5" y="4.5" width="14" height="16" rx="1.5" />
      <path d="M9 4.5V3h6v1.5" />
      <path d="m8.75 13 2.25 2.25 4.25-4.25" />
    </>
  ),
  study: (
    <>
      <path d="M4 5.5c2.75-.9 5.4-.6 8 1 2.6-1.6 5.25-1.9 8-1v13c-2.75-.9-5.4-.6-8 1-2.6-1.6-5.25-1.9-8-1z" />
      <path d="M12 6.5v13" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
  log: (
    <>
      <path d="M8 6.5h11.5M8 12h11.5M8 17.5h11.5" />
      <path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />
    </>
  ),
  /** Follow the system setting (half light, half dark). */
  contrast: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />
    </>
  ),
  /** Study: a missed question is an acorn Tori buries and digs up later. */
  acorn: (
    <>
      <path d="M12 5.5V4c0-.65.35-1.1 1-1.4" />
      <path d="M4.75 10.25c.4-2.85 3.5-4.75 7.25-4.75s6.85 1.9 7.25 4.75z" />
      <path d="M6.75 10.25c0 5 2.2 8.45 5.25 10.25 3.05-1.8 5.25-5.25 5.25-10.25" />
    </>
  ),
  /** Study: an acorn answered right five times in a row graduates (mastered). */
  sprout: (
    <>
      <path d="M12 20.5v-8.25" />
      <path d="M12 12.25c0-3.6 2.6-6 6.5-6 0 3.6-2.6 6-6.5 6z" />
      <path d="M12 14.75c0-2.9-2.1-4.75-5.25-4.75 0 2.9 2.1 4.75 5.25 4.75z" />
      <path d="M7.5 20.5h9" />
    </>
  ),
  /** Study: random practice. */
  shuffle: (
    <>
      <path d="M4 7.5h2.75c1.9 0 3.1.8 4.1 2.4l2.3 4.2c1 1.6 2.2 2.4 4.1 2.4H20" />
      <path d="M4 16.5h2.75c1.35 0 2.35-.4 3.15-1.2M14.1 8.7c.8-.8 1.8-1.2 3.15-1.2H20" />
      <path d="m17.5 5 2.5 2.5-2.5 2.5M17.5 14l2.5 2.5-2.5 2.5" />
    </>
  ),
  /** Study: consecutive study days (a day counts once a question is answered). */
  'calendar-check': (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
      <path d="m9.25 14.75 2 2 3.5-3.5" />
    </>
  ),
  /** Study: XP, a soft five-point star (XP fills are honey, so the mark reads as earned). */
  star: <path d="M12 4l2.41 5.28 5.77.66-4.28 3.93 1.16 5.69L12 16.7l-5.06 2.86 1.16-5.69-4.28-3.93 5.77-.66z" />,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof GLYPHS

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-icon={name}
    >
      {GLYPHS[name]}
    </svg>
  )
}
