import { useState } from 'react'

export type MacroStep =
  | 'identificacao'
  | 'imovel'
  | 'documentacao'
  | 'representante'
  | 'geo'
  | 'alertas'
  | 'resumo'

type StepDef = { id: MacroStep; label: string; short: string }

const STEPS: StepDef[] = [
  { id: 'identificacao', label: 'Identificação', short: 'Ident.' },
  { id: 'imovel', label: 'Imóvel', short: 'Imóvel' },
  { id: 'documentacao', label: 'Documentação', short: 'Doc.' },
  { id: 'representante', label: 'Representante', short: 'Repr.' },
  { id: 'geo', label: 'Geo', short: 'Geo' },
  { id: 'alertas', label: 'Alertas e pendências', short: 'Alertas' },
  { id: 'resumo', label: 'Resumo', short: 'Resumo' },
]

// Only "Geo" has real content in the app — the others are structural placeholders.
const ACTIONABLE: MacroStep = 'geo'

type StepProgressProps = {
  activeStep: MacroStep
  onSelectStep?: (step: MacroStep) => void
}

export function StepProgress({ activeStep, onSelectStep }: StepProgressProps) {
  const [listOpen, setListOpen] = useState(false)
  const activeIndex = STEPS.findIndex((s) => s.id === activeStep)
  const activeDef = STEPS[activeIndex] ?? STEPS[0]

  function handleSelect(step: MacroStep) {
    if (step !== ACTIONABLE) return
    onSelectStep?.(step)
    setListOpen(false)
  }

  return (
    <div className="relative border-b border-paper-100 bg-paper-50">
      {/* ── Mobile ── dots row + active-step chip */}
      <div className="flex items-center gap-3 px-4 py-1.5 sm:hidden">
        <button
          type="button"
          onClick={() => setListOpen((o) => !o)}
          aria-expanded={listOpen}
          aria-haspopup="listbox"
          className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-[12px] font-semibold text-forest-900 transition hover:bg-paper-100/60 active:scale-[0.99]"
        >
          {activeDef.label}
          {' '} - Etapa {activeIndex} de {STEPS.length}
          <svg
            width="10"
            height="10"
            viewBox="0 0 10 10"
            fill="currentColor"
            aria-hidden="true"
            className={`transition-transform ${listOpen ? 'rotate-180' : ''}`}
          >
            <path d="M1 3l4 4 4-4" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
         
        </button> 
      </div>

      {/* ── Mobile dropdown list ── */}
      {listOpen && (
        <>
          {/* backdrop */}
          <button
            type="button"
            aria-label="Fechar"
            className="fixed inset-0 z-40 sm:hidden"
            onClick={() => setListOpen(false)}
          />
          <ul
            role="listbox"
            className="absolute left-0 right-0 top-full z-50 border-b border-paper-100 bg-paper-50 shadow-md sm:hidden"
          >
            {STEPS.map(({ id, label }, index) => {
              const done = index < activeIndex
              const active = id === activeStep
              const actionable = id === ACTIONABLE
              return (
                <li key={id} role="option" aria-selected={active}>
                  <button
                    type="button"
                    disabled={!actionable}
                    onClick={() => handleSelect(id)}
                    className={[
                      'flex w-full min-h-11 items-center gap-3 px-4 py-2.5 text-sm text-left transition',
                      actionable
                        ? 'text-forest-900 hover:bg-paper-100/60 active:scale-[0.99]'
                        : 'text-ink-600 cursor-default',
                    ].join(' ')}
                  >
                    <span
                      className={[
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold',
                        done && 'bg-forest-600 text-paper-50',
                        active && 'bg-forest-700 text-paper-50',
                        !done && !active && 'bg-ink-600/25 text-ink-600',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {done ? '✓' : index + 1}
                    </span>
                    <span className={active ? 'font-semibold' : ''}>{label}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}

      {/* ── Desktop ── dots + connectors + all labels */}
      <ol className="hidden items-end sm:flex px-4 py-1.5">
        {STEPS.map(({ id, label, short }, index) => {
          const done = index < activeIndex
          const active = id === activeStep
          let dotClass: string
          if (done) {
            dotClass = 'h-2 w-2 rounded-full bg-forest-600 shrink-0'
          } else if (active) {
            dotClass =
              'h-2.5 w-2.5 rounded-full bg-forest-700 ring-2 ring-forest-600/30 shrink-0'
          } else {
            dotClass = 'h-2 w-2 rounded-full bg-ink-600/25 shrink-0'
          }
          const connectorDone = 'h-0.5 flex-1 bg-forest-600'
          const connectorPending = 'h-0.5 flex-1 bg-forest-600'
          const labelClass = active
            ? 'font-semibold text-forest-900'
            : 'text-ink-600'
          return (
            <li key={id} className="flex flex-1 flex-col items-center" title={label}>
              <div className="flex w-full items-center">
                {index === 0 ? (
                  <span className="flex-1" />
                ) : (
                  <span className={done ? connectorDone : connectorPending} />
                )}
                <span className={dotClass} />
                {index === STEPS.length - 1 ? (
                  <span className="flex-1" />
                ) : (
                  <span className={done ? connectorDone : connectorPending} />
                )}
              </div>
              <span className={`mt-1 text-[9px] leading-tight ${labelClass}`}>
                {short}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
