import type { ReactNode } from 'react'
import type { Step } from '../lib/delimitationDraft'

// The boundary-screen steps, in order. Names are user-facing (pt-BR).
const STEPS: { id: Step; name: string }[] = [
  { id: 'limite', name: 'Limite do imóvel' },
  { id: 'sede', name: 'Sede do imóvel' },
  { id: 'cobertura', name: 'Cobertura do solo' },
]

type StepStepperProps = {
  activeStep: Step
  // Steps already valid/concluded (drives the ✓ and forward navigation gate).
  completed: Step[]
  onGoToStep: (step: Step) => void
  // Opens the "what is this step" explanation (shown as a small ? on the active
  // row). Optional — omit to hide the button.
  onOpenInfo?: () => void
  // The active step's controls.
  children: ReactNode
}

/**
 * A vertical stepper: every step stays visible. Past steps collapse to a row
 * (✓, clickable to go back), the active step expands to show its controls, and
 * upcoming steps show muted/locked until their gates pass.
 */
export function StepStepper({
  activeStep,
  completed,
  onGoToStep,
  onOpenInfo,
  children,
}: StepStepperProps) {
  const activeIndex = STEPS.findIndex((s) => s.id === activeStep)
  const isDone = (id: Step) => completed.includes(id)

  // Reachable: any earlier step (go back), or a later step whose every
  // predecessor is done (so forward jumps still respect the gates).
  function reachable(index: number): boolean {
    if (index === activeIndex) return false
    if (index < activeIndex) return true
    return STEPS.slice(0, index).every((s) => isDone(s.id))
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500">
        Etapas
      </span>
      {STEPS.map((step, index) => {
        if (index === activeIndex) {
          return (
            <div
              key={step.id}
              className="overflow-hidden rounded-xl border border-forest-600/40"
            >
              <div className="flex items-center gap-2.5 bg-forest-600/8 px-3 py-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-forest-700 text-[11px] font-semibold text-paper-50">
                  {index + 1}
                </span>
                <span className="flex-1 text-sm font-semibold text-forest-900">
                  {step.name}
                </span>
                {onOpenInfo && <InfoButton onClick={onOpenInfo} />}
                <span className="text-[11px] text-ink-600">
                  Etapa {index + 1} de {STEPS.length}
                </span>
              </div>
              <div className="border-t border-paper-100 px-3 py-3">{children}</div>
            </div>
          )
        }

        const done = isDone(step.id)
        const canClick = reachable(index)
        return (
          <button
            key={step.id}
            type="button"
            disabled={!canClick}
            onClick={() => onGoToStep(step.id)}
            className={`flex w-full items-center gap-2.5 rounded-xl border border-paper-100 px-3 py-2 text-left transition ${canClick ? 'hover:bg-paper-100/50 active:scale-[0.99]' : 'cursor-default opacity-50'}`}
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${done ? 'bg-forest-600/15 text-forest-700' : 'bg-paper-100 text-ink-600'}`}
            >
              {done ? <CheckIcon /> : index + 1}
            </span>
            <span className="flex-1 text-sm font-medium text-forest-900">
              {step.name}
            </span>
            {canClick && (
              <span className="text-ink-600">
                <ChevronRightIcon />
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

// Small "i" that opens the step's explanation. Mobile only — on desktop the
// explanation stays inline in the sidebar (so the "i" is hidden at md+).
function InfoButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="O que é esta etapa?"
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-forest-600/30 font-serif text-[13px] font-semibold italic text-forest-700 transition hover:bg-forest-600/10 active:scale-95 md:hidden"
    >
      i
    </button>
  )
}

function CheckIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

function ChevronRightIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m9 18 6-6-6-6" />
    </svg>
  )
}
