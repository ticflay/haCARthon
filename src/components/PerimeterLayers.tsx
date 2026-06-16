import { useRef } from 'react'
import { Polygon, Polyline, Marker, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { LatLng } from '../pages/propertyAreaReducer'
import { edgeLengths, formatLength, midpoint } from '../lib/geometry'

// Leaflet path layers take color values, not Tailwind classes. These mirror the
// palette tokens (forest-700 / forest-600) from src/index.css.
const STROKE = '#2d6a4f'
const FILL = '#40916c'

type PerimeterLayersProps = {
  vertices: LatLng[]
  closed: boolean
  selectedIndex: number | null
  editable: boolean
  onAddVertex: (coords: LatLng) => void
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

// A small pill centered on the segment midpoint (non-interactive).
function edgeLabelIcon(text: string): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<span style="transform:translate(-50%,-50%)" class="inline-block whitespace-nowrap rounded-full bg-forest-900/85 px-1.5 py-0.5 text-[10px] font-medium text-paper-50 shadow">${text}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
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
  onSelectVertex,
  onDragStart,
  onDragVertex,
}: PerimeterLayersProps) {
  const canAdd = editable && !closed
  // Refs to the Leaflet layers so a drag can update them imperatively, without
  // a React re-render (a re-render would reset `positions` and fight Leaflet).
  const shapeRef = useRef<L.Polyline | L.Polygon | null>(null)
  const edgeRefs = useRef<(L.Marker | null)[]>([])

  // Live-update the shape and edge labels as a vertex is dragged, so the user
  // sees the resulting outline before dropping. State is committed on dragend.
  function previewDrag(index: number, coords: LatLng) {
    const next = vertices.map((v, i) => (i === index ? coords : v))
    shapeRef.current?.setLatLngs(next)
    labelledEdges(next, closed).forEach((edge, i) => {
      const marker = edgeRefs.current[i]
      if (!marker) return
      marker.setLatLng(edge.mid)
      marker.setIcon(edgeLabelIcon(edge.text))
    })
  }

  return (
    <>
      {canAdd && <AddOnClick onAdd={onAddVertex} />}

      {/* Shape: filled polygon once closed, open polyline while drawing.
          Non-interactive so map taps still reach AddOnClick. */}
      {closed && vertices.length >= 3 ? (
        <Polygon
          ref={(l) => {
            shapeRef.current = l
          }}
          positions={vertices}
          interactive={false}
          pathOptions={{ color: STROKE, weight: 3, fillColor: FILL, fillOpacity: 0.2 }}
        />
      ) : (
        vertices.length >= 2 && (
          <Polyline
            ref={(l) => {
              shapeRef.current = l
            }}
            positions={vertices}
            interactive={false}
            pathOptions={{ color: STROKE, weight: 3 }}
          />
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
