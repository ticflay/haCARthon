import { useState, type ReactNode } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'
import type { Step } from '../lib/delimitationDraft'
import { stepBadge } from '../lib/delimitationDraft'
import { groupByType, indexInType, type LayerKind } from '../lib/coverTypes'
import { bufferLine, clippedArea, formatArea, formatLength, perimeterMeters } from '../lib/geometry'
import type { UseTypedLayer } from '../hooks/useLandCover'
import { StepPanelShell } from './StepPanelShell'
import { StepStepper } from './StepStepper'
import { LayerActions, type StepSummary } from './LayerSummaries'

type TypedLayerControlsProps<T extends string> = {
  kind: LayerKind<T>
  ctl: UseTypedLayer<T>
  limit: LatLng[]
  onBack: () => void
  onAdvance: () => void
  onStartWalk: () => void
  canAdvance: boolean
  completedSteps: Step[]
  onGoToStep: (step: Step) => void
  onOpenInfo: () => void
  // Transient hint over the map (e.g. the area was trimmed to the limit on save).
  onNotice: (message: string) => void
  // Map visibility of saved areas (by id), to show the per-type "all hidden" state.
  hiddenIds: Set<string>
  // Start group-editing every area of a type at once (unhides them + enters the
  // map edit mode); and show/hide every area of a type together.
  onEditType: (type: T) => void
  onToggleType: (type: T) => void
  // Per-step summaries for the collapsed stepper rows (desktop only).
  summaries?: Partial<Record<Step, StepSummary>>
}

/**
 * A generic typed-polygon step ("Cobertura do solo", "Servidão Administrativa"),
 * driven by a `LayerKind`, in two calm modes:
 *  - List: the areas already marked + an "add" select + navigation.
 *  - Draw: a focused toolbox for the one area being drawn/edited.
 * Switching type mid-draw with unsaved work asks to discard first.
 */
export function TypedLayerControls<T extends string>({
  kind,
  ctl,
  limit,
  onBack,
  onAdvance,
  onStartWalk,
  canAdvance,
  completedSteps,
  onGoToStep,
  onOpenInfo,
  onNotice,
  hiddenIds,
  onEditType,
  onToggleType,
  summaries,
}: TypedLayerControlsProps<T>) {
  const [pending, setPending] = useState<{ run: () => void } | null>(null)
  // Mobile sheet open state (controlled so the compact "copy" can expand it).
  const [sheetOpen, setSheetOpen] = useState(false)
  // Whether the copy-source chooser is open inside the draw toolbox.
  const [choosingCopy, setChoosingCopy] = useState(false)
  // The "informe a largura" modal for line items, opened on save (null = closed).
  const [widthModal, setWidthModal] = useState<{ value: number } | null>(null)
  const drawing = ctl.isEditing
  const groupEditing = ctl.groupType !== null
  const currentType: T = ctl.activeType ?? kind.defaultType
  const hasUnsaved = ctl.editor.vertices.length > 0

  function draw(type: T) {
    setChoosingCopy(false)
    ctl.startNew(type)
  }
  // Switch the type being drawn; hold behind the confirm modal if unsaved.
  function switchType(type: T) {
    if (type === currentType) return
    if (hasUnsaved) setPending({ run: () => draw(type) })
    else draw(type)
  }
  // Commit the active item. Line items pass the width chosen in the modal.
  function commitSave(width?: number) {
    setChoosingCopy(false)
    setWidthModal(null)
    if (ctl.save(limit, width) === 'savedWithOutside') {
      onNotice('A parte fora do limite fica salva, mas não é exibida.')
    }
  }
  // Saving a line first asks for the corridor width; areas save straight away.
  function requestSave() {
    if (ctl.activeGeometry === 'line') setWidthModal({ value: ctl.activeWidth })
    else commitSave()
  }
  function cancel() {
    setChoosingCopy(false)
    ctl.cancel()
  }
  // Compact "copy" button: expand the sheet straight into the copy chooser.
  function openCopy() {
    setChoosingCopy(true)
    setSheetOpen(true)
  }

  function renderCompactActions() {
    if (groupEditing) return <GroupEditCompact ctl={ctl} />
    if (drawing) {
      return (
        <DrawCompact
          kind={kind}
          ctl={ctl}
          currentType={currentType}
          onSwitchType={switchType}
          onSave={requestSave}
          onCancel={cancel}
          onCopy={openCopy}
          onStartWalk={() => {
            setChoosingCopy(false)
            if (hasUnsaved) setPending({ run: onStartWalk })
            else onStartWalk()
          }}
        />
      )
    }
    return (
      <ListCompact kind={kind} ctl={ctl} onAdd={draw} onAdvance={onAdvance} canAdvance={canAdvance} />
    )
  }
  const compactActions = renderCompactActions()

  function renderBody() {
    if (groupEditing) {
      return <GroupEditBody kind={kind} ctl={ctl} limit={limit} />
    }
    if (drawing) {
      return (
        <DrawBody
          kind={kind}
          ctl={ctl}
          limit={limit}
          currentType={currentType}
          onSwitchType={switchType}
          onSave={requestSave}
          onCancel={cancel}
          onStartWalk={() => {
            setChoosingCopy(false)
            if (hasUnsaved) setPending({ run: onStartWalk })
            else onStartWalk()
          }}
          choosingCopy={choosingCopy}
          onChoosingCopyChange={setChoosingCopy}
        />
      )
    }
    return (
      <ListBody
        kind={kind}
        ctl={ctl}
        limit={limit}
        onAdd={draw}
        onEditType={onEditType}
        onToggleType={onToggleType}
        onBack={onBack}
        onAdvance={onAdvance}
        canAdvance={canAdvance}
        hiddenIds={hiddenIds}
      />
    )
  }

  return (
    <>
      <StepPanelShell
        badge={stepBadge(kind.step)}
        title={kind.title}
        compactActions={compactActions}
        onOpenInfo={onOpenInfo}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
      >
        <StepStepper
          activeStep={kind.step}
          completed={completedSteps}
          onGoToStep={onGoToStep}
          onOpenInfo={onOpenInfo}
          summaries={summaries}
        >
          {renderBody()}
        </StepStepper>
      </StepPanelShell>

      {pending && (
        <DiscardConfirm
          onCancel={() => setPending(null)}
          onConfirm={() => {
            pending.run()
            setPending(null)
          }}
        />
      )}

      {widthModal && (
        <WidthModal
          initial={widthModal.value}
          onCancel={() => setWidthModal(null)}
          onConfirm={(w) => commitSave(w)}
        />
      )}
    </>
  )
}

/* ------------------------------- List mode ------------------------------- */

function ListBody<T extends string>({
  kind,
  ctl,
  limit,
  onAdd,
  onEditType,
  onToggleType,
  onBack,
  onAdvance,
  canAdvance,
  hiddenIds,
}: {
  kind: LayerKind<T>
  ctl: UseTypedLayer<T>
  limit: LatLng[]
  onAdd: (type: T) => void
  onEditType: (type: T) => void
  onToggleType: (type: T) => void
  onBack: () => void
  onAdvance: () => void
  canAdvance: boolean
  hiddenIds: Set<string>
}) {
  const needsMandatory =
    kind.mandatoryType !== null &&
    !ctl.polygons.some((p) => p.type === kind.mandatoryType)
  const advanceLabel =
    kind.mandatoryType === null && ctl.polygons.length === 0 ? 'Pular etapa' : 'Avançar'

  return (
    <div className="flex flex-col gap-4">
      <p className="hidden text-[13px] leading-relaxed text-ink-600 md:block">
        {kind.introText}
      </p>

      <Totals ctl={ctl} limit={limit} />
      <AreaList
        kind={kind}
        ctl={ctl}
        limit={limit}
        onEditType={onEditType}
        onToggleType={onToggleType}
        hiddenIds={hiddenIds}
      />

      {needsMandatory && kind.mandatoryWarning && (
        <p className="rounded-lg bg-earth-300/30 px-3 py-2 text-[12px] text-earth-500">
          {kind.mandatoryWarning}
        </p>
      )}

      <AddSelect kind={kind} onAdd={onAdd} />

      <div className="flex gap-2 border-t border-paper-100 pt-3">
        {/* Desktop goes back via the stepper above; the button stays mobile-only. */}
        <button
          type="button"
          onClick={onBack}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99] md:hidden"
        >
          <BackIcon />
          Voltar
        </button>
        <AdvanceButton onClick={onAdvance} disabled={!canAdvance} label={advanceLabel} grow />
      </div>
    </div>
  )
}

function ListCompact<T extends string>({
  kind,
  ctl,
  onAdd,
  onAdvance,
  canAdvance,
}: {
  kind: LayerKind<T>
  ctl: UseTypedLayer<T>
  onAdd: (type: T) => void
  onAdvance: () => void
  canAdvance: boolean
}) {
  const advanceLabel =
    kind.mandatoryType === null && ctl.polygons.length === 0 ? 'Pular etapa' : 'Avançar'
  return (
    <div className="flex flex-col gap-2">
      <AddSelect kind={kind} onAdd={onAdd} />
      <AdvanceButton onClick={onAdvance} disabled={!canAdvance} label={advanceLabel} grow />
    </div>
  )
}

// "+ Adicionar" select: picking a type starts drawing it (resets to placeholder).
function AddSelect<T extends string>({
  kind,
  onAdd,
}: {
  kind: LayerKind<T>
  onAdd: (type: T) => void
}) {
  return (
    <select
      value=""
      onChange={(e) => {
        if (e.target.value) onAdd(e.target.value as T)
      }}
      className="w-full rounded-xl border border-paper-100 bg-forest-700 px-3 py-2.5 text-sm font-semibold text-paper-50 transition focus:outline-none"
    >
      <option value="" disabled>
        {kind.addLabel}
      </option>
      {kind.types.map((t) => (
        <option key={t.id} value={t.id} className="bg-paper-50 text-forest-900">
          {t.label}
          {t.mandatory ? ' (obrigatória)' : ''}
        </option>
      ))}
    </select>
  )
}

/* ------------------------------- Draw mode ------------------------------- */

function DrawBody<T extends string>({
  kind,
  ctl,
  limit,
  currentType,
  onSwitchType,
  onSave,
  onCancel,
  onStartWalk,
  choosingCopy,
  onChoosingCopyChange,
}: {
  kind: LayerKind<T>
  ctl: UseTypedLayer<T>
  limit: LatLng[]
  currentType: T
  onSwitchType: (type: T) => void
  onSave: () => void
  onCancel: () => void
  onStartWalk: () => void
  choosingCopy: boolean
  onChoosingCopyChange: (open: boolean) => void
}) {
  const config = kind.typeConfig(currentType)
  const isLine = ctl.activeGeometry === 'line'
  const count = ctl.editor.vertices.length
  const lineLength = perimeterMeters(ctl.editor.vertices, false)
  const corridorArea = isLine
    ? clippedArea(bufferLine(ctl.editor.vertices, ctl.activeWidth), limit)
    : clippedArea(ctl.editor.vertices, limit)

  function instruction(): string {
    if (isLine) {
      return count === 0
        ? 'Toque no mapa para marcar o início da linha do traçado.'
        : `${formatLength(lineLength)} · ${formatArea(corridorArea)} · ${count} ponto(s). Toque para continuar a linha, arraste para ajustar.`
    }
    return count === 0
      ? ''
      : `${formatArea(corridorArea)} · ${count} ponto(s). Toque para adicionar, arraste para ajustar.`
  }

  return (
    <div className="flex flex-col gap-3">
      <TypeSelect kind={kind} value={currentType} onChange={onSwitchType} />
      <div className="flex items-center gap-2">
        <p className="flex min-w-0 flex-1 items-center gap-2 text-[12px] text-ink-600">
          <span
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ backgroundColor: config.color }}
          />
          <span className="truncate">{config.hint}</span>
        </p>
        {ctl.activeGeometries.length > 1 && <GeometryToggle ctl={ctl} />}
      </div>

      <p className="text-[13px] text-ink-600">{instruction()}</p>

      <SelectedPointRemove ctl={ctl} />

      {/* Tools row: copy a shape (area only) beside undo / redo as icon
          buttons. Copy carries a label; history is icon-only to stay compact. */}
      <div className="flex gap-2">
        {!isLine && (
          <button
            type="button"
            onClick={() => onChoosingCopyChange(!choosingCopy)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-3 py-2 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
          >
            <CopyIcon />
            Copiar outra área
          </button>
        )}
        <IconHistoryButton
          onClick={ctl.editor.undo}
          disabled={!ctl.editor.canUndo}
          label="Desfazer"
          grow={isLine}
        >
          <UndoIcon />
        </IconHistoryButton>
        <IconHistoryButton
          onClick={ctl.editor.redo}
          disabled={!ctl.editor.canRedo}
          label="Refazer"
          grow={isLine}
        >
          <RedoIcon />
        </IconHistoryButton>
      </div>

      {!isLine && choosingCopy && (
        <CopyChooser
          kind={kind}
          ctl={ctl}
          limit={limit}
          onPick={(vertices) => {
            ctl.seedActive(vertices)
            onChoosingCopyChange(false)
          }}
        />
      )}

      {/* Walking is the quiet alternative — a compact link, like the limit step. */}
      <p className="flex flex-wrap items-center justify-center gap-1 pt-0.5 text-[13px] text-ink-600">
        Ou
        <button
          type="button"
          onClick={onStartWalk}
          className="inline-flex items-center gap-1 font-medium text-forest-700 underline underline-offset-2 transition hover:text-forest-800 active:scale-[0.99]"
        >
          <WalkIcon />
          {isLine ? 'caminhe pela linha' : 'caminhe pelo perímetro'}
        </button>
      </p>

      <div className="flex gap-2 border-t border-paper-100 pt-3">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
        >
          Cancelar
        </button>
        <SaveButton onClick={onSave} disabled={!ctl.canSave} grow />
      </div>
    </div>
  )
}

function DrawCompact<T extends string>({
  kind,
  ctl,
  currentType,
  onSwitchType,
  onSave,
  onCancel,
  onCopy,
  onStartWalk,
}: {
  kind: LayerKind<T>
  ctl: UseTypedLayer<T>
  currentType: T
  onSwitchType: (type: T) => void
  onSave: () => void
  onCancel: () => void
  onCopy: () => void
  onStartWalk: () => void
}) {
  const config = kind.typeConfig(currentType)
  const isLine = ctl.activeGeometry === 'line'
  return (
    <div className="flex flex-col gap-2">
      <TypeSelect kind={kind} value={currentType} onChange={onSwitchType} />
      {/* Type explanation + the área/linha switch on one row, to stay compact. */}
      <div className="flex items-center gap-2">
        <p className="flex min-w-0 flex-1 items-center gap-1.5 text-[12px] text-ink-600">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: config.color }}
          />
          <span className="truncate">{config.hint}</span>
        </p>
        {ctl.activeGeometries.length > 1 && <GeometryToggle ctl={ctl} />}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
        >
          Cancelar
        </button>
        {!isLine && (
          <button
            type="button"
            onClick={onCopy}
            aria-label="Copiar forma existente"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-paper-100 text-forest-700 transition hover:bg-paper-100/60 active:scale-95"
          >
            <CopyIcon />
          </button>
        )}
        <button
          type="button"
          onClick={onStartWalk}
          aria-label="Caminhar pelo perímetro"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-paper-100 text-forest-700 transition hover:bg-paper-100/60 active:scale-95"
        >
          <WalkIcon />
        </button>
        <SaveButton onClick={onSave} disabled={!ctl.canSave} grow />
      </div>
      <SelectedPointRemove ctl={ctl} />
    </div>
  )
}

// When a point is selected on the map (tapped), surface a button to remove it —
// the same affordance the perimeter editor offers. Hidden when nothing is
// selected or the geometry isn't editable.
function SelectedPointRemove<T extends string>({ ctl }: { ctl: UseTypedLayer<T> }) {
  const selected = ctl.editor.selectedIndex
  if (selected === null || !ctl.editor.editable) return null
  return (
    <button
      type="button"
      onClick={() => ctl.editor.removeVertex(selected)}
      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 transition hover:bg-red-100 active:scale-[0.99]"
    >
      <TrashIcon />
      Remover ponto {selected + 1}
    </button>
  )
}

// A compact icon switch between drawing modes (área / linha), for types that
// offer more than one. Switching keeps the points drawn so far and just
// reinterprets them (closed area ↔ open line). Starts on área.
const GEOMETRY_META: Record<string, { label: string; icon: ReactNode }> = {
  polygon: { label: 'Área', icon: <AreaIcon /> },
  line: { label: 'Linha', icon: <LineIcon /> },
}

function GeometryToggle<T extends string>({ ctl }: { ctl: UseTypedLayer<T> }) {
  return (
    <div className="flex gap-1 self-start rounded-xl bg-paper-100/60 p-1">
      {ctl.activeGeometries.map((mode) => {
        const active = ctl.activeGeometry === mode
        const meta = GEOMETRY_META[mode]
        return (
          <button
            key={mode}
            type="button"
            onClick={() => ctl.setActiveGeometry(mode)}
            aria-pressed={active}
            aria-label={meta?.label ?? mode}
            title={meta?.label ?? mode}
            className={`flex h-8 w-9 items-center justify-center rounded-lg transition active:scale-95 ${
              active
                ? 'bg-paper-50 text-forest-900 shadow-sm'
                : 'text-ink-600 hover:text-forest-700'
            }`}
          >
            {meta?.icon}
          </button>
        )
      })}
    </div>
  )
}

// Modal asking the corridor width (meters) when a line item is saved. Keeps the
// draw panel small (no inline field) and works the same on mobile and desktop.
function WidthModal({
  initial,
  onCancel,
  onConfirm,
}: {
  initial: number
  onCancel: () => void
  onConfirm: (meters: number) => void
}) {
  const [value, setValue] = useState(String(initial))
  const meters = Number(value)
  const valid = Number.isFinite(meters) && meters > 0
  return (
    <div className="pointer-events-auto absolute inset-0 z-1100 flex items-center justify-center bg-forest-900/50 p-5">
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <h3 className="font-display text-lg font-semibold text-forest-900">
          Largura da faixa
        </h3>
        <p className="mt-2 text-sm text-ink-600">
          Informe a largura da servidão em metros — a linha vira uma faixa com
          essa largura.
        </p>
        <label className="mt-4 flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={500}
            step={1}
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-28 rounded-xl border border-paper-100 bg-paper-50 px-3 py-2.5 text-right text-sm font-semibold text-forest-900 focus:border-forest-600 focus:outline-none"
          />
          <span className="text-sm text-ink-600">metros</span>
        </label>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-xl border border-paper-100 px-4 py-3 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!valid}
            onClick={() => onConfirm(meters)}
            className="flex-1 rounded-xl bg-forest-700 px-4 py-3 font-medium text-paper-50 transition hover:bg-forest-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Salvar
          </button>
        </div>
      </div>
    </div>
  )
}

function TypeSelect<T extends string>({
  kind,
  value,
  onChange,
}: {
  kind: LayerKind<T>
  value: T
  onChange: (type: T) => void
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className="w-full rounded-xl border border-paper-100 bg-paper-50 px-3 py-2.5 text-sm font-medium text-forest-900 transition focus:border-forest-600 focus:outline-none"
    >
      {kind.types.map((t) => (
        <option key={t.id} value={t.id}>
          {t.label}
          {t.mandatory ? ' (obrigatória)' : ''}
        </option>
      ))}
    </select>
  )
}

/* ------------------------------- Shared ------------------------------- */

// One row per type (not per area): all areas of a type collapse into a single
// line showing how many there are and their combined area, with a single
// edit/hide pair acting on the whole group. Editing opens the map mode where
// every area of that type is adjustable at once.
function AreaList<T extends string>({
  kind,
  ctl,
  limit,
  onEditType,
  onToggleType,
  hiddenIds,
}: {
  kind: LayerKind<T>
  ctl: UseTypedLayer<T>
  limit: LatLng[]
  onEditType: (type: T) => void
  onToggleType: (type: T) => void
  hiddenIds: Set<string>
}) {
  if (ctl.polygons.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-paper-100 px-3 py-5 text-center text-[13px] text-ink-600">
        {kind.emptyListText}
      </p>
    )
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {groupByType(ctl.polygons).map(({ type, items }) => {
        const config = kind.typeConfig(type)
        const total = items.reduce(
          (sum, p) => sum + clippedArea(p.vertices, limit),
          0,
        )
        const allHidden = items.every((p) => hiddenIds.has(p.id))
        return (
          <li
            key={type}
            className="flex items-center gap-2 rounded-lg border border-paper-100 px-3 py-1.5"
          >
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: config.color }} />
            <span className="min-w-0 flex-1 wrap-break-word text-[13px] text-forest-900">
              {config.label}
              <span className="text-ink-600">
                {' · '}
                {items.length} {items.length === 1 ? 'área' : 'áreas'} ·{' '}
                {formatArea(total)}
              </span>
            </span>
            <LayerActions
              hidden={allHidden}
              onEdit={() => onEditType(type)}
              onToggleHidden={() => onToggleType(type)}
            />
          </li>
        )
      })}
    </ul>
  )
}

/* ----------------------------- Group edit mode ---------------------------- */

// The panel shown while every area of one type is editable on the map at once.
// Lists the areas (each removable), surfaces the tapped-point remover, gives
// undo/redo over the whole group, and a "Concluir" to leave the mode.
function GroupEditBody<T extends string>({
  kind,
  ctl,
  limit,
}: {
  kind: LayerKind<T>
  ctl: UseTypedLayer<T>
  limit: LatLng[]
}) {
  const type = ctl.groupType
  if (type === null) return null
  const config = kind.typeConfig(type)
  const items = ctl.polygons.filter((p) => p.type === type)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span
          className="h-3 w-3 shrink-0 rounded-full"
          style={{ backgroundColor: config.color }}
        />
        <p className="min-w-0 flex-1 text-[13px] font-medium text-forest-900">
          Editando todas as áreas de {config.label.toLowerCase()}
        </p>
      </div>

      <p className="text-[13px] text-ink-600">
        Arraste os pontos para ajustar qualquer área. Toque em um ponto para
        selecioná-lo e removê-lo, ou use os pontos claros nas bordas para criar
        novos.
      </p>

      <GroupSelectedPointRemove ctl={ctl} />

      <div className="flex gap-2">
        <IconHistoryButton
          onClick={ctl.groupUndo}
          disabled={!ctl.canGroupUndo}
          label="Desfazer"
          grow
        >
          <UndoIcon />
        </IconHistoryButton>
        <IconHistoryButton
          onClick={ctl.groupRedo}
          disabled={!ctl.canGroupRedo}
          label="Refazer"
          grow
        >
          <RedoIcon />
        </IconHistoryButton>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-paper-100 px-3 py-4 text-center text-[13px] text-ink-600">
          Todas as áreas deste tipo foram removidas.
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {items.map((p) => (
            <li
              key={p.id}
              className="flex items-center gap-2 rounded-lg border border-paper-100 px-3 py-1.5"
            >
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: config.color }}
              />
              <span className="min-w-0 flex-1 wrap-break-word text-[13px] text-forest-900">
                {config.label} {indexInType(ctl.polygons, p.id) + 1}
                <span className="text-ink-600">
                  {' · '}
                  {formatArea(clippedArea(p.vertices, limit))}
                </span>
              </span>
              <LayerActionsRemoveOnly onRemove={() => ctl.removeGroupPolygon(p.id)} />
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-paper-100 pt-3">
        <button
          type="button"
          onClick={ctl.endGroupEdit}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-forest-700 px-4 py-2.5 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99]"
        >
          Concluir edição
        </button>
      </div>
    </div>
  )
}

function GroupEditCompact<T extends string>({ ctl }: { ctl: UseTypedLayer<T> }) {
  return (
    <div className="flex flex-col gap-2">
      <GroupSelectedPointRemove ctl={ctl} />
      <div className="flex gap-2">
        <IconHistoryButton
          onClick={ctl.groupUndo}
          disabled={!ctl.canGroupUndo}
          label="Desfazer"
        >
          <UndoIcon />
        </IconHistoryButton>
        <IconHistoryButton
          onClick={ctl.groupRedo}
          disabled={!ctl.canGroupRedo}
          label="Refazer"
        >
          <RedoIcon />
        </IconHistoryButton>
        <button
          type="button"
          onClick={ctl.endGroupEdit}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-forest-700 px-4 py-2.5 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99]"
        >
          Concluir
        </button>
      </div>
    </div>
  )
}

// Remove-the-tapped-point button for group edit (mirrors SelectedPointRemove).
function GroupSelectedPointRemove<T extends string>({
  ctl,
}: {
  ctl: UseTypedLayer<T>
}) {
  const selected = ctl.groupSelected
  if (selected === null) return null
  return (
    <button
      type="button"
      onClick={() => ctl.removeGroupVertex(selected.id, selected.index)}
      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 transition hover:bg-red-100 active:scale-[0.99]"
    >
      <TrashIcon />
      Remover ponto selecionado
    </button>
  )
}

// A standalone remove icon button (the group list only offers removal — show/
// hide and edit act on the whole type up in the list, not per area).
function LayerActionsRemoveOnly({ onRemove }: { onRemove: () => void }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label="Remover"
      title="Remover"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-red-700 transition hover:bg-red-50 active:scale-95"
    >
      <TrashIcon />
    </button>
  )
}

function CopyChooser<T extends string>({
  kind,
  ctl,
  limit,
  onPick,
}: {
  kind: LayerKind<T>
  ctl: UseTypedLayer<T>
  limit: LatLng[]
  onPick: (vertices: LatLng[]) => void
}) {
  function pick(vertices: LatLng[]) {
    if (vertices.length < 3) return
    onPick(vertices)
  }
  const others = ctl.polygons.filter((p) => p.id !== ctl.activeId)

  return (
    <div className="flex flex-col gap-1.5 rounded-lg bg-paper-100/50 p-2">
      <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-moss-500">
        Copiar forma de
      </p>
      <SourceButton label="Limite do imóvel" onClick={() => pick(limit)} />
      {others.map((p) => (
        <SourceButton
          key={p.id}
          label={`${kind.typeConfig(p.type).label} ${indexInType(ctl.polygons, p.id) + 1}`}
          dot={kind.typeConfig(p.type).color}
          onClick={() => pick(p.vertices)}
        />
      ))}
    </div>
  )
}

function SourceButton({
  label,
  dot,
  onClick,
}: {
  label: string
  dot?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-2 rounded-md bg-paper-50 px-3 py-2 text-left text-[13px] font-medium text-forest-900 transition hover:bg-white active:scale-[0.99]"
    >
      {dot && <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: dot }} />}
      {label}
    </button>
  )
}

function Totals<T extends string>({
  ctl,
  limit,
}: {
  ctl: UseTypedLayer<T>
  limit: LatLng[]
}) {
  if (ctl.polygons.length === 0) return null
  const total = ctl.polygons.reduce(
    (sum, p) => sum + clippedArea(p.vertices, limit),
    0,
  )
  // Compact one-line summary that heads the area list (instead of a big card).
  return (
    <p className="text-[13px] text-ink-600">
      <span className="font-semibold text-forest-900">
        {ctl.polygons.length} área(s) adicionada(s)
      </span>
      {' · '}
      {formatArea(total)}
    </p>
  )
}

function SaveButton({
  onClick,
  disabled = false,
  grow = false,
}: {
  onClick: () => void
  disabled?: boolean
  grow?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center justify-center gap-1.5 rounded-xl bg-forest-700 px-4 py-2.5 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-forest-700 disabled:active:scale-100 ${grow ? 'flex-1' : ''}`}
    >
      Salvar área
    </button>
  )
}

function AdvanceButton({
  onClick,
  disabled,
  label = 'Avançar',
  grow = false,
}: {
  onClick: () => void
  disabled: boolean
  label?: string
  grow?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center justify-center gap-1.5 rounded-xl bg-forest-700 px-4 py-2.5 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-forest-700 disabled:active:scale-100 ${grow ? 'flex-1' : ''}`}
    >
      {label}
    </button>
  )
}

// Icon-only undo / redo. `grow` lets the pair fill the row when no copy button
// sits beside them (line items, which can't be copied).
function IconHistoryButton({
  onClick,
  disabled,
  label,
  grow = false,
  children,
}: {
  onClick: () => void
  disabled: boolean
  label: string
  grow?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`flex shrink-0 items-center justify-center rounded-xl border border-paper-100 px-3 py-2 text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:active:scale-100 ${grow ? 'flex-1' : 'w-11'}`}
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
          Descartar o que foi desenhado?
        </h3>
        <p className="mt-2 text-sm text-ink-600">
          Você tem uma área em andamento que ainda não foi salva. Trocar agora vai
          descartá-la.
        </p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-xl border border-paper-100 px-4 py-3 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
          >
            Cancelar
          </button>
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

function CopyIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </svg>
  )
}

// Área: a closed polygon. Linha: an open path with end nodes.
function AreaIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 7l7-3 7 4-2 9-9 1-3-11Z" />
    </svg>
  )
}

function LineIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 18 10 8l4 5 6-9" />
      <circle cx="4" cy="18" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="20" cy="4" r="1.6" fill="currentColor" stroke="none" />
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

function BackIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  )
}
