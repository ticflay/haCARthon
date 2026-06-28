import { Polygon } from 'react-leaflet'
import type { LatLng } from '../pages/propertyAreaReducer'
import type { CoverPolygon, CoverType } from '../lib/delimitationDraft'
import { coverTypeConfig } from '../lib/coverTypes'
import { outsideLimit } from '../lib/geometry'
import { PerimeterLayers, type PolygonColors } from './PerimeterLayers'
import type { UseLandCover } from '../hooks/useLandCover'

const LIMIT_STROKE = '#f4f1ea' // paper-50
const LIMIT_CASING = '#1b4332' // forest-900
// The excess that sits outside the limit (cut on save), flagged in red.
const OUTSIDE_STROKE = '#dc2626' // red-600
const OUTSIDE_FILL = '#ef4444' // red-500

function colorsFor(type: CoverType): PolygonColors {
  const c = coverTypeConfig(type)
  // Dark casing keeps the colored line readable over satellite imagery.
  return { stroke: c.color, casing: LIMIT_CASING, fill: c.fill }
}

type LandCoverLayersProps = {
  limit: LatLng[]
  ctl: UseLandCover
  // When true, the active polygon is shown read-only (no add/drag) — e.g. in
  // review or while the location helper navigates the map.
  frozen?: boolean
}

/**
 * The land-cover layers over the persistent map: the limit as a static outline,
 * every saved cover polygon filled in its type color, and (while editing) the
 * active polygon as an editable, limit-constrained layer.
 */
export function LandCoverLayers({
  limit,
  ctl,
  frozen = false,
}: LandCoverLayersProps) {
  return (
    <>
      {/* Limit outline — static, no edge labels (less clutter than the editor). */}
      {limit.length >= 3 && (
        <>
          <Polygon
            positions={limit}
            interactive={false}
            pathOptions={{ color: LIMIT_CASING, weight: 6, fill: false }}
          />
          <Polygon
            positions={limit}
            interactive={false}
            pathOptions={{
              color: LIMIT_STROKE,
              weight: 3,
              fillColor: LIMIT_STROKE,
              fillOpacity: 0.18,
            }}
          />
        </>
      )}

      {/* Saved cover polygons (all except the one currently being edited). */}
      {ctl.polygons
        .filter((p) => p.id !== ctl.activeId)
        .map((p) => (
          <CoverShape key={p.id} polygon={p} />
        ))}

      {/* The active polygon being drawn/edited, in its type color. Drawing is
          free (points may go outside the limit); the excess is flagged red below
          and trimmed to the limit when the area is saved. */}
      {ctl.isEditing && ctl.activeType && (
        <>
          {limit.length >= 3 &&
            outsideLimit(ctl.editor.vertices, limit).map((ring, i) => (
              <Polygon
                key={`outside-${i}`}
                positions={ring}
                interactive={false}
                pathOptions={{
                  color: OUTSIDE_STROKE,
                  weight: 2,
                  dashArray: '5 5',
                  fillColor: OUTSIDE_FILL,
                  fillOpacity: 0.45,
                }}
              />
            ))}
          <PerimeterLayers
            vertices={ctl.editor.vertices}
            closed={ctl.editor.closed}
            selectedIndex={ctl.editor.selectedIndex}
            editable={!frozen}
            onAddVertex={ctl.editor.addVertex}
            onInsertVertex={ctl.editor.insertVertex}
            onSelectVertex={ctl.editor.select}
            onDragStart={ctl.editor.startDrag}
            onDragVertex={ctl.editor.dragVertex}
            colors={colorsFor(ctl.activeType)}
          />
        </>
      )}
    </>
  )
}

function CoverShape({ polygon }: { polygon: CoverPolygon }) {
  if (polygon.vertices.length < 3) return null
  const c = coverTypeConfig(polygon.type)
  return (
    <>
      <Polygon
        positions={polygon.vertices}
        interactive={false}
        pathOptions={{ color: LIMIT_CASING, weight: 4, fill: false }}
      />
      <Polygon
        positions={polygon.vertices}
        interactive={false}
        pathOptions={{ color: c.color, weight: 2, fillColor: c.fill, fillOpacity: 0.35 }}
      />
    </>
  )
}
