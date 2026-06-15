import { ContourLines } from './ContourLines'

// Simulated CAR header. No authentication, profile or access control (spec).
export function AppHeader() {
  return (
    <header className="relative overflow-hidden bg-forest-900 text-paper-50">
      <ContourLines className="pointer-events-none absolute inset-x-0 bottom-0 h-12 w-full text-earth-500" />
      <div className="relative flex items-center gap-3 px-4 py-3">
        <button
          type="button"
          aria-label="Voltar"
          className="rounded-full p-2 text-paper-50 transition hover:bg-white/10 active:scale-95"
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
        <div className="flex flex-col leading-tight">
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-earth-300">
            Cadastro Ambiental Rural
          </span>
          <span className="font-display text-lg font-semibold tracking-tight">
            Área do imóvel
          </span>
        </div>
      </div>
    </header>
  )
}
