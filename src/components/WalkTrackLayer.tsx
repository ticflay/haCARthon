import { Polyline, Marker } from 'react-leaflet'
import L from 'leaflet'
import type { LatLng } from '../pages/propertyAreaReducer'

// Mirrors the palette tokens from src/index.css (Leaflet paths take colors, not
// classes). The track uses the same white-over-dark casing as the perimeter for
// contrast on any basemap.
const STROKE = '#f4f1ea' // paper-50
const CASING = '#1b4332' // forest-900

type WalkTrackLayerProps = {
  // The route to draw — the live breadcrumb trace (fine) of the walked path.
  path: LatLng[]
}

// A small static dot marking where the walk began. The live "you are here" is
// the shared blue location dot (CurrentLocationLayer), rendered separately.
function startIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<span class="flex h-7 w-7 items-center justify-center"><span class="block h-3.5 w-3.5 rounded-full border-2 border-white bg-forest-700 shadow"></span></span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })
}

/**
 * The walking track as Leaflet layers, rendered inside the persistent map: the
 * full route as an open polyline that grows live, plus a discrete start marker.
 * The current position is shown by the shared blue location dot. Non-interactive
 * — read-only until the walk finishes and becomes a perimeter.
 */
export function WalkTrackLayer({ path }: WalkTrackLayerProps) {
  if (path.length === 0) return null

  return (
    <>
      {path.length >= 2 && (
        <>
          <Polyline
            positions={path}
            interactive={false}
            pathOptions={{ color: CASING, weight: 7 }}
          />
          <Polyline
            positions={path}
            interactive={false}
            pathOptions={{ color: STROKE, weight: 3.5 }}
          />
        </>
      )}
      <Marker position={path[0]} icon={startIcon()} interactive={false} keyboard={false} />
    </>
  )
}
