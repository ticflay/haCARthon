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
  // Whether recording is live — drives the pulsing "current position" marker.
  recording: boolean
  // Known position to mark before the route has any points ("you are here"),
  // so the map isn't blank at the start of the walk.
  current?: LatLng | null
}

// A small static dot marking where the walk began.
function startIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<span class="flex h-7 w-7 items-center justify-center"><span class="block h-3.5 w-3.5 rounded-full border-2 border-white bg-forest-700 shadow"></span></span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })
}

// The leading edge of the track — the current position while recording, or the
// point a paused/continued walk resumes from. Pulses while recording; paused
// shows a steady ring so the resume point stays easy to spot.
function currentIcon(recording: boolean): L.DivIcon {
  const ring = recording
    ? '<span class="absolute inline-flex h-7 w-7 animate-ping rounded-full bg-earth-500/60"></span>'
    : '<span class="absolute inline-flex h-7 w-7 rounded-full border-2 border-earth-500/70"></span>'
  return L.divIcon({
    className: '',
    html: `<span class="relative flex h-7 w-7 items-center justify-center">${ring}<span class="relative block h-4 w-4 rounded-full border-2 border-white bg-earth-500 shadow"></span></span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })
}

/**
 * The walking track as Leaflet layers, rendered inside the persistent map: the
 * full route as an open polyline that grows live, plus discrete start and
 * current-position markers (not one per point, to keep the view clean).
 * Non-interactive — read-only until the walk finishes and becomes a perimeter.
 */
export function WalkTrackLayer({ path, recording, current }: WalkTrackLayerProps) {
  // Where "you are": the tip of the route, or the known position before the
  // route has any points yet.
  const here = path.at(-1) ?? current
  if (!here) return null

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
      {path.length > 0 && (
        <Marker position={path[0]} icon={startIcon()} interactive={false} keyboard={false} />
      )}
      <Marker
        position={here}
        icon={currentIcon(recording)}
        interactive={false}
        keyboard={false}
      />
    </>
  )
}
