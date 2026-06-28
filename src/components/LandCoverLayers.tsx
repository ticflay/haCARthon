import { Fragment } from 'react'
import { Polygon } from 'react-leaflet'
import type { LatLng } from '../pages/propertyAreaReducer'
import type { LayerPolygon } from '../lib/delimitationDraft'
import type { LayerTypeConfig } from '../lib/coverTypes'
import { bufferLine, clipRings, outsideLimit } from '../lib/geometry'
import { PerimeterLayers, type PolygonColors } from './PerimeterLayers'
import type { UseTypedLayer } from '../hooks/useLandCover'

const LIMIT_STROKE = '#f4f1ea' // paper-50
const LIMIT_CASING = '#1b4332' // forest-900
// The excess that sits outside the limit (cut on save), flagged in red.
const OUTSIDE_STROKE = '#dc2626' // red-600
const OUTSIDE_FILL = '#ef4444' // red-500

function colorsFor<T extends string>(
  cfg: LayerTypeConfig<T>,
): PolygonColors {
  // Dark casing keeps the colored line readable over satellite imagery.
  return { stroke: cfg.color, casing: LIMIT_CASING, fill: cfg.fill }
}

type LandCoverLayersProps<T extends string> = {
  limit: LatLng[]
  ctl: UseTypedLayer<T>
  // Resolves a polygon type to its colors/labels.
  typeConfig: (type: T) => LayerTypeConfig<T>
  // When true, the active polygon is shown read-only (no add/drag) — e.g. in
  // review or while the location helper navigates the map.
  frozen?: boolean
  // Saved polygons whose id is in here are hidden from the map.
  hiddenIds?: Set<string>
  // When true, the limit outline is not drawn (the limit layer is hidden).
  limitHidden?: boolean
}

/**
 * The typed-polygon layers over the persistent map: the limit as a static
 * outline, every saved polygon filled in its type color, and (while editing) the
 * active polygon as an editable, limit-constrained layer. Used for both the
 * land-cover and administrative-easement steps.
 */
export function LandCoverLayers<T extends string>({
  limit,
  ctl,
  typeConfig,
  frozen = false,
  hiddenIds,
  limitHidden = false,
}: LandCoverLayersProps<T>) {
  return (
    <>
      {/* Limit outline — static, no edge labels (less clutter than the editor). */}
      {limit.length >= 3 && !limitHidden && (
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

      {/* Saved polygons (all except the one being edited or hidden). Drawn
          clipped to the limit (read-only), unless they belong to the type being
          group-edited — those render with draggable handles, all at once. */}
      {ctl.polygons
        .filter((p) => p.id !== ctl.activeId && !hiddenIds?.has(p.id))
        .map((p) => {
          const inGroup =
            !frozen && ctl.groupType != null && p.type === ctl.groupType
          if (inGroup) {
            return (
              <GroupEditShape
                key={p.id}
                polygon={p}
                limit={limit}
                colors={colorsFor(typeConfig(p.type))}
                ctl={ctl}
              />
            )
          }
          return (
            <LayerShape key={p.id} polygon={p} limit={limit} typeConfig={typeConfig} />
          )
        })}

      {/* The active item being drawn/edited, in its type color. Drawing is free
          (points may go outside the limit); the excess is flagged red and trimmed
          to the limit when saved. Line types also preview their buffered corridor. */}
      {ctl.isEditing && ctl.activeType && (
        <ActiveEditing
          ctl={ctl}
          limit={limit}
          colors={colorsFor(typeConfig(ctl.activeType))}
          frozen={frozen}
        />
      )}
    </>
  )
}

function ActiveEditing<T extends string>({
  ctl,
  limit,
  colors,
  frozen,
}: {
  ctl: UseTypedLayer<T>
  limit: LatLng[]
  colors: PolygonColors
  frozen: boolean
}) {
  const isLine = ctl.activeGeometry === 'line'
  // For a line, the area that matters is the buffered corridor; for a polygon it
  // is the drawn ring itself.
  const corridor = isLine ? bufferLine(ctl.editor.vertices, ctl.activeWidth) : []
  const filled = isLine ? corridor : ctl.editor.vertices

  return (
    <>
      {/* Buffered corridor preview (line types only). */}
      {isLine && corridor.length >= 3 && (
        <Polygon
          positions={corridor}
          interactive={false}
          pathOptions={{
            color: colors.stroke,
            weight: 2,
            fillColor: colors.fill,
            fillOpacity: 0.3,
          }}
        />
      )}

      {/* Excess outside the limit (cut on save), in red. */}
      {limit.length >= 3 &&
        outsideLimit(filled, limit).map((ring, i) => (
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

      {/* The editable geometry: a closed ring for polygons, an open polyline (the
          centerline) for line corridors. */}
      <PerimeterLayers
        vertices={ctl.editor.vertices}
        closed={isLine ? false : ctl.editor.closed}
        selectedIndex={ctl.editor.selectedIndex}
        editable={!frozen}
        onAddVertex={ctl.editor.addVertex}
        onInsertVertex={ctl.editor.insertVertex}
        onSelectVertex={ctl.editor.select}
        onDragStart={ctl.editor.startDrag}
        onDragVertex={ctl.editor.dragVertex}
        colors={colors}
      />
    </>
  )
}

// A saved area rendered editable as part of a group edit: its vertices (a
// polygon ring, or a line's centerline) are draggable all at once. Tapping the
// empty map adds nothing here (allowMapAdd off) — only the handles edit it. Line
// items also preview their buffered corridor, and excess outside the limit shows
// in red, mirroring the single-item editor.
function GroupEditShape<T extends string>({
  polygon,
  limit,
  colors,
  ctl,
}: {
  polygon: LayerPolygon<T>
  limit: LatLng[]
  colors: PolygonColors
  ctl: UseTypedLayer<T>
}) {
  const isLine = !!polygon.line
  const verts = polygon.line ?? polygon.vertices
  const corridor = isLine
    ? bufferLine(verts, polygon.widthMeters ?? 10)
    : verts
  const selectedIndex =
    ctl.groupSelected?.id === polygon.id ? ctl.groupSelected.index : null

  return (
    <>
      {/* Buffered corridor preview (line items only). */}
      {isLine && corridor.length >= 3 && (
        <Polygon
          positions={corridor}
          interactive={false}
          pathOptions={{
            color: colors.stroke,
            weight: 2,
            fillColor: colors.fill,
            fillOpacity: 0.3,
          }}
        />
      )}

      {/* Excess outside the limit (cut on display), in red. */}
      {limit.length >= 3 &&
        outsideLimit(corridor, limit).map((ring, i) => (
          <Polygon
            key={`${polygon.id}-outside-${i}`}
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
        vertices={verts}
        closed={!isLine}
        selectedIndex={selectedIndex}
        editable
        allowMapAdd={false}
        onAddVertex={() => {}}
        onInsertVertex={(index, coords) =>
          ctl.insertGroupVertex(polygon.id, index, coords)
        }
        onSelectVertex={(index) => ctl.selectGroupVertex(polygon.id, index)}
        onDragStart={ctl.dragGroupStart}
        onDragVertex={(index, coords) =>
          ctl.dragGroupVertex(polygon.id, index, coords)
        }
        colors={colors}
      />
    </>
  )
}

// Draws a saved area clipped to the limit (only the inside part shows; the drawn
// excess is preserved in data and reappears when editing).
function LayerShape<T extends string>({
  polygon,
  limit,
  typeConfig,
}: {
  polygon: LayerPolygon<T>
  limit: LatLng[]
  typeConfig: (type: T) => LayerTypeConfig<T>
}) {
  const c = typeConfig(polygon.type)
  const rings = clipRings(polygon.vertices, limit)
  return (
    <>
      {rings.map((ring, i) => (
        <Fragment key={`${polygon.id}-${i}`}>
          <Polygon
            positions={ring}
            interactive={false}
            pathOptions={{ color: LIMIT_CASING, weight: 4, fill: false }}
          />
          <Polygon
            positions={ring}
            interactive={false}
            pathOptions={{ color: c.color, weight: 2, fillColor: c.fill, fillOpacity: 0.35 }}
          />
        </Fragment>
      ))}
    </>
  )
}
