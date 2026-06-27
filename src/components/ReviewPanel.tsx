import type { ReactNode } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'
import type { CoverPolygon } from '../lib/delimitationDraft'
import { COVER_TYPES } from '../lib/coverTypes'
import { formatArea, polygonAreaSquareMeters } from '../lib/geometry'
import { StepPanelShell } from './StepPanelShell'

type ReviewPanelProps = {
  limit: LatLng[]
  homestead: LatLng | null
  coverPolygons: CoverPolygon[]
  onBack: () => void
}

/**
 * A read-only summary of the survey so far (limit area, homestead, land-cover
 * totals). Placeholder for the full review/export flow.
 */
export function ReviewPanel({ limit, homestead, coverPolygons, onBack }: ReviewPanelProps) {
  const back = (
    <button
      type="button"
      onClick={onBack}
      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-paper-100 px-4 py-2.5 text-sm font-medium text-forest-700 transition hover:bg-paper-100/60 active:scale-[0.99]"
    >
      <BackIcon />
      Voltar para a cobertura
    </button>
  )

  return (
    <StepPanelShell badge="Resumo" title="Revisão" compactActions={back}>
      <ReviewBody
        limit={limit}
        homestead={homestead}
        coverPolygons={coverPolygons}
        back={back}
      />
    </StepPanelShell>
  )
}

function ReviewBody({
  limit,
  homestead,
  coverPolygons,
  back,
}: {
  limit: LatLng[]
  homestead: LatLng | null
  coverPolygons: CoverPolygon[]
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
          Confira o que foi coletado. A revisão completa e a exportação chegam em
          breve.
        </p>
      </div>

      <Row label="Limite do imóvel" value={formatArea(limitArea)} />
      <Row
        label="Sede do imóvel"
        value={homestead ? 'Marcada' : 'Não marcada'}
      />

      <div className="rounded-xl border border-paper-100 p-3">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500">
          Cobertura do solo
        </p>
        <div className="flex flex-col gap-1.5">
          {COVER_TYPES.map((t) => {
            const items = coverPolygons.filter((p) => p.type === t.id)
            const area = items.reduce(
              (sum, p) => sum + polygonAreaSquareMeters(p.vertices),
              0,
            )
            return (
              <div key={t.id} className="flex items-center gap-2 text-[13px]">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: t.color }}
                />
                <span className="flex-1 text-forest-900">{t.label}</span>
                <span className="text-ink-600">
                  {items.length > 0 ? formatArea(area) : '—'}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {back}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-forest-600/8 px-3 py-2.5">
      <span className="text-[13px] text-ink-600">{label}</span>
      <span className="font-display text-sm font-semibold text-forest-900">
        {value}
      </span>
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
