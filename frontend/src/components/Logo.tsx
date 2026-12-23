export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <rect width="64" height="64" rx="14" fill="#e4f222" />
      <g fill="#08090a">
        <rect x="14" y="36" width="8" height="14" rx="2" />
        <rect x="28" y="25" width="8" height="25" rx="2" />
        <rect x="42" y="14" width="8" height="36" rx="2" />
      </g>
    </svg>
  )
}
