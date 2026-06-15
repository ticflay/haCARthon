// Visual-only progress of the CAR flow. The active step is "Área do imóvel".
const STEPS = [
  'Dados do cadastrante',
  'Dados do imóvel',
  'Área do imóvel',
  'Cobertura do solo',
  'Áreas protegidas',
  'Revisão',
] as const

const ACTIVE_INDEX = 2 // "Área do imóvel"

function connectorClass(filled: boolean, hidden: boolean): string {
  if (hidden) return 'opacity-0'
  return filled ? 'bg-forest-600' : 'bg-paper-100'
}

export function StepProgress() {
  return (
    <div className="border-b border-paper-100 bg-paper-50 px-4 py-3">
      {/* Compact pill (mobile) */}
      <p className="mb-2 font-display text-sm font-semibold text-forest-900 sm:hidden">
        Etapa {ACTIVE_INDEX + 1}
        <span className="text-ink-600"> / {STEPS.length}</span>
        <span className="text-ink-600"> · {STEPS[ACTIVE_INDEX]}</span>
      </p>

      <ol className="flex items-start">
        {STEPS.map((label, index) => {
          const done = index < ACTIVE_INDEX
          const active = index === ACTIVE_INDEX
          return (
            <li
              key={label}
              className="flex flex-1 flex-col items-center text-center"
            >
              <div className="flex w-full items-center">
                {/* left connector */}
                <span
                  className={`h-0.5 flex-1 ${connectorClass(done || active, index === 0)}`}
                />
                <span
                  className={[
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-display text-xs font-semibold transition',
                    done && 'bg-forest-600 text-paper-50',
                    active &&
                      'bg-forest-700 text-paper-50 ring-4 ring-forest-600/25',
                    !done && !active && 'bg-paper-100 text-ink-600',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {done ? '✓' : index + 1}
                </span>
                {/* right connector */}
                <span
                  className={`h-0.5 flex-1 ${connectorClass(done, index === STEPS.length - 1)}`}
                />
              </div>
              <span
                className={`mt-1.5 hidden text-[10px] leading-tight sm:block ${active ? 'font-semibold text-forest-900' : 'text-ink-600'}`}
              >
                {label}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
