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

/**
 * A continuous, read-only watch of the device position for the live location
 * dot. Runs only while `active` (the caller gates it on having permission so it
 * never triggers an extra prompt). Errors are non-fatal — the watch keeps
 * trying and the dot simply doesn't show until a fix arrives.
 */
export function useCurrentPosition(active: boolean): CurrentPosition {
  const [current, setCurrent] = useState<CurrentPosition>(null)

  useEffect(() => {
    if (!active || !('geolocation' in navigator)) return
    const id = navigator.geolocation.watchPosition(
      (pos) =>
        setCurrent({
          position: [pos.coords.latitude, pos.coords.longitude],
          accuracy: pos.coords.accuracy,
        }),
      () => {},
      WATCH_OPTIONS,
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [active])

  return current
}
