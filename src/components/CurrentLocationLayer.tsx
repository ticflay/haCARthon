import { Circle, Marker } from 'react-leaflet'
import L from 'leaflet'
import type { LatLng } from '../pages/propertyAreaReducer'

// Intentionally a system blue (Google-Maps-like), deliberately outside the
// forest/earth palette so the live position reads as a separate "GPS" layer and
// never blends into the boundary geometry (white over forest) or the pin.
const BLUE = '#1a73e8'

// The classic "you are here": a fixed white disc (the outer ball) with a blue
// dot inside that gently breathes, behind a softly expanding pulse ring.
// Non-interactive, so taps fall through to the map below it.
function dotIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<span class="relative flex h-5 w-5 items-center justify-center">
      <span class="absolute inline-flex h-[18px] w-[18px] rounded-full animate-locate-pulse" style="background:${BLUE}"></span>
      <span class="relative flex h-[18px] w-[18px] items-center justify-center rounded-full bg-white shadow-md">
        <span class="block h-3 w-3 rounded-full animate-locate-breathe" style="background:${BLUE}"></span>
      </span>
    </span>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  })
}

type CurrentLocationLayerProps = {
  position: LatLng
  // GPS accuracy radius in meters; drives the translucent halo. Null hides it.
  accuracy: number | null
}

/**
 * The device's live position as a read-only Leaflet layer: a translucent
 * accuracy halo plus a blue dot. Both are `interactive={false}` so the dot is
 * never clickable or draggable and never intercepts map taps (it must not fight
 * the perimeter handles or the location pin).
 */
export function CurrentLocationLayer({
  position,
  accuracy,
}: CurrentLocationLayerProps) {
  return (
    <>
      {accuracy != null && accuracy > 0 && (
        <Circle
          center={position}
          radius={accuracy}
          interactive={false}
          pathOptions={{
            color: BLUE,
            weight: 1,
            opacity: 0.25,
            fillColor: BLUE,
            fillOpacity: 0.12,
          }}
        />
      )}
      <Marker
        position={position}
        icon={dotIcon()}
        interactive={false}
        keyboard={false}
      />
    </>
  )
}
