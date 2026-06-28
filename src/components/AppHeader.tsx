import type { ReactNode } from 'react'

type AppHeaderProps = {
  title: string
  eyebrow?: string
  onBack?: () => void
  statusSlot?: ReactNode
  actionsSlot?: ReactNode
}

// Simulated CAR header. No authentication, profile or access control (spec).
export function AppHeader({
  title,
  eyebrow = 'Cadastro Ambiental Rural',
  onBack,
  statusSlot,
  actionsSlot,
}: AppHeaderProps) {
  return (
    <header className="bg-forest-900 text-paper-50">
      <div className="flex items-center gap-2 px-4 py-2">
        {onBack && (
          <button
            type="button"
            aria-label="Voltar"
            onClick={onBack}
            className="shrink-0 rounded-full p-1.5 text-paper-50 transition hover:bg-white/10 active:scale-95"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        )}
        <div className="flex flex-1 items-baseline gap-1.5 min-w-0">
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="currentColor"
            className="shrink-0 text-earth-300"
            aria-hidden="true"
          >
            <rect x="1" y="1" width="6" height="6" rx="1" />
            <rect x="9" y="1" width="6" height="6" rx="1" />
            <rect x="1" y="9" width="6" height="6" rx="1" />
            <rect x="9" y="9" width="6" height="6" rx="1" />
          </svg>
          <span className="font-display text-sm font-semibold tracking-tight truncate">
            {eyebrow}
          </span>
          <span className="text-earth-300 text-sm shrink-0">·</span>
          <span className="text-earth-300 text-sm font-medium truncate">
            {title}
          </span>
        </div>
        {statusSlot && <div className="shrink-0">{statusSlot}</div>}
        {actionsSlot && <div className="shrink-0">{actionsSlot}</div>}
      </div>
    </header>
  )
}
