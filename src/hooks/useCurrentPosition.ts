import { useEffect, useState } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'

export type CurrentPosition = { position: LatLng; accuracy: number } | null

const WATCH_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  // A slightly stale fix is fine for an ambient "you are here" dot, and it
  // lets the browser answer from a recent reading instead of waking the GPS.
  maximumAge: 5000,
  timeout: 15000,
}

// Below this movement (meters) a new fix is treated as the same spot, so we keep
// the previous object reference and skip the re-render. On a stationary device
// (e.g. editing at a desk) watchPosition keeps firing the same coordinates; a new
// object each time would re-render the whole map non-stop — which, while several
// areas are being edited at once (many draggable handles), tears down and rebinds
// every marker's drag handler and makes them impossible to grab.
const MIN_MOVE_M = 1
// Accuracy jitter (meters) small enough to ignore for the same reason.
const MIN_ACCURACY_DELTA_M = 2

// Rough meters between two lat/lng points (equirectangular; fine at these scales).
function metersBetween(a: LatLng, b: LatLng): number {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b[0] - a[0])
  const dLng = toRad(b[1] - a[1])
  const lat = toRad((a[0] + b[0]) / 2)
  const x = dLng * Math.cos(lat)
  return Math.sqrt(dLat * dLat + x * x) * R
}

/**
 * A continuous, read-only watch of the device position for the live location
 * dot. Runs only while `active` (the caller gates it on having permission so it
 * never triggers an extra prompt). Errors are non-fatal — the watch keeps
 * trying and the dot simply doesn't show until a fix arrives. Readings that
 * don't meaningfully move are dropped so they don't re-render the map.
 */
export function useCurrentPosition(active: boolean): CurrentPosition {
  const [current, setCurrent] = useState<CurrentPosition>(null)

  useEffect(() => {
    if (!active || !('geolocation' in navigator)) return
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const next: CurrentPosition = {
          position: [pos.coords.latitude, pos.coords.longitude],
          accuracy: pos.coords.accuracy,
        }
        // Keep the same reference (no re-render) when the fix barely changed.
        setCurrent((prev) => {
          if (
            prev &&
            metersBetween(prev.position, next.position) < MIN_MOVE_M &&
            Math.abs(prev.accuracy - next.accuracy) < MIN_ACCURACY_DELTA_M
          ) {
            return prev
          }
          return next
        })
      },
      () => {},
      WATCH_OPTIONS,
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [active])

  return current
}
