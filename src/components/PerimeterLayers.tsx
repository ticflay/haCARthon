import { useRef } from 'react'
import { Polygon, Polyline, Marker, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { LatLng } from '../pages/propertyAreaReducer'
import { edgeLengths, formatLength, midpoint, nearestInsertIndex } from '../lib/geometry'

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
  // The ring auto-closes at 3 points, but tapping the map keeps adding corners
  // (on the closing edge) — so adding stays available the whole time editing.
  const canAdd = editable
  // Refs to the Leaflet layers so a drag can update them imperatively, without
  // a React re-render (a re-render would reset `positions` and fight Leaflet).
  const shapeRef = useRef<L.Polyline | L.Polygon | null>(null)
  const casingRef = useRef<L.Polyline | L.Polygon | null>(null)
  const edgeRefs = useRef<(L.Marker | null)[]>([])
  const insertRefs = useRef<(L.Marker | null)[]>([])

  // Live-update the shape (and its casing), edge labels and the midpoint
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

  // Tapping the map adds a corner. While still an open line (< 3 points) it's
  // appended in drawing order; once the ring is closed the new point is spliced
  // into the edge nearest the tap, so it lands between its closest neighbours
  // instead of dangling off the last vertex.
  function handleMapClick(coords: LatLng) {
    if (closed) {
      onInsertVertex(nearestInsertIndex(vertices, coords, closed), coords)
    } else {
      onAddVertex(coords)
    }
  }

  // Live-update the shape while a ghost midpoint is dragged: splice the dragged
  // position into the ring at `insertAt` so the outline shows the new corner
  // forming. State is committed (a single INSERT) on dragend, which re-renders
  // the real vertex and the fresh midpoints on either side.
  function previewInsert(insertAt: number, coords: LatLng) {
    const next = [...vertices]
    next.splice(insertAt, 0, coords)
    shapeRef.current?.setLatLngs(next)
    casingRef.current?.setLatLngs(next)
  }

  return (
    <>
      {canAdd && <AddOnClick onAdd={handleMapClick} />}

      {/* Shape: filled polygon once closed, open polyline while drawing. Each
          is drawn twice — a wider dark casing underneath, the ocre line on top —
          for contrast on any background. Non-interactive so map taps still reach
          AddOnClick (and the insert/vertex handles). */}
      {vertices.length >= 3 ? (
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

      {/* Ghost midpoint handles: a faint dot at each edge midpoint. Dragging one
          splits that edge into a real corner (committed once, on release), and
          new midpoints appear on either side. */}
      {editable &&
        insertableEdges(vertices, closed).map((edge, i) => (
          <Marker
            key={`insert-${edge.insertAt}`}
            ref={(m) => {
              insertRefs.current[i] = m
            }}
            position={edge.mid}
            icon={midpointIcon()}
            draggable
            keyboard={false}
            eventHandlers={{
              drag: (e) => {
                const { lat, lng } = (e.target as L.Marker).getLatLng()
                previewInsert(edge.insertAt, [lat, lng])
              },
              dragend: (e) => {
                const { lat, lng } = (e.target as L.Marker).getLatLng()
                onInsertVertex(edge.insertAt, [lat, lng])
              },
            }}
          />
        ))}

      {/* Vertex handles: draggable to move, tap to select. Hidden once the
          perimeter is confirmed, so the boundary reads as finalized — just the
          outline. They return when the user taps "Editar limite". */}
      {editable &&
        vertices.map((vertex, i) => (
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
