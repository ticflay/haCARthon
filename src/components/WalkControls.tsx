import { useState, type ReactNode } from 'react'
import type { UseWalkTracking } from '../hooks/useWalkTracking'
import { formatLength } from '../lib/geometry'

type WalkControlsProps = {
  ctl: UseWalkTracking
  stepName?: string
  targetName?: string
  finishResultName?: string
  idleTitle?: string
  drawLinkLabel?: string
  // Called when the user confirms finishing — the page converts the track into
  // an editable perimeter.
  onFinish: () => void
  // Called when the user confirms discarding the recorded path (start over).
  onDiscard: () => void
  // Leave the walk sub-mode for the manual editor (offered from the idle screen,
  // where there are no recorded points to lose).
  onExit: () => void
}

// Above this accuracy (meters) the fix is still recorded, but the user is warned
// that precision is low and they can adjust the points on the map afterwards.
const LOW_ACCURACY_M = 30

type Signal = { label: string; tone: string; dot: string }

// Maps GPS state to a human label + color. Never alarming/red — points record
// across the whole range; the label just conveys precision.
function signalFor(accuracy: number | null, noSignal: boolean): Signal {
  if (noSignal)
    return { label: 'Sem sinal — procurando…', tone: 'text-earth-600', dot: 'bg-earth-500' }
  if (accuracy === null)
    return { label: 'Procurando GPS…', tone: 'text-ink-600', dot: 'bg-ink-300' }
  if (accuracy <= 15)
    return { label: 'Sinal bom', tone: 'text-forest-700', dot: 'bg-forest-600' }
  if (accuracy <= LOW_ACCURACY_M)
    return {
      label: `Sinal médio (±${Math.round(accuracy)} m)`,
      tone: 'text-earth-600',
      dot: 'bg-earth-500',
    }
  return {
    label: `Precisão baixa (±${Math.round(accuracy)} m)`,
    tone: 'text-earth-600',
    dot: 'bg-earth-500',
  }
}

/**
 * The walking workspace shell (US 08). Desktop: a fixed left sidebar. Mobile: a
 * bottom sheet that collapses to a thin status bar so the map stays dominant.
 * Recording controls (start / pause / resume / finish) live in step 3.
 */
export function WalkControls(props: WalkControlsProps) {
  const { ctl } = props
  const [sheetOpen, setSheetOpen] = useState(false)
  const [confirmingFinish, setConfirmingFinish] = useState(false)
  const [confirmingDiscard, setConfirmingDiscard] = useState(false)

  const steps = (
    <StepsNav
      {...props}
      onRequestFinish={() => setConfirmingFinish(true)}
      onRequestDiscard={() => setConfirmingDiscard(true)}
    />
  )

  return (
    <>
      {/* Desktop: fixed left sidebar over the persistent map. */}
      <aside className="pointer-events-auto absolute bottom-0 left-0 top-0 z-1000 hidden w-80 flex-col bg-paper-50 shadow-2xl shadow-forest-900/20 md:flex">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
          {steps}
        </div>
      </aside>

      {/* Mobile: bottom sheet — collapsed (thin bar) / open (full). */}
      <div className="pointer-events-none absolute inset-0 z-1000 flex items-end md:hidden">
        <div
          className={`pointer-events-auto flex w-full flex-col bg-paper-50 shadow-2xl shadow-forest-900/25 animate-sheet-in ${sheetOpen ? 'h-full rounded-none' : 'rounded-t-2xl'}`}
        >
          <SheetToggle open={sheetOpen} onToggle={() => setSheetOpen((v) => !v)} />
          {sheetOpen ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4">
              {steps}
            </div>
          ) : (
            <CompactBar
              ctl={ctl}
              idleTitle={props.idleTitle}
              onRequestFinish={() => setConfirmingFinish(true)}
            />
          )}
        </div>
      </div>

      {confirmingFinish && (
        <FinishConfirm
          distance={formatLength(ctl.distanceMeters)}
          targetName={props.finishResultName ?? 'um perímetro'}
          onCancel={() => setConfirmingFinish(false)}
          onConfirm={() => {
            setConfirmingFinish(false)
            props.onFinish()
          }}
        />
      )}

      {confirmingDiscard && (
        <DiscardConfirm
          onCancel={() => setConfirmingDiscard(false)}
          onConfirm={() => {
            setConfirmingDiscard(false)
            props.onDiscard()
          }}
        />
      )}
    </>
  )
}

function SheetToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <div className="flex shrink-0 flex-col items-center pt-2">
      <span className="h-1.5 w-10 rounded-full bg-paper-100" aria-hidden="true" />
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={open ? 'Recolher painel' : 'Abrir detalhes'}
        className="mt-1 flex w-full items-center justify-center gap-1.5 py-3 text-sm font-medium text-forest-700 transition hover:bg-paper-100/50 active:scale-[0.99]"
      >
        {open ? <ChevronDownIcon /> : <ChevronUpIcon />}
        {open ? 'Recolher' : 'Detalhes'}
      </button>
    </div>
  )
}

// Mobile compact view: live status plus the primary action for the current
// recording state. Plain text summary so the sheet can't open by accident.
function CompactBar({
  ctl,
  idleTitle,
  onRequestFinish,
}: {
  ctl: UseWalkTracking
  idleTitle?: string
  onRequestFinish: () => void
}) {
  return (
    <div className="flex items-center gap-2 px-4 pb-4">
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-sm font-semibold text-forest-900">
          {statusTitle(ctl.status, idleTitle)}
        </p>
        <p className="truncate text-[11px] text-ink-600">
          {formatLength(ctl.distanceMeters)} percorridos
        </p>
      </div>
      <WalkActions ctl={ctl} onRequestFinish={onRequestFinish} compact />
    </div>
  )
}

function statusTitle(
  status: UseWalkTracking['status'],
  idleTitle = 'Caminhe pelo limite',
): string {
  if (status === 'recording') return 'Gravando o percurso'
  if (status === 'paused') return 'Percurso pausado'
  return idleTitle
}

// Delimitation steps. Selecting a location isn't a step (it's a map helper), so
// the list starts at "Definir limites"; the accordion + numbering remain for
// future steps.
function StepsNav({
  ctl,
  stepName,
  targetName,
  idleTitle,
  drawLinkLabel,
  onExit,
  onRequestFinish,
  onRequestDiscard,
}: WalkControlsProps & {
  onRequestFinish: () => void
  onRequestDiscard: () => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500">
        Etapas da delimitação
      </span>
      <StepItem
        index={1}
        name={stepName ?? 'Definir limites do imóvel'}
        summary={statusTitle(ctl.status, idleTitle)}
        done={false}
        defaultOpen
      >
        <WalkPanel
          ctl={ctl}
          targetName={targetName}
          drawLinkLabel={drawLinkLabel}
          onRequestFinish={onRequestFinish}
          onRequestDiscard={onRequestDiscard}
          onExit={onExit}
        />
      </StepItem>
    </div>
  )
}

// The full walking panel: instructions, the signal-loss banner, live metrics and
// the recording controls for the current state.
function WalkPanel({
  ctl,
  targetName = 'a divisa do imóvel',
  drawLinkLabel = 'desenhar no mapa',
  onRequestFinish,
  onRequestDiscard,
  onExit,
}: {
  ctl: UseWalkTracking
  targetName?: string
  drawLinkLabel?: string
  onRequestFinish: () => void
  onRequestDiscard: () => void
  onExit: () => void
}) {
  const idle = ctl.status === 'idle'
  const lowAccuracy = ctl.lastAccuracy !== null && ctl.lastAccuracy > LOW_ACCURACY_M

  return (
    <>
      {ctl.noSignal ? (
        <NoSignalBanner />
      ) : (
        // Only once recording has begun — no point warning about precision
        // before the user has started caminhando.
        !idle && lowAccuracy && <LowAccuracyBanner accuracy={ctl.lastAccuracy ?? 0} />
      )}

      <p className="text-[13px] text-ink-600">
        {idle
          ? `Toque em "Iniciar caminhada" e percorra ${targetName} com o celular em mãos. Todo o trajeto é gravado enquanto você caminha.`
          : 'Continue caminhando até dar a volta completa e toque em "Finalizar". Mantenha a tela ligada para maior precisão.'}
      </p>

      {!idle && <Metrics ctl={ctl} />}

      <WalkActions ctl={ctl} onRequestFinish={onRequestFinish} />

      {/* Start over: only meaningful once something has been recorded. */}
      {ctl.path.length > 0 && (
        <button
          type="button"
          onClick={onRequestDiscard}
          className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-red-700 transition hover:bg-red-50 active:scale-[0.99]"
        >
          <TrashIcon />
          Descartar percurso e recomeçar
        </button>
      )}

      {/* Escape hatch to the manual editor — while nothing has been recorded
          yet (nothing to lose). Mirrors the editor's quiet "ou…" link. */}
      {ctl.path.length === 0 && (
        <p className="flex flex-wrap items-center justify-center gap-1 pt-0.5 text-[13px] text-ink-600">
          Ou
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 font-medium text-forest-700 underline underline-offset-2 transition hover:text-forest-800"
          >
            <DrawIcon />
            {drawLinkLabel}
          </button>
        </p>
      )}
    </>
  )
}

function Metrics({ ctl }: { ctl: UseWalkTracking }) {
  const signal = signalFor(ctl.lastAccuracy, ctl.noSignal)

  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-xl bg-forest-600/8 p-3 text-center">
        <Stat
          label="Distância percorrida"
          value={formatLength(ctl.distanceMeters)}
        />
      </div>
      <div className={`flex items-center gap-2 px-1 text-[12px] font-medium ${signal.tone}`}>
        <span className={`h-2 w-2 rounded-full ${signal.dot}`} aria-hidden="true" />
        {signal.label}
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="font-display text-sm font-semibold text-forest-900">{value}</p>
      <p className="text-[11px] text-ink-600">{label}</p>
    </div>
  )
}

// The state-specific recording controls, shared by the full panel and the
// mobile compact bar (compact renders icon-tight primary actions only).
function WalkActions({
  ctl,
  onRequestFinish,
  compact = false,
}: {
  ctl: UseWalkTracking
  onRequestFinish: () => void
  compact?: boolean
}) {
  if (ctl.status === 'idle') {
    return (
      <PrimaryButton onClick={ctl.start} compact={compact}>
        <PlayIcon />
        Iniciar caminhada
      </PrimaryButton>
    )
  }

  const finishHint = !ctl.canFinish ? 'Caminhe um pouco para registrar o trajeto' : undefined

  return (
    <div className={compact ? 'flex shrink-0 items-center gap-2' : 'flex flex-col gap-2'}>
      {ctl.status === 'recording' ? (
        <SecondaryButton onClick={ctl.pause} compact={compact}>
          <PauseIcon />
          Pausar
        </SecondaryButton>
      ) : (
        <PrimaryButton onClick={ctl.resume} compact={compact}>
          <PlayIcon />
          Continuar
        </PrimaryButton>
      )}
      <FinishButton
        onClick={onRequestFinish}
        disabled={!ctl.canFinish}
        hint={finishHint}
        compact={compact}
      />
    </div>
  )
}

function FinishButton({
  onClick,
  disabled,
  hint,
  compact,
}: {
  onClick: () => void
  disabled: boolean
  hint?: string
  compact: boolean
}) {
  const button = (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center justify-center gap-1.5 rounded-xl bg-forest-700 font-medium text-paper-50 transition hover:bg-forest-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 ${compact ? 'shrink-0 px-3 py-2 text-sm' : 'w-full px-4 py-3'}`}
    >
      <FlagIcon />
      {compact ? 'Finalizar' : 'Finalizar percurso'}
    </button>
  )
  if (compact || !hint) return button
  return (
    <div className="flex flex-col gap-1">
      {button}
      <p className="text-center text-[11px] text-ink-600">{hint}</p>
    </div>
  )
}

function NoSignalBanner() {
  return (
    <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] text-amber-800">
      <span className="mt-0.5 shrink-0"><InfoIcon /></span>
      <span>
        <strong className="font-semibold">Ainda sem sinal de GPS.</strong> A
        gravação continua e seguimos procurando — mantenha o app aberto, de
        preferência em área aberta.
      </span>
    </div>
  )
}

function LowAccuracyBanner({ accuracy }: { accuracy: number }) {
  return (
    <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] text-amber-800">
      <span className="mt-0.5 shrink-0"><InfoIcon /></span>
      <span>
        <strong className="font-semibold">Precisão do GPS baixa (±{Math.round(accuracy)} m).</strong>{' '}
        A gravação pode continuar normalmente; os pontos poderão ser ajustados
        no mapa posteriormente.
      </span>
    </div>
  )
}

function FinishConfirm({
  distance,
  targetName,
  onCancel,
  onConfirm,
}: {
  distance: string
  targetName: string
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-1100 flex items-center justify-center bg-forest-900/50 p-5">
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <h3 className="font-display text-lg font-semibold text-forest-900">
          Finalizar percurso?
        </h3>
        <p className="mt-2 text-sm text-ink-600">
          O trajeto de {distance} será fechado e transformado em {targetName} com
          os pontos necessários. Você poderá revisar e ajustar depois.
        </p>
        <div className="mt-4 flex gap-2">
          <SecondaryButton onClick={onCancel} className="flex-1">
            Cancelar
          </SecondaryButton>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 rounded-xl bg-forest-700 px-4 py-3 font-medium text-paper-50 transition hover:bg-forest-800 active:scale-[0.99]"
          >
            Finalizar
          </button>
        </div>
      </div>
    </div>
  )
}

function DiscardConfirm({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-1100 flex items-center justify-center bg-forest-900/50 p-5">
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <h3 className="font-display text-lg font-semibold text-forest-900">
          Descartar o percurso?
        </h3>
        <p className="mt-2 text-sm text-ink-600">
          O trajeto já gravado será apagado e a caminhada recomeça do zero. Esta
          ação não pode ser desfeita.
        </p>
        <div className="mt-4 flex gap-2">
          <SecondaryButton onClick={onCancel} className="flex-1">
            Cancelar
          </SecondaryButton>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 rounded-xl bg-red-700 px-4 py-3 font-medium text-paper-50 transition hover:bg-red-800 active:scale-[0.99]"
          >
            Descartar
          </button>
        </div>
      </div>
    </div>
  )
}

function PrimaryButton({
  onClick,
  children,
  compact = false,
}: {
  onClick: () => void
  children: ReactNode
  compact?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-center gap-1.5 rounded-xl bg-forest-700 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99] ${compact ? 'shrink-0 px-3 py-2 text-sm' : 'w-full px-4 py-3'}`}
    >
      {children}
    </button>
  )
}

function SecondaryButton({
  onClick,
  children,
  className = '',
  compact = false,
}: {
  onClick: () => void
  children: ReactNode
  className?: string
  compact?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-center gap-1.5 rounded-xl border border-paper-100 font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99] ${compact ? 'shrink-0 px-3 py-2 text-sm' : 'px-4 py-2.5 text-sm'} ${className}`}
    >
      {children}
    </button>
  )
}

function PlayIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6 4.5v15l13-7.5z" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  )
}

function DrawIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  )
}

function FlagIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V4s-1 1-4 1-5-2-8-2-4 1-4 1z" />
      <line x1="4" y1="22" x2="4" y2="15" />
    </svg>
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

function InfoIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  )
}

function ChevronDownIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

function ChevronUpIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m18 15-6-6-6 6" />
    </svg>
  )
}

function StepItem({
  index,
  name,
  summary,
  done,
  defaultOpen = false,
  onReturn,
  children,
}: {
  index: number
  name: string
  summary: string
  done: boolean
  defaultOpen?: boolean
  onReturn?: () => void
  children?: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <div className="overflow-hidden rounded-xl border border-paper-100">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition hover:bg-paper-100/50"
      >
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${done ? 'bg-forest-600/15 text-forest-700' : 'bg-forest-700 text-paper-50'}`}
        >
          {done ? <SmallCheckIcon /> : index}
        </span>
        <span className="flex-1 text-sm font-medium text-forest-900">{name}</span>
        <span className={`text-ink-600 transition ${open ? 'rotate-180' : ''}`}>
          <ChevronDownIcon />
        </span>
      </button>
      {open && (
        <div className="border-t border-paper-100 px-3 py-2">
          <p className="text-[13px] text-ink-600">{summary}</p>
          {done && onReturn && (
            <button
              type="button"
              onClick={onReturn}
              className="mt-2 flex items-center gap-1.5 text-sm font-medium text-forest-700 transition hover:text-forest-800"
            >
              <BackIcon />
              Voltar para esta etapa
            </button>
          )}
          {children && <div className="mt-3 flex flex-col gap-3">{children}</div>}
        </div>
      )}
    </div>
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

function SmallCheckIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}
