import { useState, type ReactNode } from 'react'
import type { UsePerimeter } from '../hooks/usePerimeter'
import type { DelimitationMethod } from '../lib/delimitationDraft'
import type { LatLng } from '../pages/propertyAreaReducer'
import {
  edgeLengths,
  formatArea,
  formatLength,
  perimeterMeters,
  polygonAreaSquareMeters,
} from '../lib/geometry'

type DrawControlsProps = {
  ctl: UsePerimeter
  method: DelimitationMethod | null
  locationCoord: LatLng | null
  onGoToLocation: () => void
  // Walk actions within the boundary screen: start a fresh walk, or — for a
  // walked perimeter — resume it (starting over from zero lives inside the walk
  // screen's "discard" action).
  onStartWalk: () => void
  onContinueWalk: () => void
}

function title(ctl: UsePerimeter): string {
  if (ctl.confirmed) return 'Limite confirmado'
  if (ctl.closed) return 'Perímetro fechado'
  if (ctl.vertices.length === 0) return 'Desenhe o limite'
  return 'Desenhando o limite'
}

function instruction(ctl: UsePerimeter): string {
  if (ctl.confirmed) return 'Limite salvo. Você pode editar se precisar ajustar.'
  if (ctl.closed) return 'Revise os pontos e confirme, ou reabra para editar.'
  if (ctl.vertices.length === 0)
    return 'Toque no mapa para marcar o primeiro canto do terreno.'
  if (ctl.vertices.length < 3)
    return 'Toque para adicionar cantos. Arraste um ponto para ajustar.'
  return 'Continue tocando para adicionar cantos ou feche o perímetro.'
}

function formatCoord([lat, lng]: LatLng): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`
}

function areaSummary(ctl: UsePerimeter): string {
  if (ctl.vertices.length < 3) return `${ctl.vertices.length} pontos`
  return `${ctl.vertices.length} pontos · ${formatArea(polygonAreaSquareMeters(ctl.vertices))}`
}

/**
 * The drawing workspace shell. Desktop: a fixed left sidebar. Mobile: a bottom
 * sheet with three sizes — full (steps + point list), compact (summary + quick
 * actions) and hidden (a floating button so the map is fully visible).
 */
export function DrawControls(props: DrawControlsProps) {
  const { ctl, method, locationCoord, onGoToLocation } = props
  // Mobile sheet: collapsed (thin bar, default) or open (full details). Starts
  // collapsed so the map is dominant and the panel never "opens by itself".
  const [sheetOpen, setSheetOpen] = useState(false)
  // Confirmation for the destructive "discard all points".
  const [confirmingClear, setConfirmingClear] = useState(false)
  const requestClear = () => setConfirmingClear(true)
  // Confirmation for starting a walk that replaces hand-drawn points.
  const [confirmingReplace, setConfirmingReplace] = useState(false)

  // Starting a fresh walk replaces the current geometry: confirm first when
  // there are points to lose, otherwise enter recording directly.
  const requestStartWalk = () =>
    ctl.vertices.length > 0 ? setConfirmingReplace(true) : props.onStartWalk()

  const walkActions: WalkActions = {
    walked: method === 'walk' && ctl.vertices.length > 0,
    onStartWalk: requestStartWalk,
    onContinueWalk: props.onContinueWalk,
  }

  // The active step's tools live inside its own accordion (StepsNav), so the
  // panels just render {steps} — no sibling content dumped below the list.
  const drawingTools = (
    <>
      <Summary ctl={ctl} />
      <PointList ctl={ctl} onRequestClear={requestClear} />
      <Actions ctl={ctl} walk={walkActions} />
    </>
  )

  const steps = (
    <StepsNav
      ctl={ctl}
      locationCoord={locationCoord}
      onGoToLocation={onGoToLocation}
      drawingTools={drawingTools}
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

      {/* Mobile: bottom sheet with two states — collapsed (thin bar) / open
          (full). One labeled button toggles between them; nothing else does. */}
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
            <CompactBar ctl={ctl} />
          )}
        </div>
      </div>

      {confirmingClear && (
        <ClearConfirm
          count={ctl.vertices.length}
          onCancel={() => setConfirmingClear(false)}
          onConfirm={() => {
            ctl.clear()
            setConfirmingClear(false)
          }}
        />
      )}

      {confirmingReplace && (
        <ReplaceWalkConfirm
          count={ctl.vertices.length}
          onCancel={() => setConfirmingReplace(false)}
          onConfirm={() => {
            setConfirmingReplace(false)
            props.onStartWalk()
          }}
        />
      )}
    </>
  )
}

// Walk-related actions surfaced inside the editor, plus whether the current
// perimeter came from a walk (drives which actions show).
type WalkActions = {
  walked: boolean
  onStartWalk: () => void
  onContinueWalk: () => void
}

// The single, labeled control that opens/collapses the sheet. The grabber above
// is purely decorative ("this is a sheet") — only the button below toggles, so
// there is no misleading drag affordance and no accidental tap target.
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

// Mobile compact view: a one-line summary plus the most useful quick actions.
// The summary is plain text (not a tap target) so the sheet can't open by
// accident — only the SheetToggle button opens it. When a vertex is selected
// (tapped on the map), surface "remove point" here too.
function CompactBar({ ctl }: { ctl: UsePerimeter }) {
  const selected = ctl.selectedIndex

  return (
    <div className="flex flex-col gap-2 px-4 pb-4">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm font-semibold text-forest-900">
            {title(ctl)}
          </p>
          <p className="truncate text-[11px] text-ink-600">{areaSummary(ctl)}</p>
        </div>
        {!ctl.confirmed && (
          <>
            <IconButton onClick={ctl.undo} disabled={!ctl.canUndo} label="Desfazer">
              <UndoIcon />
            </IconButton>
            <IconButton onClick={ctl.redo} disabled={!ctl.canRedo} label="Refazer">
              <RedoIcon />
            </IconButton>
          </>
        )}
        {ctl.canClose && (
          <CompactPrimary onClick={ctl.closeRing}>Fechar área</CompactPrimary>
        )}
        {ctl.closed && !ctl.confirmed && (
          <>
            <button
              type="button"
              onClick={ctl.reopenRing}
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-paper-100 px-3 py-2 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
            >
              <ReopenIcon />
              Reabrir
            </button>
            <CompactPrimary onClick={ctl.confirm}>Confirmar</CompactPrimary>
          </>
        )}
        {ctl.confirmed && (
          <CompactPrimary onClick={ctl.edit}>Editar</CompactPrimary>
        )}
      </div>

      {selected !== null && ctl.editable && (
        <button
          type="button"
          onClick={() => ctl.removeVertex(selected)}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 transition hover:bg-red-100 active:scale-[0.99]"
        >
          <TrashIcon />
          Remover ponto {selected + 1}
        </button>
      )}
    </div>
  )
}

// Collapsible list of the two delimitation steps. The active step (2, "Definir
// limites") holds the editing tools inside its own accordion.
function StepsNav({
  ctl,
  locationCoord,
  onGoToLocation,
  drawingTools,
}: {
  ctl: UsePerimeter
  locationCoord: LatLng | null
  onGoToLocation: () => void
  drawingTools: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500">
        Etapas da delimitação
      </span>
      <StepItem
        index={1}
        name="Selecionar local"
        summary={locationCoord ? formatCoord(locationCoord) : 'Região definida'}
        done
        onReturn={onGoToLocation}
      />
      <StepItem
        index={2}
        name="Definir limites"
        summary={instruction(ctl)}
        done={false}
        defaultOpen
      >
        {drawingTools}
      </StepItem>
    </div>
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
          {children && (
            <div className="mt-3 flex flex-col gap-3">{children}</div>
          )}
        </div>
      )}
    </div>
  )
}

function Summary({ ctl }: { ctl: UsePerimeter }) {
  const { vertices, closed } = ctl
  const perimeter = perimeterMeters(vertices, closed)
  const area = polygonAreaSquareMeters(vertices)

  return (
    <div className="grid grid-cols-3 gap-2 rounded-xl bg-forest-600/8 p-3 text-center">
      <Stat label="Pontos" value={String(vertices.length)} />
      <Stat
        label="Perímetro"
        value={vertices.length >= 2 ? formatLength(perimeter) : '—'}
      />
      <Stat label="Área" value={vertices.length >= 3 ? formatArea(area) : '—'} />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate font-display text-sm font-semibold text-forest-900">
        {value}
      </p>
      <p className="text-[11px] text-ink-600">{label}</p>
    </div>
  )
}

function PointList({
  ctl,
  onRequestClear,
}: {
  ctl: UsePerimeter
  onRequestClear: () => void
}) {
  const { vertices, closed, selectedIndex, editable } = ctl
  // Collapsed by default to keep the panel compact; selecting a point on the
  // map reveals the list so its "remove" action is reachable.
  const [open, setOpen] = useState(false)
  const expanded = open || selectedIndex !== null

  if (vertices.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-paper-100 px-3 py-5 text-center text-sm text-ink-600">
        Nenhum ponto ainda. Toque no mapa para começar.
      </p>
    )
  }

  const lengths = edgeLengths(vertices, closed)

  return (
    <div className="flex flex-col gap-1.5">
      {/* Header: toggle (label + count) on the left, discard-all on the right. */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={expanded}
          className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500 transition hover:text-forest-700"
        >
          <span className={`transition ${expanded ? 'rotate-180' : ''}`}>
            <ChevronDownIcon />
          </span>
          Pontos · {vertices.length}
        </button>
        {editable && (
          <button
            type="button"
            onClick={onRequestClear}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-red-700 underline underline-offset-2 transition hover:text-red-800 active:scale-[0.99]"
          >
            <TrashIcon />
            Descartar
          </button>
        )}
      </div>

      {expanded && (
        <ul className="flex flex-col gap-1.5">
          {vertices.map((vertex, i) => {
        const selected = selectedIndex === i
        const edge = lengths[i]
        return (
          <li key={`point-${i}`}>
            <button
              type="button"
              onClick={() => (selected ? ctl.clearSelection() : ctl.select(i))}
              disabled={!editable}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-1.5 text-left transition disabled:cursor-default ${
                selected
                  ? 'border-earth-500 bg-earth-300/30'
                  : 'border-paper-100 hover:bg-paper-100/60'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-paper-50 ${selected ? 'bg-earth-500' : 'bg-forest-700'}`}
              >
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-forest-900">
                  {formatCoord(vertex)}
                </span>
                {edge !== undefined && (
                  <span className="block text-[11px] text-ink-600">
                    {formatLength(edge)} até o próximo
                  </span>
                )}
              </span>
            </button>

            {selected && editable && (
              <button
                type="button"
                onClick={() => ctl.removeVertex(i)}
                className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 transition hover:bg-red-100 active:scale-[0.99]"
              >
                <TrashIcon />
                Remover ponto
              </button>
            )}
          </li>
        )
          })}
        </ul>
      )}
    </div>
  )
}

function Actions({
  ctl,
  walk,
}: {
  ctl: UsePerimeter
  walk: WalkActions
}) {
  const editable = !ctl.confirmed
  const started = ctl.vertices.length > 0

  // Empty editor: drawing is the expected path, so walk is just a quiet "ou…"
  // link — nothing competing with tapping the map.
  if (editable && !started) {
    return (
      <p className="flex flex-wrap items-center justify-center gap-1 pt-0.5 text-[13px] text-ink-600">
        Ou
        <LinkAction onClick={walk.onStartWalk}>
          <WalkIcon />
          caminhar pelo limite
        </LinkAction>
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Section 1 — the main action: close → confirm, always present, only
          enabling/disabling as the ring closes. */}
      {editable && (
        <div className="flex flex-col gap-2">
          <PrimaryButton onClick={ctl.closeRing} disabled={!ctl.canClose}>
            Fechar perímetro
          </PrimaryButton>
          <PrimaryButton onClick={ctl.confirm} disabled={!ctl.closed}>
            Confirmar perímetro
          </PrimaryButton>
        </div>
      )}

      {ctl.confirmed && (
        <SecondaryButton onClick={ctl.edit}>Editar limite</SecondaryButton>
      )}

      {/* Section 2 — editing tools: undo/redo + reopen, on one row. */}
      {editable && (
        <div className="flex gap-2 border-t border-paper-100 pt-3">
          <IconButton onClick={ctl.undo} disabled={!ctl.canUndo} label="Desfazer">
            <UndoIcon />
          </IconButton>
          <IconButton onClick={ctl.redo} disabled={!ctl.canRedo} label="Refazer">
            <RedoIcon />
          </IconButton>
          <button
            type="button"
            onClick={ctl.reopenRing}
            disabled={!ctl.closed}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-3 py-2 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:active:scale-100"
          >
            Reabrir para editar
          </button>
        </div>
      )}

      {/* Section 3 — alternatives, as compact links. (Discarding the points
          now lives in the point-list header.) */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-paper-100 pt-3 text-[13px] text-ink-600">
        {walk.walked ? (
          <LinkAction onClick={walk.onContinueWalk}>
            <WalkIcon />
            Retomar caminhada
          </LinkAction>
        ) : (
          <span className="inline-flex flex-wrap items-center gap-1">
            Ou
            <LinkAction onClick={walk.onStartWalk}>
              <WalkIcon />
              caminhar pelo limite
            </LinkAction>
          </span>
        )}
      </div>
    </div>
  )
}

// A compact text-link action — keeps secondary actions from reading as a wall
// of buttons.
function LinkAction({
  onClick,
  tone = 'forest',
  children,
}: {
  onClick: () => void
  tone?: 'forest' | 'red'
  children: ReactNode
}) {
  const color =
    tone === 'red'
      ? 'text-red-700 hover:text-red-800'
      : 'text-forest-700 hover:text-forest-800'
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 font-medium underline underline-offset-2 transition active:scale-[0.99] ${color}`}
    >
      {children}
    </button>
  )
}

// Starting a walk over hand-drawn points replaces them — confirm first.
function ReplaceWalkConfirm({
  count,
  onCancel,
  onConfirm,
}: {
  count: number
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-1100 flex items-center justify-center bg-forest-900/50 p-5">
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <h3 className="font-display text-lg font-semibold text-forest-900">
          Caminhar pelo limite?
        </h3>
        <p className="mt-2 text-sm text-ink-600">
          A caminhada gera um novo perímetro e substitui os {count} pontos atuais.
          Esta ação não pode ser desfeita.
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
            Caminhar
          </button>
        </div>
      </div>
    </div>
  )
}

function ClearConfirm({
  count,
  onCancel,
  onConfirm,
}: {
  count: number
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <div className="pointer-events-auto absolute inset-0 z-1100 flex items-center justify-center bg-forest-900/50 p-5">
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <h3 className="font-display text-lg font-semibold text-forest-900">
          Descartar todos os pontos?
        </h3>
        <p className="mt-2 text-sm text-ink-600">
          Os {count} pontos do perímetro serão removidos. Você ainda pode
          desfazer logo depois.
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
  disabled = false,
  children,
}: {
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full rounded-xl bg-forest-700 px-4 py-3 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-forest-700 disabled:active:scale-100"
    >
      {children}
    </button>
  )
}

function CompactPrimary({
  onClick,
  children,
}: {
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="shrink-0 rounded-xl bg-forest-700 px-3 py-2 text-sm font-medium text-paper-50 transition hover:bg-forest-800 active:scale-[0.99]"
    >
      {children}
    </button>
  )
}

function SecondaryButton({
  onClick,
  children,
  className = '',
}: {
  onClick: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border border-paper-100 px-3 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99] ${className}`}
    >
      {children}
    </button>
  )
}


function IconButton({
  onClick,
  disabled,
  label,
  children,
}: {
  onClick: () => void
  disabled: boolean
  label: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-paper-100 text-forest-700 transition hover:bg-paper-100/60 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  )
}

function UndoIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h11a5 5 0 0 1 0 10h-1" />
    </svg>
  )
}

function RedoIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m15 14 5-5-5-5" />
      <path d="M20 9H9a5 5 0 0 0 0 10h1" />
    </svg>
  )
}

function ReopenIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 9.9-1" />
    </svg>
  )
}

function WalkIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="13" cy="4" r="1" />
      <path d="m9 20 3-6-2-4 4 2 2 3" />
      <path d="m6 14 2-1 2-4" />
      <path d="m14 9 3 1 2-1" />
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
