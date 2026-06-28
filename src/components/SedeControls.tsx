import type { LatLng } from '../pages/propertyAreaReducer'
import type { Step } from '../lib/delimitationDraft'
import { StepPanelShell } from './StepPanelShell'
import { StepStepper } from './StepStepper'
import { ShapefileActions } from './ShapefileActions'

type SedeControlsProps = {
  homestead: LatLng | null
  onRemove: () => void
  // Step navigation within the boundary screen.
  onBack: () => void
  onAdvance: () => void
  // Whether advancing is allowed (homestead is mandatory).
  canAdvance: boolean
  // Stepper + info-popup wiring.
  completedSteps: Step[]
  onGoToStep: (step: Step) => void
  onOpenInfo: () => void
  // Fills the homestead with sample data from an imported shapefile (demo).
  onImportShapefile: () => void
}

function formatCoord([lat, lng]: LatLng): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`
}

// Back / Advance, shared by the compact bar and the expanded body.
function StepNav({
  onBack,
  onAdvance,
  canAdvance,
}: {
  onBack: () => void
  onAdvance: () => void
  canAdvance: boolean
}) {
  return (
    <div className="flex gap-2">
      {/* Desktop goes back via the stepper above; the button stays mobile-only. */}
      <button
        type="button"
        onClick={onBack}
        className="flex items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99] md:hidden"
      >
        <BackIcon />
        Voltar
      </button>
      <button
        type="button"
        onClick={onAdvance}
        disabled={!canAdvance}
        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-forest-700 px-4 py-2.5 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-forest-700 disabled:active:scale-100"
      >
        Avançar
      </button>
    </div>
  )
}

// The full body, shown in the desktop sidebar and the expanded mobile sheet.
function SedeBody({
  homestead,
  onRemove,
  onBack,
  onAdvance,
  canAdvance,
  onImportShapefile,
}: Omit<SedeControlsProps, 'completedSteps' | 'onGoToStep' | 'onOpenInfo'>) {
  return (
    <div className="flex flex-col gap-4">
      {/* Inline explanation — desktop only; on mobile it lives in the "i" popup. */}
      <p className="hidden text-[13px] leading-relaxed text-ink-600 md:block">
        A sede é o ponto principal do imóvel: a casa, o galpão ou a entrada da
        propriedade. Toque no mapa, dentro do limite, para marcar onde fica.
      </p>

      {homestead ? (
        <div className="flex items-center gap-3 rounded-xl bg-forest-600/8 p-3">
          <HomeBadge />
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-semibold text-forest-900">
              Sede marcada
            </p>
            <p className="truncate text-[12px] text-ink-600">
              {formatCoord(homestead)}
            </p>
          </div>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-paper-100 px-3 py-5 text-center text-sm text-ink-600">
          Toque no mapa para marcar a sede.
        </p>
      )}

      {homestead && (
        <button
          type="button"
          onClick={onRemove}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 transition hover:bg-red-100 active:scale-[0.99]"
        >
          <TrashIcon />
          Remover sede
        </button>
      )}

      <div className="border-t border-paper-100 pt-3">
        <StepNav onBack={onBack} onAdvance={onAdvance} canAdvance={canAdvance} />
        {!canAdvance && (
          <p className="mt-2 text-center text-[12px] text-ink-600">
            Marque a sede para avançar.
          </p>
        )}
      </div>

      <ShapefileActions
        layer="sede"
        onImport={onImportShapefile}
        canExport={homestead !== null}
      />
    </div>
  )
}

/**
 * The "Sede do imóvel" step panel. Mobile: collapsed-first with Back/Advance as
 * the focus and a "?" for the explanation. Desktop: the full vertical stepper.
 */
export function SedeControls({
  completedSteps,
  onGoToStep,
  onOpenInfo,
  ...body
}: SedeControlsProps) {
  const compactActions = (
    <div className="flex flex-col gap-2">
      {!body.homestead && (
        <p className="text-center text-[12px] text-ink-600">
          Toque no mapa para marcar a sede.
        </p>
      )}
      <StepNav
        onBack={body.onBack}
        onAdvance={body.onAdvance}
        canAdvance={body.canAdvance}
      />
    </div>
  )

  return (
    <StepPanelShell
      badge="2 de 3"
      title="Sede do imóvel"
      compactActions={compactActions}
      onOpenInfo={onOpenInfo}
    >
      <StepStepper
        activeStep="sede"
        completed={completedSteps}
        onGoToStep={onGoToStep}
        onOpenInfo={onOpenInfo}
      >
        <SedeBody {...body} />
      </StepStepper>
    </StepPanelShell>
  )
}

function HomeBadge() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-earth-500 text-paper-50">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 10.5 12 4l9 6.5" />
        <path d="M5 9.5V20h14V9.5" />
        <path d="M10 20v-5h4v5" />
      </svg>
    </span>
  )
}

function TrashIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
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
