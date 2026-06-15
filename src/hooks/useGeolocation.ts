import { useCallback } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'

type GeolocationCallbacks = {
  onSuccess: (coords: LatLng) => void
  onDenied: () => void
  onError: () => void
}

const OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 0,
}

/**
 * Wraps the browser Geolocation API and maps its outcomes to the screen's
 * domain events. The device position is only a starting point — never the
 * exact property location.
 */
export function useGeolocation({
  onSuccess,
  onDenied,
  onError,
}: GeolocationCallbacks) {
  const request = useCallback(() => {
    if (!('geolocation' in navigator)) {
      onError()
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        onSuccess([position.coords.latitude, position.coords.longitude])
      },
      (positionError) => {
        if (positionError.code === positionError.PERMISSION_DENIED) {
          onDenied()
        } else {
          onError()
        }
      },
      OPTIONS,
    )
  }, [onSuccess, onDenied, onError])

  return { request }
}
