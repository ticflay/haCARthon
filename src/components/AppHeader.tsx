import type { ReactNode } from 'react'
import { ContourLines } from './ContourLines'

type AppHeaderProps = {
  title: string
  eyebrow?: string
  onBack?: () => void
  statusSlot?: ReactNode
}

// Simulated CAR header. No authentication, profile or access control (spec).
export function AppHeader({
  title,
  eyebrow = 'Cadastro Ambiental Rural',
  onBack,
  statusSlot,
}: AppHeaderProps) {
  return (
    <header className="relative overflow-hidden bg-forest-900 text-paper-50">
      <ContourLines className="pointer-events-none absolute inset-x-0 bottom-0 h-12 w-full text-earth-500" />
      <div className="relative flex items-center gap-3 px-4 py-3">
        <button
          type="button"
          aria-label="Voltar"
          onClick={onBack}
          disabled={!onBack}
          className="rounded-full p-2 text-paper-50 transition hover:bg-white/10 active:scale-95 disabled:opacity-40 disabled:hover:bg-transparent"
        >
          <svg
            width="20"
            height="20"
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
        <div className="flex flex-1 flex-col leading-tight">
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-earth-300">
            {eyebrow}
          </span>
          <span className="font-display text-lg font-semibold tracking-tight">
            {title}
          </span>
        </div>
        {statusSlot && <div className="shrink-0">{statusSlot}</div>}
      </div>
    </header>
  )
}
