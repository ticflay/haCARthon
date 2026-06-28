import type { ReactNode } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'
import type { LayerPolygon } from '../lib/delimitationDraft'
import { groupByType, type LayerTypeConfig } from '../lib/coverTypes'
import { clippedArea, formatArea } from '../lib/geometry'

/**
 * Per-layer summary pieces reused by the desktop stepper rows and the review.
 * A step contributes a `StepSummary`: the area label sits next to the step name,
 * the actions replace the row's navigation arrow, and `extra` (cobertura) renders
 * an expandable per-area list below. Actions are icon buttons with hover tooltips
 * that stop propagation so they never navigate the row.
 */
export type StepSummary = {
  // Shown next to the step name in the header (e.g. "31,56 ha").
  areaLabel?: ReactNode
  // Icon actions placed where the navigation chevron would be.
  actions?: ReactNode
  // Optional expandable content rendered below the header (cobertura areas).
  extra?: ReactNode
}

function IconAction({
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
  const color =
    tone === 'red'
      ? 'text-red-700 hover:bg-red-50'
      : 'text-forest-700 hover:bg-paper-100/60'
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      aria-label={label}
      title={label}
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition active:scale-95 ${color}`}
    >
      {children}
    </button>
  )
}

// Show/hide + edit + (optional) remove, as a compact icon group.
export function LayerActions({
  onEdit,
  onRemove,
  hidden,
  onToggleHidden,
}: {
  onEdit: () => void
  onRemove?: () => void
  hidden: boolean
  onToggleHidden: () => void
}) {
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <IconAction onClick={onToggleHidden} label={hidden ? 'Exibir' : 'Esconder'}>
        {hidden ? <EyeOffIcon /> : <EyeIcon />}
      </IconAction>
      <IconAction onClick={onEdit} label="Editar">
        <EditIcon />
      </IconAction>
      {onRemove && (
        <IconAction onClick={onRemove} label="Remover" tone="red">
          <TrashIcon />
        </IconAction>
      )}
    </div>
  )
}

// One row: a colored dot + label/area on the left, actions on the right.
export function LayerRow({
  color,
  label,
  actions,
}: {
  color?: string
  label: ReactNode
  actions: ReactNode
}) {
  return (
    <div className="flex items-center gap-2">
      {color && (
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
      )}
      <span className="min-w-0 flex-1 wrap-break-word text-[12px] text-forest-900">
        {label}
      </span>
      {actions}
    </div>
  )
}

// The step "extra": a native disclosure with one row per type (not per area) —
// all areas of a type collapse into a single line (count + combined ha) sharing
// one edit/hide pair. Editing a type opens the map mode where every area of that
// type is adjustable at once. No React state needed — <details> handles it.
export function LayerAreasList<T extends string>({
  polygons,
  limit,
  typeConfig,
  hiddenIds,
  info,
  onEditType,
  onToggleType,
}: {
  polygons: LayerPolygon<T>[]
  limit: LatLng[]
  typeConfig: (type: T) => LayerTypeConfig<T>
  hiddenIds: Set<string>
  // Summary info (e.g. "2 área(s) · 2,34 ha") shown right-aligned on the
  // "Ver áreas" line, so it has room instead of being truncated in the header.
  info?: ReactNode
  onEditType: (type: T) => void
  onToggleType: (type: T) => void
}) {
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-moss-500 transition hover:text-forest-700">
        <span className="transition group-open:rotate-180">
          <ChevronDownIcon />
        </span>
        Ver áreas
        {info != null && (
          <span className="ml-auto font-normal normal-case tracking-normal text-ink-600">
            {info}
          </span>
        )}
      </summary>
      <div className="mt-1.5 flex flex-col gap-1 border-l border-paper-100 pl-2">
        {groupByType(polygons).map(({ type, items }) => {
          const cfg = typeConfig(type)
          const total = items.reduce(
            (sum, p) => sum + clippedArea(p.vertices, limit),
            0,
          )
          const allHidden = items.every((p) => hiddenIds.has(p.id))
          return (
            <LayerRow
              key={type}
              color={cfg.color}
              label={
                <>
                  {cfg.label}
                  <span className="text-ink-600">
                    {' · '}
                    {items.length} {items.length === 1 ? 'área' : 'áreas'} ·{' '}
                    {formatArea(total)}
                  </span>
                </>
              }
              actions={
                <LayerActions
                  hidden={allHidden}
                  onEdit={() => onEditType(type)}
                  onToggleHidden={() => onToggleType(type)}
                />
              }
            />
          )
        })}
      </div>
    </details>
  )
}

function EyeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m2 2 20 20" />
      <path d="M6.7 6.7C3.9 8.3 2 12 2 12s3.5 7 10 7c2 0 3.7-.6 5.2-1.5" />
      <path d="M9.9 5.2A9.7 9.7 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.4 3.3" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </svg>
  )
}

function EditIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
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
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}
