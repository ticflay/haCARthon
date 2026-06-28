import { useState } from 'react'
import type { ReactNode } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'
import type {
  AppPolygon,
  AppType,
  CoverPolygon,
  CoverType,
  LayerPolygon,
  ReservaPolygon,
  ReservaType,
  ServidaoPolygon,
  ServidaoType,
} from '../lib/delimitationDraft'
import { coverTypeConfig, groupByType, type LayerTypeConfig } from '../lib/coverTypes'
import { servidaoTypeConfig } from '../lib/servidaoTypes'
import { appTypeConfig } from '../lib/appTypes'
import { reservaTypeConfig } from '../lib/reservaTypes'
import { clippedArea, formatArea, polygonAreaSquareMeters } from '../lib/geometry'

export type ReviewScreenProps = {
  limit: LatLng[]
  homestead: LatLng | null
  coverPolygons: CoverPolygon[]
  servidaoPolygons: ServidaoPolygon[]
  appPolygons: AppPolygon[]
  reservaPolygons: ReservaPolygon[]
  onBack: () => void
  onContinue: () => void
  onEditLimit: () => void
  onEditSede: () => void
  onRemoveSede: () => void
  onEditCoverType: (type: CoverType) => void
  onRemoveCoverType: (type: CoverType) => void
  onEditServidaoType: (type: ServidaoType) => void
  onRemoveServidaoType: (type: ServidaoType) => void
  onEditAppType: (type: AppType) => void
  onRemoveAppType: (type: AppType) => void
  onEditReservaType: (type: ReservaType) => void
  onRemoveReservaType: (type: ReservaType) => void
}

// Faint cartographic graph-paper grid behind the whole screen (moss-500 @ 6%),
// over the warmer paper-100 base so the lighter card surface stands out.
const GRID_BG = {
  backgroundColor: 'var(--color-paper-100)',
  backgroundImage:
    'linear-gradient(rgba(82,121,111,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(82,121,111,0.06) 1px, transparent 1px)',
  backgroundSize: '28px 28px',
}

type RemoveCtl = {
  pending: string | null
  request: (key: string) => void
  cancel: () => void
  confirm: (action: () => void) => void
}

export function ReviewScreen({
  limit,
  homestead,
  coverPolygons,
  servidaoPolygons,
  appPolygons,
  reservaPolygons,
  onBack,
  onContinue,
  onEditLimit,
  onEditSede,
  onRemoveSede,
  onEditCoverType,
  onRemoveCoverType,
  onEditServidaoType,
  onRemoveServidaoType,
  onEditAppType,
  onRemoveAppType,
  onEditReservaType,
  onRemoveReservaType,
}: ReviewScreenProps) {
  // Which row is mid-remove (shows the inline "Remover / X"). One at a time.
  const [pendingRemove, setPendingRemove] = useState<string | null>(null)
  const remove: RemoveCtl = {
    pending: pendingRemove,
    request: (key) => setPendingRemove(key),
    cancel: () => setPendingRemove(null),
    confirm: (action) => {
      action()
      setPendingRemove(null)
    },
  }

  const limitArea = limit.length >= 3 ? polygonAreaSquareMeters(limit) : 0
  // TODO: área real não classificada (limite − união das camadas). Placeholder de demo.
  const unclassifiedArea = limitArea * 0.12

  // The typed layers, in display order — rendered as sections of the one list.
  const typedSections = [
    {
      title: 'Cobertura do solo',
      groups: groupByType(coverPolygons),
      typeConfig: coverTypeConfig as (t: string) => LayerTypeConfig<string>,
      category: 'cover',
      onEdit: onEditCoverType as (t: string) => void,
      onConfirmRemove: onRemoveCoverType as (t: string) => void,
    },
    {
      title: 'Servidão Administrativa',
      groups: groupByType(servidaoPolygons),
      typeConfig: servidaoTypeConfig as (t: string) => LayerTypeConfig<string>,
      category: 'servidao',
      onEdit: onEditServidaoType as (t: string) => void,
      onConfirmRemove: onRemoveServidaoType as (t: string) => void,
    },
    {
      title: 'APP / Uso Restrito',
      groups: groupByType(appPolygons),
      typeConfig: appTypeConfig as (t: string) => LayerTypeConfig<string>,
      category: 'app',
      onEdit: onEditAppType as (t: string) => void,
      onConfirmRemove: onRemoveAppType as (t: string) => void,
    },
    {
      title: 'Reserva Legal',
      groups: groupByType(reservaPolygons),
      typeConfig: reservaTypeConfig as (t: string) => LayerTypeConfig<string>,
      category: 'reserva',
      onEdit: onEditReservaType as (t: string) => void,
      onConfirmRemove: onRemoveReservaType as (t: string) => void,
    },
  ]

  return (
    <div className="flex h-full flex-col" style={GRID_BG}>
      {/* Sticky header — dark forest bar anchors the screen */}
      <header className="sticky top-0 z-10 bg-forest-800 shadow-sm shadow-forest-900/30">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-3 py-3 sm:px-4 lg:px-8">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-paper-50/25 text-paper-50 transition hover:bg-paper-50/10 active:scale-95"
          >
            <BackIcon />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-lg font-semibold leading-tight text-paper-50">
              Resumo do levantamento
            </h1>
            <p className="text-xs text-moss-100/80">Revise os dados antes de continuar</p>
          </div>
          {limitArea > 0 && (
            <div className="shrink-0 text-right">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-moss-100/80">
                Área total
              </p>
              <p className="font-display text-base font-semibold leading-tight text-paper-50 tabular-nums sm:text-lg">
                {formatArea(limitArea)}
              </p>
            </div>
          )}
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-5xl px-3 py-5 sm:px-4 sm:py-6 lg:px-8">
          <div className="animate-sheet-in overflow-hidden rounded-2xl border border-earth-300/60 bg-paper-50 shadow-md shadow-forest-900/10">
            {/* Column header — desktop only */}
            <div className="hidden items-center gap-3 border-b border-paper-100 bg-paper-100/40 px-4 py-2.5 sm:flex">
              <span className="flex-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500">
                Camada
              </span>
              <span className="w-28 text-right text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500">
                Área declarada
              </span>
              <span className="w-20 text-right text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500">
                Ações
              </span>
            </div>

            {/* Limite */}
            <SectionHeader title="Limite do imóvel" />
            {limitArea > 0 ? (
              <Row
                label="Limite do imóvel"
                area={formatArea(limitArea)}
                rowKey="limite"
                remove={remove}
                onEdit={onEditLimit}
              />
            ) : (
              <Empty message="Limite não definido." />
            )}

            {/* Sede */}
            {homestead && (
              <>
                <SectionHeader title="Sede do imóvel" />
                <Row
                  label="Ponto da sede"
                  area="—"
                  rowKey="sede"
                  remove={remove}
                  onEdit={onEditSede}
                  onConfirmRemove={onRemoveSede}
                />
              </>
            )}

            {/* Camadas tipadas */}
            {typedSections
              .filter((s) => s.groups.length > 0)
              .map((s) => (
                <TypedSection
                  key={s.category}
                  title={s.title}
                  groups={s.groups}
                  limit={limit}
                  typeConfig={s.typeConfig}
                  category={s.category}
                  remove={remove}
                  onEdit={s.onEdit}
                  onConfirmRemove={s.onConfirmRemove}
                />
              ))}

            {/* Área não classificada */}
            {limitArea > 0 && (
              <div className="flex items-center gap-3 border-t-[3px] border-paper-100 bg-earth-300/35 px-3 py-3 sm:px-4">
                <span className="shrink-0 text-earth-500">
                  <WarningIcon />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-ink-900">
                    Área não classificada
                  </p>
                  <p className="text-[11px] text-ink-600">Sem classificação atribuída</p>
                </div>
                <span className="w-28 shrink-0 text-right text-sm font-semibold text-ink-900 tabular-nums">
                  {formatArea(unclassifiedArea)}
                </span>
                <span className="hidden w-20 shrink-0 sm:block" aria-hidden="true" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer CTA — advance to the next macro step */}
      <footer className="shrink-0 border-t border-paper-100 bg-paper-50/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-end gap-3 px-3 py-3 sm:px-4 lg:px-8">
          <button
            type="button"
            onClick={onBack}
            className="hidden rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99] sm:block"
          >
            Voltar
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-forest-700 px-5 py-3 font-medium text-paper-50 shadow-sm shadow-forest-900/20 transition hover:bg-forest-800 active:scale-[0.99] sm:flex-none"
          >
            Continuar
            <ArrowRightIcon />
          </button>
        </div>
      </footer>
    </div>
  )
}

// ── rows ──────────────────────────────────────────────────────────────────

// A section sub-header inside the single list.
function SectionHeader({ title }: { title: string }) {
  return (
    <div className="border-t border-paper-100 bg-moss-100/40 px-3 py-2 sm:px-4">
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-forest-700">
        {title}
      </span>
    </div>
  )
}

function Empty({ message }: { message: string }) {
  return (
    <div className="px-3 py-3 text-[13px] text-ink-600 sm:px-4">{message}</div>
  )
}

// All rows of one typed layer (one per type present), under its section header.
function TypedSection<T extends string>({
  title,
  groups,
  limit,
  typeConfig,
  category,
  remove,
  onEdit,
  onConfirmRemove,
}: {
  title: string
  groups: { type: T; items: LayerPolygon<T>[] }[]
  limit: LatLng[]
  typeConfig: (type: T) => LayerTypeConfig<T>
  category: string
  remove: RemoveCtl
  onEdit: (type: T) => void
  onConfirmRemove: (type: T) => void
}) {
  return (
    <>
      <SectionHeader title={title} />
      {groups.map(({ type, items }) => {
        const cfg = typeConfig(type)
        const area = items.reduce(
          (sum, p) => sum + clippedArea(p.vertices, limit),
          0,
        )
        return (
          <Row
            key={type}
            color={cfg.color}
            label={cfg.label}
            area={formatArea(area)}
            rowKey={`${category}:${type}`}
            remove={remove}
            onEdit={() => onEdit(type)}
            onConfirmRemove={() => onConfirmRemove(type)}
          />
        )
      })}
    </>
  )
}

// One data row — flex (not a table cell), so the label wraps on mobile instead of
// forcing horizontal scroll. Area + actions keep fixed widths to stay aligned.
function Row({
  color,
  label,
  area,
  rowKey,
  remove,
  onEdit,
  onConfirmRemove,
}: {
  color?: string
  label: string
  area: string
  rowKey: string
  remove: RemoveCtl
  onEdit: () => void
  onConfirmRemove?: () => void
}) {
  const confirming = remove.pending === rowKey
  return (
    <div className="flex items-center gap-3 border-t border-paper-100/70 px-3 py-2.5 transition hover:bg-paper-100/30 sm:px-4">
      <span
        className="h-3 w-3 shrink-0 rounded-[3px] ring-1 ring-inset ring-forest-900/10"
        style={color ? { backgroundColor: color } : { backgroundColor: 'transparent' }}
      />
      <span className="min-w-0 flex-1 text-[13px] leading-snug text-forest-900">
        {label}
      </span>
      <span className="w-20 shrink-0 text-right text-[13px] font-medium text-ink-900 tabular-nums sm:w-28">
        {area}
      </span>
      {confirming ? (
        <span className="flex shrink-0 items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => onConfirmRemove && remove.confirm(onConfirmRemove)}
            className="flex h-9 items-center rounded-lg bg-red-700 px-3 text-[12px] font-medium text-paper-50 transition hover:bg-red-800 active:scale-95"
          >
            Remover
          </button>
          <button
            type="button"
            onClick={remove.cancel}
            aria-label="Cancelar"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-paper-100 text-ink-600 transition hover:bg-paper-100/60 active:scale-95"
          >
            <CloseIcon />
          </button>
        </span>
      ) : (
        <span className="flex w-20 shrink-0 items-center justify-end gap-0.5">
          <IconButton onClick={onEdit} label="Editar">
            <EditIcon />
          </IconButton>
          {onConfirmRemove && (
            <IconButton
              onClick={() => remove.request(rowKey)}
              label="Remover"
              tone="red"
            >
              <TrashIcon />
            </IconButton>
          )}
        </span>
      )}
    </div>
  )
}

function IconButton({
  onClick,
  label,
  tone = 'forest',
  children,
}: {
  onClick: () => void
  label: string
  tone?: 'forest' | 'red'
  children: ReactNode
}) {
  const cls =
    tone === 'red'
      ? 'text-red-700 hover:bg-red-50'
      : 'text-forest-700 hover:bg-paper-100/60'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition active:scale-90 ${cls}`}
    >
      {children}
    </button>
  )
}

// ── icons ─────────────────────────────────────────────────────────────────

function BackIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  )
}

function ArrowRightIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  )
}

function EditIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  )
}

function WarningIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  )
}
