const PATHS = {
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  check: 'M4 12.5l5 5L20 6.5',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  success: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12.5l3 3 5-6',
  download: 'M12 4v11m-5-5 5 5 5-5M4 20h16',
  upload: 'M12 16V5M7 10l5-5 5 5M4 20h16',
  clear: 'M6 6l12 12M18 6L6 18',
  reset: 'M4 5v5h5M4.6 10A8 8 0 1 1 4 14',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
  monitor: 'M3 5h18v11H3zM8 20h8M12 16v4',
  chevron: 'M8 10l4 4 4-4',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20',
  wrap: 'M4 6h16M4 12h13a3 3 0 0 1 0 6h-5m2.5-2.5L12 18l2.5 2.5M4 18h4',
  minimap: 'M4 4h16v16H4zM15 4v16M17.5 8v.01M17.5 11v.01M7 8h5M7 12h4M7 16h5',
  expand: 'M4 4h16v16H4zM9 4v16M16.5 9.5L14 12l2.5 2.5',
  shrink: 'M4 4h16v16H4zM9 4v16M14 9.5l2.5 2.5-2.5 2.5',
  maximize: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  minimize: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
  hide: 'M6 6l6 6-6 6M13 6l6 6-6 6',
  show: 'M18 6l-6 6 6 6M11 6l-6 6 6 6',
  trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
  keyboard: 'M3 6h18v12H3zM7 10v.01M11 10v.01M15 10v.01M17.5 10v.01M8 14h8',
  map: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6v.01M4.5 12v.01M4.5 18v.01',
  filter: 'M4 5h16l-6.2 7.5V19l-3.6-2v-4.5z',
  edit: 'M4 20h4L19.5 8.5l-4-4L4 16zM13 7l4 4',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14',
  sheet: 'M4 4h16v16H4zM4 9.5h16M4 14.8h16M10 4v16',
  compare: 'M9 6a6 6 0 1 0 0 12A6 6 0 0 0 9 6zM15 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z',
  fileCheck: 'M14 3H6v18h12V7zM14 3v4h4M9 14l2 2 4-4',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9.5 8h5M9.5 12h5',
  building: 'M5 21V4h10v17M15 9h4v12M3 21h18M8.5 8h3M8.5 12h3M8.5 16h3',
  key: 'M8.5 11a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM11.7 12.3L20 4M16 8l3 3',
  menu: 'M4 6h16M4 12h16M4 18h16',
  sidebar: 'M4 5h16v14H4zM9.5 5v14',
  sliders: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4',
  error: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 9l6 6M15 9l-6 6',
  warning: 'M12 4 2.5 20h19zM12 10v4M12 17v.01',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.4 9.6a2.6 2.6 0 1 1 3.8 2.3c-.8.4-1.2.9-1.2 1.8M12 16.7v.01',
  idCheck: 'M3 5h18v14H3zM7 10h5M7 14h3M14 13.5l1.8 1.8 3-3.3',
  dice: 'M4 4h16v16H4zM8.5 8.5v.01M15.5 8.5v.01M12 12v.01M8.5 15.5v.01M15.5 15.5v.01',
  text: 'M5 7V5h14v2M12 5v14M9 19h6',
  binary: 'M6 5h3v5H6zM15 5l2-1v6M6 15l2-1v6M15 14h3v6h-3z',
  table: 'M3 5h18v14H3zM3 9.5h18M3 14.2h18M9 9.5V19M15 9.5V19',
  braces: 'M9 4H8a2 2 0 0 0-2 2v3.5L4 12l2 2.5V18a2 2 0 0 0 2 2h1M15 4h1a2 2 0 0 1 2 2v3.5l2 2.5-2 2.5V18a2 2 0 0 1-2 2h-1',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8.5 3v5M15.5 3v5',
  package: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9M8 5.3l8 4.5',
  play: 'M7 4.5v15L19.5 12z',
  stop: 'M6 6h12v12H6z',
  database: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8v.01',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 7.5v.01',
  calculator: 'M6 3h12v18H6zM9 7h6M9 11v.01M12 11v.01M15 11v.01M9 14.5v.01M12 14.5v.01M9 18v.01M12 18v.01M15 14.5V18',
  diff: 'M5 3h8v12H5zM11 9h8v12h-8M7.5 7h3M14 15h3M15.5 13.5v3',
  template: 'M4 4h16v5H4zM4 13h7v7H4zM15 13h5M15 17h5M15 20h3',
  home: 'M4 11l8-7 8 7M6 10v9h12v-9M10 19v-5h4v5',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  wand: 'M3 21l9-9M14 4l1.1 2.4 2.4 1.1-2.4 1.1L14 12l-1.1-2.4L10.5 7.5l2.4-1.1z',
} as const

export type IconName = keyof typeof PATHS

interface IconProps {
  name: IconName
  size?: number
}

/** Ícone decorativo. Quando aparecer sozinho, o botão deve ter aria-label. */
export function Icon({ name, size = 16 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
