import { useState } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'
import type { Step } from '../lib/delimitationDraft'
import type { AppType } from '../lib/delimitationDraft'
import { stepBadge } from '../lib/delimitationDraft'
import { APP_GROUPS, APP_KIND, appTypeConfig } from '../lib/appTypes'
import { groupByType, indexInType } from '../lib/coverTypes'
import { bufferLine, clippedArea, formatArea, formatLength, perimeterMeters } from '../lib/geometry'
import type { UseTypedLayer } from '../hooks/useLandCover'
import { StepPanelShell } from './StepPanelShell'
import { StepStepper } from './StepStepper'
import { LayerActions, type StepSummary } from './LayerSummaries'

type AppRestritoControlsProps = {
  ctl: UseTypedLayer<AppType>
  limit: LatLng[]
  onBack: () => void
  onAdvance: () => void
  onStartWalk: () => void
  completedSteps: Step[]
  onGoToStep: (step: Step) => void
  onOpenInfo: () => void
  onNotice: (message: string) => void
  hiddenIds: Set<string>
  onEditType: (type: AppType) => void
  onToggleType: (type: AppType) => void
  summaries?: Partial<Record<Step, StepSummary>>
}

/**
 * Panel for the APP / Uso Restrito step. Mirrors TypedLayerControls but uses a
 * grouped <select> with <optgroup> for the add action, and auto-saves line types
 * (waterways) with a fixed corridor width instead of asking via a modal.
 */
export function AppRestritoControls({
  ctl,
  limit,
  onBack,
  onAdvance,
  onStartWalk,
  completedSteps,
  onGoToStep,
  onOpenInfo,
  onNotice,
  hiddenIds,
  onEditType,
  onToggleType,
  summaries,
}: AppRestritoControlsProps) {
  const [pending, setPending] = useState<{ run: () => void } | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [choosingCopy, setChoosingCopy] = useState(false)
  const drawing = ctl.isEditing
  const groupEditing = ctl.groupType !== null
  const currentType: AppType = ctl.activeType ?? APP_KIND.defaultType
  const hasUnsaved = ctl.editor.vertices.length > 0
  const isEmpty = ctl.polygons.length === 0
  const advanceLabel = isEmpty ? 'Pular etapa' : 'Avançar'

  function draw(type: AppType) {
    const cfg = appTypeConfig(type)
    if (cfg.draftReady === false) return
    setChoosingCopy(false)
    ctl.startNew(type)
  }


  function commitSave(width?: number) {
    setChoosingCopy(false)
    if (ctl.save(limit, width) === 'savedWithOutside') {
      onNotice('A parte fora do limite fica salva, mas não é exibida.')
    }
  }

  // For APP line types (waterways), the faixa width is fixed — skip the modal.
  function requestSave() {
    if (ctl.activeGeometry === 'line') {
      const cfg = appTypeConfig(currentType)
      const fixedWidth = cfg.faixaMeters != null ? cfg.faixaMeters : ctl.activeWidth
      commitSave(fixedWidth)
    } else {
      commitSave()
    }
  }

  function cancel() {
    setChoosingCopy(false)
    ctl.cancel()
  }

  function openCopy() {
    setChoosingCopy(true)
    setSheetOpen(true)
  }

  function renderCompactActions() {
    if (groupEditing) return <GroupEditCompact ctl={ctl} />
    if (drawing) {
      return (
        <DrawCompact
          ctl={ctl}
          currentType={currentType}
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
      <ListCompact
        onAdd={draw}
        onAdvance={onAdvance}
        advanceLabel={advanceLabel}
      />
    )
  }
  const compactActions = renderCompactActions()

  function renderBody() {
    if (groupEditing) {
      return <GroupEditBody ctl={ctl} limit={limit} />
    }
    if (drawing) {
      return (
        <DrawBody
          ctl={ctl}
          limit={limit}
          currentType={currentType}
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
        ctl={ctl}
        limit={limit}
        onAdd={draw}
        onEditType={onEditType}
        onToggleType={onToggleType}
        onBack={onBack}
        onAdvance={onAdvance}
        advanceLabel={advanceLabel}
        hiddenIds={hiddenIds}
      />
    )
  }

  return (
    <>
      <StepPanelShell
        badge={stepBadge(APP_KIND.step)}
        title={APP_KIND.title}
        compactActions={compactActions}
        onOpenInfo={onOpenInfo}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
      >
        <StepStepper
          activeStep={APP_KIND.step}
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
    </>
  )
}

/* ------------------------------- List mode ------------------------------- */

function ListBody({
  ctl,
  limit,
  onAdd,
  onEditType,
  onToggleType,
  onBack,
  onAdvance,
  advanceLabel,
  hiddenIds,
}: {
  ctl: UseTypedLayer<AppType>
  limit: LatLng[]
  onAdd: (type: AppType) => void
  onEditType: (type: AppType) => void
  onToggleType: (type: AppType) => void
  onBack: () => void
  onAdvance: () => void
  advanceLabel: string
  hiddenIds: Set<string>
}) {
  return (
    <div className="flex flex-col gap-4">
      <p className="hidden text-[13px] leading-relaxed text-ink-600 md:block">
        {APP_KIND.introText}
      </p>

      <Totals ctl={ctl} limit={limit} />
      <AreaList
        ctl={ctl}
        limit={limit}
        onEditType={onEditType}
        onToggleType={onToggleType}
        hiddenIds={hiddenIds}
      />

      <GroupedAddSelect onAdd={onAdd} />

      <div className="flex gap-2 border-t border-paper-100 pt-3">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99] md:hidden"
        >
          <BackIcon />
          Voltar
        </button>
        <AdvanceButton onClick={onAdvance} label={advanceLabel} grow />
      </div>
    </div>
  )
}

function ListCompact({
  onAdd,
  onAdvance,
  advanceLabel,
}: {
  onAdd: (type: AppType) => void
  onAdvance: () => void
  advanceLabel: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <GroupedAddSelect onAdd={onAdd} />
      <AdvanceButton onClick={onAdvance} label={advanceLabel} grow />
    </div>
  )
}

// Grouped <select> with <optgroup> — more compact than an accordion and
// consistent with the "+ Adicionar…" pattern used in Cobertura / Servidão.
// Non-functional types appear normally; selecting one silently resets the field.
function GroupedAddSelect({ onAdd }: { onAdd: (type: AppType) => void }) {
  return (
    <select
      value=""
      onChange={(e) => {
        if (!e.target.value) return
        onAdd(e.target.value as AppType)
        // Reset so the placeholder shows again (value is handled inside onAdd).
        e.target.value = ''
      }}
      className="w-full rounded-xl border border-paper-100 bg-forest-700 px-3 py-2.5 text-sm font-semibold text-paper-50 transition focus:outline-none"
    >
      <option value="" disabled>
        {APP_KIND.addLabel}
      </option>
      {APP_GROUPS.map((group) => (
        <optgroup key={group.label} label={group.label}>
          {group.types.map((t) => (
            <option key={t.id} value={t.id} className="bg-paper-50 text-forest-900">
              {t.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  )
}

/* ------------------------------- Draw mode ------------------------------- */

function DrawBody({
  ctl,
  limit,
  currentType,
  onSave,
  onCancel,
  onStartWalk,
  choosingCopy,
  onChoosingCopyChange,
}: {
  ctl: UseTypedLayer<AppType>
  limit: LatLng[]
  currentType: AppType
  onSave: () => void
  onCancel: () => void
  onStartWalk: () => void
  choosingCopy: boolean
  onChoosingCopyChange: (open: boolean) => void
}) {
  const config = appTypeConfig(currentType)
  const isLine = ctl.activeGeometry === 'line'
  const count = ctl.editor.vertices.length
  const lineLength = perimeterMeters(ctl.editor.vertices, false)
  const corridorArea = isLine
    ? clippedArea(bufferLine(ctl.editor.vertices, ctl.activeWidth), limit)
    : clippedArea(ctl.editor.vertices, limit)

  function instruction(): string {
    if (isLine) {
      return count === 0
        ? 'Toque no mapa para marcar o início do traçado do curso d\'água.'
        : `${formatLength(lineLength)} · ${formatArea(corridorArea)} · ${count} ponto(s). Toque para continuar, arraste para ajustar.`
    }
    return count === 0
      ? ''
      : `${formatArea(corridorArea)} · ${count} ponto(s). Toque para adicionar, arraste para ajustar.`
  }

  return (
    <div className="flex flex-col gap-3">
      <TypeDisplay config={config} />

      <p className="text-[13px] text-ink-600">{instruction()}</p>

      {/* For waterway lines, show the fixed faixa label instead of width control */}
      {isLine && config.faixaMeters != null && (
        <p className="rounded-lg bg-paper-100/60 px-3 py-2 text-[12px] text-ink-600">
          Largura do corredor: <span className="font-semibold text-forest-900">{config.faixaMeters} m</span>{' '}
          (gerado automaticamente ao salvar)
        </p>
      )}

      <SelectedPointRemove ctl={ctl} />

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
          ctl={ctl}
          limit={limit}
          onPick={(vertices) => {
            ctl.seedActive(vertices)
            onChoosingCopyChange(false)
          }}
        />
      )}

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

function DrawCompact({
  ctl,
  currentType,
  onSave,
  onCancel,
  onCopy,
  onStartWalk,
}: {
  ctl: UseTypedLayer<AppType>
  currentType: AppType
  onSave: () => void
  onCancel: () => void
  onCopy: () => void
  onStartWalk: () => void
}) {
  const config = appTypeConfig(currentType)
  const isLine = ctl.activeGeometry === 'line'
  return (
    <div className="flex flex-col gap-2">
      <TypeDisplay config={config} />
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

// Shows the current type's color dot + name. Type is fixed during drawing — no switch UI.
function TypeDisplay({ config }: { config: ReturnType<typeof appTypeConfig> }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-paper-100 px-3 py-2.5">
      <span
        className="h-3 w-3 shrink-0 rounded-full"
        style={{ backgroundColor: config.color }}
      />
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-forest-900">
        {config.label}
      </span>
    </div>
  )
}

/* ------------------------------- Shared ------------------------------- */

function AreaList({
  ctl,
  limit,
  onEditType,
  onToggleType,
  hiddenIds,
}: {
  ctl: UseTypedLayer<AppType>
  limit: LatLng[]
  onEditType: (type: AppType) => void
  onToggleType: (type: AppType) => void
  hiddenIds: Set<string>
}) {
  if (ctl.polygons.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-paper-100 px-3 py-5 text-center text-[13px] text-ink-600">
        {APP_KIND.emptyListText}
      </p>
    )
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {groupByType(ctl.polygons).map(({ type, items }) => {
        const config = appTypeConfig(type)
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

function GroupEditBody({
  ctl,
  limit,
}: {
  ctl: UseTypedLayer<AppType>
  limit: LatLng[]
}) {
  const type = ctl.groupType
  if (type === null) return null
  const config = appTypeConfig(type)
  const items = ctl.polygons.filter((p) => p.type === type)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: config.color }} />
        <p className="min-w-0 flex-1 text-[13px] font-medium text-forest-900">
          Editando todas as áreas de {config.label.toLowerCase()}
        </p>
      </div>

      <p className="text-[13px] text-ink-600">
        Arraste os pontos para ajustar qualquer área. Toque em um ponto para
        selecioná-lo e removê-lo, ou use os pontos claros nas bordas para criar novos.
      </p>

      <GroupSelectedPointRemove ctl={ctl} />

      <div className="flex gap-2">
        <IconHistoryButton onClick={ctl.groupUndo} disabled={!ctl.canGroupUndo} label="Desfazer" grow>
          <UndoIcon />
        </IconHistoryButton>
        <IconHistoryButton onClick={ctl.groupRedo} disabled={!ctl.canGroupRedo} label="Refazer" grow>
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
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: config.color }} />
              <span className="min-w-0 flex-1 wrap-break-word text-[13px] text-forest-900">
                {config.label} {indexInType(ctl.polygons, p.id) + 1}
                <span className="text-ink-600">
                  {' · '}
                  {formatArea(clippedArea(p.vertices, limit))}
                </span>
              </span>
              <button
                type="button"
                onClick={() => ctl.removeGroupPolygon(p.id)}
                aria-label="Remover"
                title="Remover"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-red-700 transition hover:bg-red-50 active:scale-95"
              >
                <TrashIcon />
              </button>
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

function GroupEditCompact({ ctl }: { ctl: UseTypedLayer<AppType> }) {
  return (
    <div className="flex flex-col gap-2">
      <GroupSelectedPointRemove ctl={ctl} />
      <div className="flex gap-2">
        <IconHistoryButton onClick={ctl.groupUndo} disabled={!ctl.canGroupUndo} label="Desfazer">
          <UndoIcon />
        </IconHistoryButton>
        <IconHistoryButton onClick={ctl.groupRedo} disabled={!ctl.canGroupRedo} label="Refazer">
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

function SelectedPointRemove({ ctl }: { ctl: UseTypedLayer<AppType> }) {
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

function GroupSelectedPointRemove({ ctl }: { ctl: UseTypedLayer<AppType> }) {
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

function CopyChooser({
  ctl,
  limit,
  onPick,
}: {
  ctl: UseTypedLayer<AppType>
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
      <button
        type="button"
        onClick={() => pick(limit)}
        className="flex items-center gap-2 rounded-md bg-paper-50 px-3 py-2 text-left text-[13px] font-medium text-forest-900 transition hover:bg-white active:scale-[0.99]"
      >
        Limite do imóvel
      </button>
      {others.map((p) => {
        const cfg = appTypeConfig(p.type)
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => pick(p.vertices)}
            className="flex items-center gap-2 rounded-md bg-paper-50 px-3 py-2 text-left text-[13px] font-medium text-forest-900 transition hover:bg-white active:scale-[0.99]"
          >
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: cfg.color }} />
            {cfg.label} {indexInType(ctl.polygons, p.id) + 1}
          </button>
        )
      })}
    </div>
  )
}

function Totals({ ctl, limit }: { ctl: UseTypedLayer<AppType>; limit: LatLng[] }) {
  if (ctl.polygons.length === 0) return null
  const total = ctl.polygons.reduce(
    (sum, p) => sum + clippedArea(p.vertices, limit),
    0,
  )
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
      {'Salvar'}
    </button>
  )
}

function AdvanceButton({
  onClick,
  label,
  grow = false,
}: {
  onClick: () => void
  label: string
  grow?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-center gap-1.5 rounded-xl bg-forest-700 px-4 py-2.5 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99] ${grow ? 'flex-1' : ''}`}
    >
      {label}
    </button>
  )
}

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
  children: React.ReactNode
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

/* -------------------------------- Confirm -------------------------------- */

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

/* --------------------------------- Icons --------------------------------- */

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

function CopyIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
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
