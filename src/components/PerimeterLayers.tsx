import { useState } from 'react'
import { Polygon, Polyline, Marker, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { LatLng } from '../pages/propertyAreaReducer'
import {
  edgeLengths,
  formatLength,
  midpoint,
  nearestInsertIndex,
  nearestPointOnPolygon,
  pointInPolygon,
} from '../lib/geometry'

// Leaflet path layers take color values, not Tailwind classes. These mirror the
// palette tokens from src/index.css. The boundary is drawn in white (paper-50)
// over a dark casing (forest-900) for maximum, neutral contrast on any
// background; the fill is a translucent white for the same reason.
const STROKE = '#f4f1ea' // paper-50
const CASING = '#1b4332' // forest-900
const FILL = '#f4f1ea' // paper-50

export type PolygonColors = { stroke: string; casing: string; fill: string }

type PerimeterLayersProps = {
  vertices: LatLng[]
  closed: boolean
  selectedIndex: number | null
  editable: boolean
  onAddVertex: (coords: LatLng) => void
  onInsertVertex: (index: number, coords: LatLng) => void
  onSelectVertex: (index: number) => void
  onDragStart: () => void
  onDragVertex: (index: number, coords: LatLng) => void
  // Optional palette override (e.g. land-cover types); defaults to the white
  // boundary look.
  colors?: PolygonColors
  // When false, tapping the empty map adds/inserts nothing (only the vertex and
  // midpoint handles edit the shape). Used by group edit, where several shapes
  // are editable at once and a map tap must not touch all of them. Default true.
  allowMapAdd?: boolean
  // Optional containment: vertices may not leave this ring. Taps outside are
  // rejected (onRejectOutside) and drags snap to the nearest edge.
  constrainTo?: LatLng[]
  onRejectOutside?: () => void
}

// A 44px transparent hit area (touch-friendly) with a centered visible dot.
function vertexIcon(selected: boolean): L.DivIcon {
  const dot = selected
    ? 'h-5 w-5 border-[3px] border-white bg-earth-500'
    : 'h-3.5 w-3.5 border-2 border-white bg-forest-700'
  return L.divIcon({
    className: '',
    html: `<span class="flex h-11 w-11 cursor-grab items-center justify-center active:cursor-grabbing"><span class="block rounded-full shadow ${dot}"></span></span>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  })
}

// A small pill near the segment midpoint (non-interactive). Nudged up so it
// clears the ghost midpoint handle that sits at the exact midpoint.
function edgeLabelIcon(text: string): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<span style="transform:translate(-50%,calc(-50% - 22px))" class="inline-block whitespace-nowrap rounded-full bg-forest-900/85 px-1.5 py-0.5 text-[10px] font-medium text-paper-50 shadow">${text}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  })
}

// The ghost handle at each edge midpoint: a small, faint dot (smaller than a
// real vertex so it reads as secondary). Dragging it promotes it into a real
// corner; a 40px transparent hit area keeps it finger-friendly.
function midpointIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<span class="flex h-10 w-10 cursor-grab items-center justify-center active:cursor-grabbing"><span class="block h-2.5 w-2.5 rounded-full border border-white/80 bg-forest-700/60 shadow"></span></span>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  })
}

// Tapping empty map adds the next vertex (only while editing an open ring).
function AddOnClick({ onAdd }: { onAdd: (coords: LatLng) => void }) {
  useMapEvents({
    click: (e) => onAdd([e.latlng.lat, e.latlng.lng]),
  })
  return null
}

// The segments that should carry a length label: consecutive pairs, plus the
// closing edge when the ring is closed.
function labelledEdges(
  vertices: LatLng[],
  closed: boolean,
): { mid: LatLng; text: string }[] {
  const lengths = edgeLengths(vertices, closed)
  return lengths.map((length, i) => {
    const from = vertices[i]
    const to = vertices[(i + 1) % vertices.length]
    return { mid: midpoint(from, to), text: formatLength(length) }
  })
}

// Each edge's midpoint plus the array index a vertex should be spliced into to
// land on that edge. For the closing edge (last, when closed) that index is the
// array length, which appends — keeping the ring order correct.
function insertableEdges(
  vertices: LatLng[],
  closed: boolean,
): { mid: LatLng; insertAt: number }[] {
  const count = closed ? vertices.length : vertices.length - 1
  const edges: { mid: LatLng; insertAt: number }[] = []
  for (let i = 0; i < count; i++) {
    const to = vertices[(i + 1) % vertices.length]
    edges.push({ mid: midpoint(vertices[i], to), insertAt: i + 1 })
  }
  return edges
}

/**
 * The drawn boundary as Leaflet layers (rendered inside the persistent map):
 * the polyline/polygon, per-edge length pills, and draggable vertex handles.
 * Adding happens by tapping the map while the ring is open and editable.
 *
 * Live drag preview is state-driven: the dragged handle's own `position` prop is
 * left untouched (so Leaflet's Draggable moves it freely, never fighting a
 * setLatLng), while the shape and labels redraw from the previewed vertices.
 */
export function PerimeterLayers({
  vertices,
  closed,
  selectedIndex,
  editable,
  onAddVertex,
  onInsertVertex,
  onSelectVertex,
  onDragStart,
  onDragVertex,
  colors,
  constrainTo,
  onRejectOutside,
  allowMapAdd = true,
}: PerimeterLayersProps) {
  const stroke = colors?.stroke ?? STROKE
  const casing = colors?.casing ?? CASING
  const fill = colors?.fill ?? FILL

  // In-progress vertex move (drives the live shape preview). A midpoint drag is
  // NOT tracked in state: re-rendering mid-drag would recompute the ghost's
  // position (a fresh array) and react-leaflet would yank it back, fighting the
  // drag. So the midpoint just commits the new corner on release.
  const [vertexDrag, setVertexDrag] = useState<{
    index: number
    coords: LatLng
  } | null>(null)

  // Keep a point inside the optional containment ring: returns it unchanged when
  // inside (or unconstrained), otherwise the nearest point on the boundary.
  function clamp(coords: LatLng): LatLng {
    if (!constrainTo || constrainTo.length < 3) return coords
    return pointInPolygon(coords, constrainTo)
      ? coords
      : nearestPointOnPolygon(coords, constrainTo)
  }

  function isInside(coords: LatLng): boolean {
    if (!constrainTo || constrainTo.length < 3) return true
    return pointInPolygon(coords, constrainTo)
  }

  // The vertices to draw the shape/labels from, with any in-progress vertex drag
  // applied so the outline tracks the handle live.
  const shapeVertices = vertexDrag
    ? vertices.map((v, i) => (i === vertexDrag.index ? vertexDrag.coords : v))
    : vertices

  const canAdd = editable && allowMapAdd

  function handleMapClick(coords: LatLng) {
    // Containment: a tap outside the allowed ring adds nothing (with a hint).
    if (!isInside(coords)) {
      onRejectOutside?.()
      return
    }
    if (closed) {
      onInsertVertex(nearestInsertIndex(vertices, coords, closed), coords)
    } else {
      onAddVertex(coords)
    }
  }

  return (
    <>
      {canAdd && <AddOnClick onAdd={handleMapClick} />}

      {/* Shape: filled polygon once closed, open polyline while drawing. Each is
          drawn twice — a wider dark casing underneath, the line on top — for
          contrast on any background. Non-interactive so map taps still reach
          AddOnClick (and the insert/vertex handles). */}
      {closed && shapeVertices.length >= 3 ? (
        <>
          <Polygon
            positions={shapeVertices}
            interactive={false}
            pathOptions={{ color: casing, weight: 7, fill: false }}
          />
          <Polygon
            positions={shapeVertices}
            interactive={false}
            pathOptions={{ color: stroke, weight: 3.5, fillColor: fill, fillOpacity: 0.25 }}
          />
        </>
      ) : (
        shapeVertices.length >= 2 && (
          <>
            <Polyline
              positions={shapeVertices}
              interactive={false}
              pathOptions={{ color: casing, weight: 7 }}
            />
            <Polyline
              positions={shapeVertices}
              interactive={false}
              pathOptions={{ color: stroke, weight: 3.5 }}
            />
          </>
        )
      )}

      {/* Per-edge length labels (follow the previewed shape). */}
      {labelledEdges(shapeVertices, closed).map((edge, i) => (
        <Marker
          key={`edge-${i}`}
          position={edge.mid}
          icon={edgeLabelIcon(edge.text)}
          interactive={false}
          keyboard={false}
        />
      ))}

      {/* Ghost midpoint handles: dragging one splits that edge into a real corner
          (committed once, on release). */}
      {editable &&
        insertableEdges(shapeVertices, closed).map((edge) => (
          <Marker
            key={`insert-${edge.insertAt}`}
            position={edge.mid}
            icon={midpointIcon()}
            draggable
            keyboard={false}
            eventHandlers={{
              // No state update during the drag — Leaflet owns the ghost's
              // motion; the new corner is committed on release.
              dragend: (e) => {
                const { lat, lng } = (e.target as L.Marker).getLatLng()
                onInsertVertex(edge.insertAt, clamp([lat, lng]))
              },
            }}
          />
        ))}

      {/* Vertex handles: draggable to move, tap to select. The dragged handle's
          position prop is left at its original spot during the drag so Leaflet's
          Draggable owns the motion; the shape follows via state. */}
      {editable &&
        vertices.map((vertex, i) => (
          <Marker
            key={`vertex-${i}`}
            position={vertex}
            icon={vertexIcon(selectedIndex === i)}
            draggable
            eventHandlers={{
              click: () => onSelectVertex(i),
              dragstart: () => onDragStart(),
              drag: (e) => {
                const { lat, lng } = (e.target as L.Marker).getLatLng()
                setVertexDrag({ index: i, coords: [lat, lng] })
              },
              dragend: (e) => {
                const { lat, lng } = (e.target as L.Marker).getLatLng()
                setVertexDrag(null)
                onDragVertex(i, clamp([lat, lng]))
              },
            }}
          />
        ))}
    </>
  )
}
