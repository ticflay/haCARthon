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
  onGoToMethod: () => void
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

function methodLabel(method: DelimitationMethod | null): string {
  if (method === 'draw') return 'Desenhar no mapa'
  if (method === 'walk') return 'Caminhar pelo limite'
  return 'Não definido'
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
  const { ctl, method, locationCoord, onGoToLocation, onGoToMethod } = props
  // Mobile sheet sizing.
  const [mobileFull, setMobileFull] = useState(false)
  const [mobileHidden, setMobileHidden] = useState(false)
  // Confirmation for the destructive "discard all points".
  const [confirmingClear, setConfirmingClear] = useState(false)
  const requestClear = () => setConfirmingClear(true)

  const steps = (
    <StepsNav
      ctl={ctl}
      method={method}
      locationCoord={locationCoord}
      onGoToLocation={onGoToLocation}
      onGoToMethod={onGoToMethod}
    />
  )

  return (
    <>
      {/* Desktop: fixed left sidebar over the persistent map. */}
      <aside className="pointer-events-auto absolute bottom-0 left-0 top-0 z-1000 hidden w-80 flex-col bg-paper-50 shadow-2xl shadow-forest-900/20 md:flex">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
          {steps}
          <Summary ctl={ctl} />
          <PointList ctl={ctl} />
          <Actions ctl={ctl} onRequestClear={requestClear} />
        </div>
      </aside>

      {/* Mobile: bottom sheet (hidden / compact / full). */}
      {mobileHidden ? (
        <button
          type="button"
          onClick={() => setMobileHidden(false)}
          className="pointer-events-auto absolute bottom-4 left-1/2 z-1000 flex -translate-x-1/2 items-center gap-2 rounded-full bg-forest-700 py-2.5 pl-4 pr-3 text-sm font-medium text-paper-50 shadow-xl shadow-forest-900/30 animate-sheet-in md:hidden"
        >
          {areaSummary(ctl)}
          <ChevronUpIcon />
        </button>
      ) : (
        <div className="pointer-events-none absolute inset-0 z-1000 flex items-end md:hidden">
          <div
            className={`pointer-events-auto flex w-full flex-col bg-paper-50 shadow-2xl shadow-forest-900/25 animate-sheet-in ${mobileFull ? 'h-full rounded-none' : 'rounded-t-2xl'}`}
          >
            <SheetHandle
              full={mobileFull}
              onToggle={() => setMobileFull((v) => !v)}
              onHide={() => {
                setMobileHidden(true)
                setMobileFull(false)
              }}
            />
            {mobileFull ? (
              <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4">
                {steps}
                <Summary ctl={ctl} />
                <PointList ctl={ctl} />
                <Actions ctl={ctl} onRequestClear={requestClear} />
              </div>
            ) : (
              <CompactBar ctl={ctl} onExpand={() => setMobileFull(true)} />
            )}
          </div>
        </div>
      )}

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
    </>
  )
}

function SheetHandle({
  full,
  onToggle,
  onHide,
}: {
  full: boolean
  onToggle: () => void
  onHide: () => void
}) {
  return (
    <div className="relative flex shrink-0 items-center justify-center pt-2">
      {/* Center: grabber + a chevron that points the way it expands. */}
      <button
        type="button"
        onClick={onToggle}
        aria-label={full ? 'Recolher para compacto' : 'Abrir em tela cheia'}
        aria-expanded={full}
        className="flex flex-1 flex-col items-center gap-0.5 py-1 text-ink-600"
      >
        <span className="h-1.5 w-10 rounded-full bg-paper-100" />
        {full ? <ChevronDownIcon /> : <ChevronUpIcon />}
      </button>
      {/* Right: minimize to the floating button (distinct from collapse). */}
      <button
        type="button"
        onClick={onHide}
        aria-label="Minimizar painel"
        className="absolute right-2 top-2 rounded-full p-1.5 text-ink-600 transition hover:bg-paper-100 active:scale-95"
      >
        <MinimizeIcon />
      </button>
    </div>
  )
}

// Mobile compact view: a one-line summary plus the most useful quick actions.
// When a vertex is selected (tapped on the map), surface "remove point" here too.
function CompactBar({
  ctl,
  onExpand,
}: {
  ctl: UsePerimeter
  onExpand: () => void
}) {
  const selected = ctl.selectedIndex

  return (
    <div className="flex flex-col gap-2 px-4 pb-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onExpand}
          className="min-w-0 flex-1 text-left"
        >
          <p className="truncate font-display text-sm font-semibold text-forest-900">
            {title(ctl)}
          </p>
          <p className="truncate text-[11px] text-ink-600">{areaSummary(ctl)}</p>
        </button>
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
          <CompactPrimary onClick={ctl.confirm}>Confirmar</CompactPrimary>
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

// Collapsible list of the delimitation steps, with one-click return to past ones.
function StepsNav({
  ctl,
  method,
  locationCoord,
  onGoToLocation,
  onGoToMethod,
}: DrawControlsProps) {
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
        name="Escolher método"
        summary={methodLabel(method)}
        done
        onReturn={onGoToMethod}
      />
      <StepItem
        index={3}
        name="Desenhar limite"
        summary={instruction(ctl)}
        done={false}
        defaultOpen
      />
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
}: {
  index: number
  name: string
  summary: string
  done: boolean
  defaultOpen?: boolean
  onReturn?: () => void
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
    <div>
      <p className="font-display text-sm font-semibold text-forest-900">
        {value}
      </p>
      <p className="text-[11px] text-ink-600">{label}</p>
    </div>
  )
}

function PointList({ ctl }: { ctl: UsePerimeter }) {
  const { vertices, closed, selectedIndex, editable } = ctl

  if (vertices.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-paper-100 px-3 py-5 text-center text-sm text-ink-600">
        Nenhum ponto ainda. Toque no mapa para começar.
      </p>
    )
  }

  const lengths = edgeLengths(vertices, closed)

  return (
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
  )
}

function Actions({
  ctl,
  onRequestClear,
}: {
  ctl: UsePerimeter
  onRequestClear: () => void
}) {
  return (
    <div className="mt-auto flex flex-col gap-2 pt-1">
      {!ctl.confirmed && (
        <div className="grid grid-cols-2 gap-2">
          <ToolButton onClick={ctl.undo} disabled={!ctl.canUndo}>
            <UndoIcon />
            Desfazer
          </ToolButton>
          <ToolButton onClick={ctl.redo} disabled={!ctl.canRedo}>
            <RedoIcon />
            Refazer
          </ToolButton>
        </div>
      )}

      {ctl.canClose && (
        <PrimaryButton onClick={ctl.closeRing}>Fechar perímetro</PrimaryButton>
      )}

      {ctl.closed && !ctl.confirmed && (
        <>
          <PrimaryButton onClick={ctl.confirm}>
            Confirmar perímetro
          </PrimaryButton>
          <SecondaryButton onClick={ctl.reopenRing}>
            Reabrir para editar
          </SecondaryButton>
        </>
      )}

      {ctl.confirmed && (
        <SecondaryButton onClick={ctl.edit}>Editar limite</SecondaryButton>
      )}

      {!ctl.confirmed && ctl.vertices.length > 0 && (
        <button
          type="button"
          onClick={onRequestClear}
          className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-red-700 transition hover:bg-red-50 active:scale-[0.99]"
        >
          <TrashIcon />
          Descartar pontos
        </button>
      )}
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
  children,
}: {
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-xl bg-forest-700 px-4 py-3 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99]"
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

function ToolButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void
  disabled: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-3 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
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

// Distinct from the collapse chevron: double-chevron down = send to the bottom.
function MinimizeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m7 7 5 5 5-5" />
      <path d="m7 13 5 5 5-5" />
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
