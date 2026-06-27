import { Marker, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { LatLng } from '../pages/propertyAreaReducer'
import { nearestPointOnPolygon, pointInPolygon } from '../lib/geometry'

// earth-500 — the homestead reads as its own "place" layer, distinct from the
// white limit outline and the blue GPS dot.
const EARTH = '#b08968'

type HomesteadLayerProps = {
  position: LatLng | null
  // The confirmed limit ring; the homestead must stay inside it.
  limit?: LatLng[]
  onPlace?: (coords: LatLng) => void
  // Called when a tap lands outside the limit (nothing is placed).
  onReject?: () => void
  // Read-only: just show the marker (no placing/dragging), e.g. on later steps.
  readOnly?: boolean
}

// A house badge inside a 44px finger-friendly hit area, anchored at its center.
function homeIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<span class="flex h-11 w-11 items-center justify-center">
      <span class="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white shadow-lg" style="background:${EARTH}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 4l9 6.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/></svg>
      </span>
    </span>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  })
}

// Tap the map to place / move the homestead — but only inside the limit. A tap
// outside is rejected (nothing moves) so the parent can show a gentle hint.
function PlaceOnClick({
  limit,
  onPlace,
  onReject,
}: {
  limit: LatLng[]
  onPlace: (coords: LatLng) => void
  onReject: () => void
}) {
  useMapEvents({
    click: (e) => {
      const coords: LatLng = [e.latlng.lat, e.latlng.lng]
      if (pointInPolygon(coords, limit)) onPlace(coords)
      else onReject()
    },
  })
  return null
}

/**
 * The homestead ("sede") as a draggable house marker over the persistent map.
 * It can never leave the limit: a tap outside is ignored, and a drag that
 * crosses the boundary snaps the marker back onto the nearest edge.
 */
export function HomesteadLayer({
  position,
  limit = [],
  onPlace,
  onReject,
  readOnly = false,
}: HomesteadLayerProps) {
  // Read-only: just show the marker (no map-tap placing, no dragging).
  if (readOnly) {
    return position ? (
      <Marker position={position} icon={homeIcon()} interactive={false} keyboard={false} />
    ) : null
  }

  return (
    <>
      <PlaceOnClick
        limit={limit}
        onPlace={(c) => onPlace?.(c)}
        onReject={() => onReject?.()}
      />
      {position && (
        <Marker
          position={position}
          icon={homeIcon()}
          draggable
          keyboard={false}
          eventHandlers={{
            // Live: keep the pin glued to the boundary while dragged outside.
            drag: (e) => {
              const marker = e.target as L.Marker
              const { lat, lng } = marker.getLatLng()
              const p: LatLng = [lat, lng]
              if (!pointInPolygon(p, limit)) {
                const [clat, clng] = nearestPointOnPolygon(p, limit)
                marker.setLatLng([clat, clng])
              }
            },
            // Commit the final (clamped) position.
            dragend: (e) => {
              const { lat, lng } = (e.target as L.Marker).getLatLng()
              const p: LatLng = [lat, lng]
              onPlace?.(pointInPolygon(p, limit) ? p : nearestPointOnPolygon(p, limit))
            },
          }}
        />
      )}
    </>
  )
}
