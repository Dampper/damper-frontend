import type { Tier } from '../types';

/** The Damper mark: a price line whose swings shrink until it settles. */
export function Mark() {
  return (
    <svg viewBox="0 0 1024 1024" aria-hidden="true">
      <rect width="1024" height="1024" fill="#0B1220" />
      <polyline
        points="130,559.5 215,249.5 310,774.5 405,424.5 500,629.5 595,529.5 680,559.5"
        fill="none"
        stroke="#F4F7FB"
        strokeWidth="30"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="680" y1="559.5" x2="880" y2="559.5" stroke="#4FD1B5" strokeWidth="30" strokeLinecap="round" />
      <circle cx="880" cy="559.5" r="28.5" fill="#4FD1B5" />
    </svg>
  );
}

/** One glyph per tier, so the tier never rests on colour alone. */
export function TierIcon({ tier }: { tier: Tier }) {
  const common = { viewBox: '0 0 16 16', 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  switch (tier) {
    case 'critical':
      return (
        <svg {...common}>
          <path d="M5.2 1.8h5.6l3.4 3.4v5.6l-3.4 3.4H5.2L1.8 10.8V5.2z" fill="currentColor" fillOpacity="0.18" />
          <path d="M8 4.8v3.9M8 11v.1" />
        </svg>
      );
    case 'high':
      return (
        <svg {...common}>
          <path d="M8 2 14.5 13.5h-13z" fill="currentColor" fillOpacity="0.18" />
          <path d="M8 6.6v3.2M8 11.9v.1" />
        </svg>
      );
    case 'medium':
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.18" />
          <path d="M5.2 8h5.6" />
        </svg>
      );
    case 'low':
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.18" />
          <path d="m5.3 8.2 1.9 1.9 3.5-3.9" />
        </svg>
      );
    case 'external':
      return (
        <svg {...common}>
          <path d="M6.5 3H3.2v9.8H13V9.5M9 3h4v4M13 3 7.6 8.4" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M4 8h8" />
        </svg>
      );
  }
}

/** One glyph per alert severity, so it never rests on colour alone. */
export function SeverityIcon({ severity }: { severity: 'critical' | 'warn' | 'info' }) {
  const common = { viewBox: '0 0 16 16', 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  switch (severity) {
    case 'critical':
      return (
        <svg {...common}>
          <path d="M5.2 1.8h5.6l3.4 3.4v5.6l-3.4 3.4H5.2L1.8 10.8V5.2z" fill="currentColor" fillOpacity="0.18" />
          <path d="M8 4.8v3.9M8 11v.1" />
        </svg>
      );
    case 'warn':
      return (
        <svg {...common}>
          <path d="M8 2 14.5 13.5h-13z" fill="currentColor" fillOpacity="0.18" />
          <path d="M8 6.6v3.2M8 11.9v.1" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6.2" fill="currentColor" fillOpacity="0.18" />
          <path d="M8 7.2v3.4M8 5v.1" />
        </svg>
      );
  }
}

const stroke = { viewBox: '0 0 16 16', 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function ThemeIcon({ theme }: { theme: 'system' | 'light' | 'dark' }) {
  if (theme === 'light')
    return (
      <svg {...stroke}>
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1.5v1.3M8 13.2v1.3M1.5 8h1.3M13.2 8h1.3M3.4 3.4l.9.9M11.7 11.7l.9.9M3.4 12.6l.9-.9M11.7 4.3l.9-.9" />
      </svg>
    );
  if (theme === 'dark')
    return (
      <svg {...stroke}>
        <path d="M13.5 9.6A5.6 5.6 0 0 1 6.4 2.5a5.6 5.6 0 1 0 7.1 7.1z" />
      </svg>
    );
  return (
    <svg {...stroke}>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 2v12A6 6 0 0 0 8 2z" fill="currentColor" />
    </svg>
  );
}

export function CopyIcon() {
  return (
    <svg {...stroke}>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
      <path d="M10.5 3.5v-.5A1.5 1.5 0 0 0 9 1.5H3A1.5 1.5 0 0 0 1.5 3v6A1.5 1.5 0 0 0 3 10.5h.5" />
    </svg>
  );
}

export function ExternalIcon() {
  return (
    <svg {...stroke}>
      <path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3" />
    </svg>
  );
}

export function GitHubIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}
