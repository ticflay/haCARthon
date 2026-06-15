// Decorative topographic contour lines — the cartographic signature of the UI.
export function ContourLines({ className = '' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 400 48"
      preserveAspectRatio="none"
      aria-hidden="true"
      fill="none"
    >
      <g stroke="currentColor" strokeWidth="1" opacity="0.5">
        <path d="M0 30 C 60 10, 140 10, 200 26 S 340 44, 400 22" />
        <path d="M0 40 C 70 22, 150 22, 210 36 S 350 52, 400 32" />
        <path d="M0 20 C 50 4, 130 2, 195 16 S 330 34, 400 12" />
      </g>
    </svg>
  )
}
