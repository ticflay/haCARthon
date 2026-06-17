import { useRef } from 'react'
import { Polygon, Polyline, Marker, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { LatLng } from '../pages/propertyAreaReducer'
import { edgeLengths, formatLength, midpoint } from '../lib/geometry'

// Leaflet path layers take color values, not Tailwind classes. These mirror the
// palette tokens from src/index.css. The boundary is drawn in white (paper-50)
// over a dark casing (forest-900) for maximum, neutral contrast on any
// background; the fill is a translucent white for the same reason.
const STROKE = '#f4f1ea' // paper-50
const CASING = '#1b4332' // forest-900
const FILL = '#f4f1ea' // paper-50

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
}

// A 44px transparent hit area (touch-friendly) with a centered visible dot.
function vertexIcon(selected: boolean): L.DivIcon {
  const dot = selected
    ? 'h-5 w-5 border-[3px] border-white bg-earth-500'
    : 'h-3.5 w-3.5 border-2 border-white bg-forest-700'
  return L.divIcon({
    className: '',
    html: `<span class="flex h-11 w-11 items-center justify-center"><span class="block rounded-full shadow ${dot}"></span></span>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  })
}

// A small pill near the segment midpoint (non-interactive). Nudged up so it
// clears the "+" insert handle that sits at the exact midpoint.
function edgeLabelIcon(text: string): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<span style="transform:translate(-50%,calc(-50% - 24px))" class="inline-block whitespace-nowrap rounded-full bg-forest-900/85 px-1.5 py-0.5 text-[10px] font-medium text-paper-50 shadow">${text}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  })
}

// The "+" handle shown at each edge midpoint: tap to insert a vertex there.
// Smaller/lighter than a real vertex so it reads as a secondary affordance,
// but with a 40px hit area for the finger.
function midpointIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<span class="flex h-10 w-10 items-center justify-center"><span class="flex h-5 w-5 items-center justify-center rounded-full border-2 border-dashed border-forest-700 bg-paper-50/85 text-forest-700 shadow"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span></span>`,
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
}: PerimeterLayersProps) {
  const canAdd = editable && !closed
  // Refs to the Leaflet layers so a drag can update them imperatively, without
  // a React re-render (a re-render would reset `positions` and fight Leaflet).
  const shapeRef = useRef<L.Polyline | L.Polygon | null>(null)
  const casingRef = useRef<L.Polyline | L.Polygon | null>(null)
  const edgeRefs = useRef<(L.Marker | null)[]>([])
  const insertRefs = useRef<(L.Marker | null)[]>([])

  // Live-update the shape (and its casing), edge labels and the "+" insert
  // handles as a vertex is dragged, so everything tracks the outline before
  // dropping. State is committed on dragend.
  function previewDrag(index: number, coords: LatLng) {
    const next = vertices.map((v, i) => (i === index ? coords : v))
    shapeRef.current?.setLatLngs(next)
    casingRef.current?.setLatLngs(next)
    labelledEdges(next, closed).forEach((edge, i) => {
      const marker = edgeRefs.current[i]
      if (!marker) return
      marker.setLatLng(edge.mid)
      marker.setIcon(edgeLabelIcon(edge.text))
    })
    insertableEdges(next, closed).forEach((edge, i) => {
      insertRefs.current[i]?.setLatLng(edge.mid)
    })
  }

  return (
    <>
      {canAdd && <AddOnClick onAdd={onAddVertex} />}

      {/* Shape: filled polygon once closed, open polyline while drawing. Each
          is drawn twice — a wider dark casing underneath, the ocre line on top —
          for contrast on any background. Non-interactive so map taps still reach
          AddOnClick (and the insert/vertex handles). */}
      {closed && vertices.length >= 3 ? (
        <>
          <Polygon
            ref={(l) => {
              casingRef.current = l
            }}
            positions={vertices}
            interactive={false}
            pathOptions={{ color: CASING, weight: 7, fill: false }}
          />
          <Polygon
            ref={(l) => {
              shapeRef.current = l
            }}
            positions={vertices}
            interactive={false}
            pathOptions={{ color: STROKE, weight: 3.5, fillColor: FILL, fillOpacity: 0.25 }}
          />
        </>
      ) : (
        vertices.length >= 2 && (
          <>
            <Polyline
              ref={(l) => {
                casingRef.current = l
              }}
              positions={vertices}
              interactive={false}
              pathOptions={{ color: CASING, weight: 7 }}
            />
            <Polyline
              ref={(l) => {
                shapeRef.current = l
              }}
              positions={vertices}
              interactive={false}
              pathOptions={{ color: STROKE, weight: 3.5 }}
            />
          </>
        )
      )}

      {/* Per-edge length labels. */}
      {labelledEdges(vertices, closed).map((edge, i) => (
        <Marker
          key={`edge-${i}`}
          ref={(m) => {
            edgeRefs.current[i] = m
          }}
          position={edge.mid}
          icon={edgeLabelIcon(edge.text)}
          interactive={false}
          keyboard={false}
        />
      ))}

      {/* Insert handles: a "+" at each edge midpoint. Tapping splits that edge
          with a new vertex (selected, so it can be dragged into place). */}
      {editable &&
        insertableEdges(vertices, closed).map((edge, i) => (
          <Marker
            key={`insert-${edge.insertAt}`}
            ref={(m) => {
              insertRefs.current[i] = m
            }}
            position={edge.mid}
            icon={midpointIcon()}
            keyboard={false}
            eventHandlers={{
              click: () => onInsertVertex(edge.insertAt, edge.mid),
            }}
          />
        ))}

      {/* Vertex handles: draggable to move, tap to select. */}
      {vertices.map((vertex, i) => (
        <Marker
          key={`vertex-${i}`}
          position={vertex}
          icon={vertexIcon(selectedIndex === i)}
          draggable={editable}
          eventHandlers={{
            click: () => onSelectVertex(i),
            // Snapshot once for undo at the start of the drag.
            dragstart: () => onDragStart(),
            // Update the shape/labels live (imperatively, no re-render)...
            drag: (e) => {
              const { lat, lng } = (e.target as L.Marker).getLatLng()
              previewDrag(i, [lat, lng])
            },
            // ...and commit the new vertex to state on release.
            dragend: (e) => {
              const { lat, lng } = (e.target as L.Marker).getLatLng()
              onDragVertex(i, [lat, lng])
            },
          }}
        />
      ))}
    </>
  )
}
