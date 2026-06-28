import type { ReactNode } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'
import type {
  CoverPolygon,
  CoverType,
  ServidaoPolygon,
  ServidaoType,
} from '../lib/delimitationDraft'
import { coverTypeConfig, groupByType, type LayerTypeConfig } from '../lib/coverTypes'
import type { LayerPolygon } from '../lib/delimitationDraft'
import { servidaoTypeConfig } from '../lib/servidaoTypes'
import { clippedArea, formatArea, polygonAreaSquareMeters } from '../lib/geometry'
import { StepPanelShell } from './StepPanelShell'
import { LayerActions, LayerRow } from './LayerSummaries'

// Visibility + per-layer actions, shared with the page so review mirrors the map.
// Cover/servidão act per type (all areas of a type at once); limit/sede are
// singletons.
export type LayerControls = {
  hidden: Set<string>
  onToggleHidden: (key: string) => void
  onEditLimit: () => void
  onEditSede: () => void
  onRemoveSede: () => void
  onEditCoverType: (type: CoverType) => void
  onToggleCoverType: (type: CoverType) => void
  onEditServidaoType: (type: ServidaoType) => void
  onToggleServidaoType: (type: ServidaoType) => void
}

type ReviewPanelProps = {
  limit: LatLng[]
  homestead: LatLng | null
  coverPolygons: CoverPolygon[]
  servidaoPolygons: ServidaoPolygon[]
  onBack: () => void
  layers: LayerControls
}

/**
 * The full review: every layer listed with its area (in ha, clipped to the
 * limit) and the same edit / remove / show-hide actions used elsewhere. This is
 * the only place the whole-survey overview appears on mobile.
 */
export function ReviewPanel({
  limit,
  homestead,
  coverPolygons,
  servidaoPolygons,
  onBack,
  layers,
}: ReviewPanelProps) {
  const back = (
    <button
      type="button"
      onClick={onBack}
      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
    >
      <BackIcon />
      Voltar
    </button>
  )

  return (
    <StepPanelShell badge="Resumo" title="Revisão" compactActions={back}>
      <ReviewBody
        limit={limit}
        homestead={homestead}
        coverPolygons={coverPolygons}
        servidaoPolygons={servidaoPolygons}
        layers={layers}
        back={back}
      />
    </StepPanelShell>
  )
}

function ReviewBody({
  limit,
  homestead,
  coverPolygons,
  servidaoPolygons,
  layers,
  back,
}: {
  limit: LatLng[]
  homestead: LatLng | null
  coverPolygons: CoverPolygon[]
  servidaoPolygons: ServidaoPolygon[]
  layers: LayerControls
  back: ReactNode
}) {
  const limitArea = limit.length >= 3 ? polygonAreaSquareMeters(limit) : 0

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-lg font-semibold text-forest-900">
          Revisão do levantamento
        </h2>
        <p className="text-[13px] leading-relaxed text-ink-600">
          Confira as camadas coletadas. Edite, remova ou esconda cada uma — as
          áreas estão em hectares, já recortadas ao limite.
        </p>
      </div>

      {/* Limite */}
      <Section title="Limite do imóvel">
        {limit.length >= 3 ? (
          <LayerRow
            label={<span className="font-medium">{formatArea(limitArea)}</span>}
            actions={
              <LayerActions
                hidden={layers.hidden.has('limite')}
                onEdit={layers.onEditLimit}
                onToggleHidden={() => layers.onToggleHidden('limite')}
              />
            }
          />
        ) : (
          <Empty>Limite não definido.</Empty>
        )}
      </Section>

      {/* Sede */}
      <Section title="Sede do imóvel">
        {homestead ? (
          <LayerRow
            label={<span className="text-ink-600">Ponto da sede</span>}
            actions={
              <LayerActions
                hidden={layers.hidden.has('sede')}
                onEdit={layers.onEditSede}
                onToggleHidden={() => layers.onToggleHidden('sede')}
              />
            }
          />
        ) : (
          <Empty>Sede não marcada.</Empty>
        )}
      </Section>

      {/* Cobertura — agrupada por tipo (todas as áreas do tipo juntas). */}
      <Section title="Cobertura do solo">
        {coverPolygons.length === 0 ? (
          <Empty>Nenhuma área de cobertura.</Empty>
        ) : (
          <div className="flex flex-col gap-1.5">
            {groupByType(coverPolygons).map(({ type, items }) => (
              <TypeRow
                key={type}
                cfg={coverTypeConfig(type)}
                items={items}
                limit={limit}
                hidden={layers.hidden}
                onEdit={() => layers.onEditCoverType(type)}
                onToggleHidden={() => layers.onToggleCoverType(type)}
              />
            ))}
          </div>
        )}
      </Section>

      {/* Servidão administrativa — agrupada por tipo (opcional). */}
      <Section title="Servidão Administrativa">
        {servidaoPolygons.length === 0 ? (
          <Empty>Nenhuma servidão.</Empty>
        ) : (
          <div className="flex flex-col gap-1.5">
            {groupByType(servidaoPolygons).map(({ type, items }) => (
              <TypeRow
                key={type}
                cfg={servidaoTypeConfig(type)}
                items={items}
                limit={limit}
                hidden={layers.hidden}
                onEdit={() => layers.onEditServidaoType(type)}
                onToggleHidden={() => layers.onToggleServidaoType(type)}
              />
            ))}
          </div>
        )}
      </Section>

      {back}
    </div>
  )
}

// One grouped row: a type's combined area + count, with a single edit/hide pair
// acting on every area of that type.
function TypeRow<T extends string>({
  cfg,
  items,
  limit,
  hidden,
  onEdit,
  onToggleHidden,
}: {
  cfg: LayerTypeConfig<T>
  items: LayerPolygon<T>[]
  limit: LatLng[]
  hidden: Set<string>
  onEdit: () => void
  onToggleHidden: () => void
}) {
  const total = items.reduce(
    (sum, p) => sum + clippedArea(p.vertices, limit),
    0,
  )
  const allHidden = items.every((p) => hidden.has(p.id))
  return (
    <LayerRow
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
          onEdit={onEdit}
          onToggleHidden={onToggleHidden}
        />
      }
    />
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-paper-100 p-3">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500">
        {title}
      </p>
      {children}
    </div>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-[13px] text-ink-600">{children}</p>
}

function BackIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  )
}
