import { useState } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'
import type { CoverType, Step } from '../lib/delimitationDraft'
import { COVER_TYPES, coverTypeConfig } from '../lib/coverTypes'
import { formatArea, polygonAreaSquareMeters } from '../lib/geometry'
import type { UseLandCover } from '../hooks/useLandCover'
import { StepPanelShell } from './StepPanelShell'
import { StepStepper } from './StepStepper'
import { ShapefileActions } from './ShapefileActions'

type CoberturaControlsProps = {
  ctl: UseLandCover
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
  // Fills the cover areas with sample data from an imported shapefile (demo).
  onImportShapefile: () => void
}

/**
 * The "Cobertura do solo" step, in two calm modes:
 *  - List: the areas already marked + an "add" select + navigation.
 *  - Draw: a focused toolbox for the one area being drawn/edited.
 * Switching type mid-draw with unsaved work asks to discard first.
 */
export function CoberturaControls({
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
  onImportShapefile,
}: CoberturaControlsProps) {
  const [pending, setPending] = useState<{ run: () => void } | null>(null)
  // Mobile sheet open state (controlled so the compact "copy" can expand it).
  const [sheetOpen, setSheetOpen] = useState(false)
  // Whether the copy-source chooser is open inside the draw toolbox.
  const [choosingCopy, setChoosingCopy] = useState(false)
  const drawing = ctl.isEditing
  const currentType: CoverType = ctl.activeType ?? 'consolidada'
  const hasUnsaved = ctl.editor.vertices.length > 0

  function draw(type: CoverType) {
    setChoosingCopy(false)
    ctl.startNew(type)
  }
  // Switch the type being drawn; hold behind the confirm modal if unsaved.
  function switchType(type: CoverType) {
    if (type === currentType) return
    if (hasUnsaved) setPending({ run: () => draw(type) })
    else draw(type)
  }
  function editExisting(id: string) {
    setChoosingCopy(false)
    ctl.editExisting(id)
  }
  function save() {
    setChoosingCopy(false)
    const result = ctl.save(limit)
    if (result === 'outside') {
      onNotice('A área ficou toda fora do limite. Aproxime-a do imóvel.')
    } else if (result === 'clipped') {
      onNotice('A parte fora do limite foi recortada.')
    }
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

  const compactActions = drawing ? (
    <DrawCompact
      ctl={ctl}
      currentType={currentType}
      onSwitchType={switchType}
      onSave={save}
      onCancel={cancel}
      onCopy={openCopy}
      onStartWalk={() => {
        setChoosingCopy(false)
        if (hasUnsaved) setPending({ run: onStartWalk })
        else onStartWalk()
      }}
    />
  ) : (
    <ListCompact ctl={ctl} onAdd={draw} onAdvance={onAdvance} canAdvance={canAdvance} />
  )

  return (
    <>
      <StepPanelShell
        badge="3 de 3"
        title="Cobertura do solo"
        compactActions={compactActions}
        onOpenInfo={onOpenInfo}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
      >
        <StepStepper
          activeStep="cobertura"
          completed={completedSteps}
          onGoToStep={onGoToStep}
          onOpenInfo={onOpenInfo}
        >
          <>
            {drawing ? (
              <DrawBody
                ctl={ctl}
                limit={limit}
                currentType={currentType}
                onSwitchType={switchType}
                onSave={save}
                onCancel={cancel}
                onStartWalk={() => {
                  setChoosingCopy(false)
                  if (hasUnsaved) setPending({ run: onStartWalk })
                  else onStartWalk()
                }}
                choosingCopy={choosingCopy}
                onChoosingCopyChange={setChoosingCopy}
              />
            ) : (
              <ListBody
                ctl={ctl}
                onAdd={draw}
                onEdit={editExisting}
                onBack={onBack}
                onAdvance={onAdvance}
                canAdvance={canAdvance}
              />
            )}
            <ShapefileActions
              layer="cobertura"
              onImport={onImportShapefile}
              canExport={ctl.polygons.length > 0}
            />
          </>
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
  onAdd,
  onEdit,
  onBack,
  onAdvance,
  canAdvance,
}: {
  ctl: UseLandCover
  onAdd: (type: CoverType) => void
  onEdit: (id: string) => void
  onBack: () => void
  onAdvance: () => void
  canAdvance: boolean
}) {
  const hasConsolidada = ctl.polygons.some((p) => p.type === 'consolidada')

  return (
    <div className="flex flex-col gap-4">
      <p className="hidden text-[13px] leading-relaxed text-ink-600 md:block">
        Marque as áreas de cada tipo dentro do imóvel. A consolidada é
        obrigatória; as outras, só se existirem.
      </p>

      <AreaList ctl={ctl} onEdit={onEdit} />
      <Totals ctl={ctl} />

      {!hasConsolidada && (
        <p className="rounded-lg bg-earth-300/30 px-3 py-2 text-[12px] text-earth-500">
          Marque ao menos uma área consolidada para avançar.
        </p>
      )}

      <AddSelect onAdd={onAdd} />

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
        <AdvanceButton onClick={onAdvance} disabled={!canAdvance} grow />
      </div>
    </div>
  )
}

function ListCompact({
  ctl,
  onAdd,
  onAdvance,
  canAdvance,
}: {
  ctl: UseLandCover
  onAdd: (type: CoverType) => void
  onAdvance: () => void
  canAdvance: boolean
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-center text-[12px] text-ink-600">
        {ctl.polygons.length > 0
          ? `${ctl.polygons.length} área(s) marcada(s)`
          : 'Nenhuma área ainda'}
      </p>
      <AddSelect onAdd={onAdd} />
      <AdvanceButton onClick={onAdvance} disabled={!canAdvance} grow />
    </div>
  )
}

// "+ Adicionar" select: picking a type starts drawing it (resets to placeholder).
function AddSelect({ onAdd }: { onAdd: (type: CoverType) => void }) {
  return (
    <select
      value=""
      onChange={(e) => {
        if (e.target.value) onAdd(e.target.value as CoverType)
      }}
      className="w-full rounded-xl border border-paper-100 bg-forest-700 px-3 py-2.5 text-sm font-semibold text-paper-50 transition focus:outline-none"
    >
      <option value="" disabled>
        + Adicionar cobertura…
      </option>
      {COVER_TYPES.map((t) => (
        <option key={t.id} value={t.id} className="bg-paper-50 text-forest-900">
          {t.label}
          {t.mandatory ? ' (obrigatória)' : ''}
        </option>
      ))}
    </select>
  )
}

/* ------------------------------- Draw mode ------------------------------- */

function DrawBody({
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
  ctl: UseLandCover
  limit: LatLng[]
  currentType: CoverType
  onSwitchType: (type: CoverType) => void
  onSave: () => void
  onCancel: () => void
  onStartWalk: () => void
  choosingCopy: boolean
  onChoosingCopyChange: (open: boolean) => void
}) {
  const config = coverTypeConfig(currentType)
  const count = ctl.editor.vertices.length
  const area = polygonAreaSquareMeters(ctl.editor.vertices)

  return (
    <div className="flex flex-col gap-3">
      <TypeSelect value={currentType} onChange={onSwitchType} />
      <p className="flex items-center gap-2 text-[12px] text-ink-600">
        <span
          className="h-3 w-3 shrink-0 rounded-full"
          style={{ backgroundColor: config.color }}
        />
        {config.hint}
      </p>

      <p className="text-[13px] text-ink-600">
        {count === 0
          ? 'Toque no mapa para marcar o primeiro canto — ou copie uma forma. O que passar do limite fica em vermelho e é recortado ao salvar.'
          : `${formatArea(area)} · ${count} ponto(s). Toque para adicionar, arraste para ajustar.`}
      </p>

      <button
        type="button"
        onClick={() => onChoosingCopyChange(!choosingCopy)}
        className="flex items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-3 py-2 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
      >
        <CopyIcon />
        Copiar forma existente
      </button>
      <button
        type="button"
        onClick={onStartWalk}
        className="flex items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-3 py-2 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
      >
        <WalkIcon />
        Caminhar pelo perímetro
      </button>
      {choosingCopy && (
        <CopyChooser
          ctl={ctl}
          limit={limit}
          onPick={(vertices) => {
            ctl.seedActive(vertices)
            onChoosingCopyChange(false)
          }}
        />
      )}

      <div className="flex gap-2">
        <HistoryButton onClick={ctl.editor.undo} disabled={!ctl.editor.canUndo} label="Desfazer" />
        <HistoryButton onClick={ctl.editor.redo} disabled={!ctl.editor.canRedo} label="Refazer" />
      </div>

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
  onSwitchType,
  onSave,
  onCancel,
  onCopy,
  onStartWalk,
}: {
  ctl: UseLandCover
  currentType: CoverType
  onSwitchType: (type: CoverType) => void
  onSave: () => void
  onCancel: () => void
  onCopy: () => void
  onStartWalk: () => void
}) {
  const config = coverTypeConfig(currentType)
  return (
    <div className="flex flex-col gap-2">
      <TypeSelect value={currentType} onChange={onSwitchType} />
      {/* Brief one-line explanation of the selected type. */}
      <p className="flex items-center gap-1.5 text-[12px] text-ink-600">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: config.color }}
        />
        <span className="truncate">{config.hint}</span>
      </p>
      <div className="flex gap-2">

        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onCopy}
          aria-label="Copiar forma existente"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-paper-100 text-forest-700 transition hover:bg-paper-100/60 active:scale-95"
        >
          <CopyIcon />
        </button>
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
    </div>
  )
}

function TypeSelect({
  value,
  onChange,
}: {
  value: CoverType
  onChange: (type: CoverType) => void
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as CoverType)}
      className="w-full rounded-xl border border-paper-100 bg-paper-50 px-3 py-2.5 text-sm font-medium text-forest-900 transition focus:border-forest-600 focus:outline-none"
    >
      {COVER_TYPES.map((t) => (
        <option key={t.id} value={t.id}>
          {t.label}
          {t.mandatory ? ' (obrigatória)' : ''}
        </option>
      ))}
    </select>
  )
}

/* ------------------------------- Shared ------------------------------- */

function AreaList({
  ctl,
  onEdit,
}: {
  ctl: UseLandCover
  onEdit: (id: string) => void
}) {
  if (ctl.polygons.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-paper-100 px-3 py-5 text-center text-[13px] text-ink-600">
        Nenhuma área marcada ainda. Use "Adicionar cobertura" para começar.
      </p>
    )
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {ctl.polygons.map((p) => {
        const config = coverTypeConfig(p.type)
        return (
          <li
            key={p.id}
            className="flex items-center gap-2 rounded-lg border border-paper-100 px-3 py-1.5"
          >
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: config.color }} />
            <span className="min-w-0 flex-1 truncate text-[13px] text-forest-900">
              {config.label} {indexInType(ctl, p.id) + 1}
              <span className="text-ink-600">
                {' '}
                · {formatArea(polygonAreaSquareMeters(p.vertices))}
              </span>
            </span>
            <button
              type="button"
              onClick={() => onEdit(p.id)}
              className="rounded-md px-2 py-1 text-[12px] font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-95"
            >
              Editar
            </button>
            <button
              type="button"
              onClick={() => ctl.remove(p.id)}
              aria-label="Remover área"
              className="rounded-md px-2 py-1 text-[12px] font-medium text-red-700 transition hover:bg-red-50 active:scale-95"
            >
              Remover
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function indexInType(ctl: UseLandCover, id: string): number {
  const target = ctl.polygons.find((p) => p.id === id)
  if (!target) return 0
  return ctl.polygons
    .filter((p) => p.type === target.type)
    .findIndex((p) => p.id === id)
}

function CopyChooser({
  ctl,
  limit,
  onPick,
}: {
  ctl: UseLandCover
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
          label={`${coverTypeConfig(p.type).label} ${indexInType(ctl, p.id) + 1}`}
          dot={coverTypeConfig(p.type).color}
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

function Totals({ ctl }: { ctl: UseLandCover }) {
  if (ctl.polygons.length === 0) return null
  const total = ctl.polygons.reduce(
    (sum, p) => sum + polygonAreaSquareMeters(p.vertices),
    0,
  )
  return (
    <div className="rounded-xl bg-forest-600/8 p-3 text-center">
      <p className="font-display text-sm font-semibold text-forest-900">
        {formatArea(total)}
      </p>
      <p className="text-[11px] text-ink-600">
        Total marcado · {ctl.polygons.length} área(s)
      </p>
    </div>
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
  grow = false,
}: {
  onClick: () => void
  disabled: boolean
  grow?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center justify-center gap-1.5 rounded-xl bg-forest-700 px-4 py-2.5 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-forest-700 disabled:active:scale-100 ${grow ? 'flex-1' : ''}`}
    >
      Avançar
    </button>
  )
}

function HistoryButton({
  onClick,
  disabled,
  label,
}: {
  onClick: () => void
  disabled: boolean
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex flex-1 items-center justify-center rounded-xl border border-paper-100 px-3 py-2 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:active:scale-100"
    >
      {label}
    </button>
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

function BackIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  )
}
