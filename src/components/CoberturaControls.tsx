import type { Step } from '../lib/delimitationDraft'
import { StepPanelShell } from './StepPanelShell'
import { StepStepper } from './StepStepper'

type CoberturaControlsProps = {
  onBack: () => void
  completedSteps: Step[]
  onGoToStep: (step: Step) => void
  onOpenInfo: () => void
}

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="flex items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
    >
      <BackIcon />
      Voltar
    </button>
  )
}

/**
 * The "Cobertura do solo" step — placeholder until the land-cover editor is
 * built. Mobile collapsed-first; desktop shows the full vertical stepper.
 */
export function CoberturaControls({
  onBack,
  completedSteps,
  onGoToStep,
  onOpenInfo,
}: CoberturaControlsProps) {
  return (
    <StepPanelShell
      badge="3 de 3"
      title="Cobertura do solo"
      compactActions={<BackButton onBack={onBack} />}
      onOpenInfo={onOpenInfo}
    >
      <StepStepper
        activeStep="cobertura"
        completed={completedSteps}
        onGoToStep={onGoToStep}
        onOpenInfo={onOpenInfo}
      >
        <div className="flex flex-col gap-4">
          {/* Inline explanation — desktop only; on mobile it lives in the popup. */}
          <p className="hidden text-[13px] leading-relaxed text-ink-600 md:block">
            Aqui você vai marcar como a terra é usada dentro do imóvel (área
            consolidada, vegetação nativa, pousio). Esta etapa está em
            construção.
          </p>
          <p className="text-[13px] leading-relaxed text-ink-600 md:hidden">
            Esta etapa está em construção.
          </p>
          <BackButton onBack={onBack} />
        </div>
      </StepStepper>
    </StepPanelShell>
  )
}

function BackIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  )
}
