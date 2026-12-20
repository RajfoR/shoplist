/**
 * Znak aplikacji: checklista na szmaragdowym tle. Ten sam rysunek jest w faviconie
 * (public/favicon.svg) i w ikonie aplikacji na Androida (apps/mobile/assets).
 */
export function Logo({ className, size = 64 }: { className?: string; size?: number }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id="logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34d399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#logo-bg)" />
      <circle cx="21" cy="24" r="7" fill="#fff" />
      <path d="m17.6 24.2 2.4 2.4 4.4-4.8" fill="none" stroke="#059669" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M33 24h15" stroke="#fff" strokeOpacity=".6" strokeWidth="4" strokeLinecap="round" />
      <circle cx="21" cy="41" r="6" fill="none" stroke="#fff" strokeWidth="2.6" />
      <path d="M33 41h12" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
