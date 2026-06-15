import { useCallback, useEffect, useReducer, useState } from 'react'
import { AppHeader } from '../components/AppHeader'
import { StepProgress } from '../components/StepProgress'
import { PropertyMap } from '../components/PropertyMap'
import { LocationPanel } from '../components/LocationPanel'
import { PlaceSearch } from '../components/PlaceSearch'
import { BottomSheet } from '../components/BottomSheet'
import { useGeolocation } from '../hooks/useGeolocation'
import {
  BRAZIL_CENTER,
  INITIAL_ZOOM,
  initialState,
  reducer,
  type LatLng,
} from './propertyAreaReducer'

const FLY_TO_ZOOM = 16

export function PropertyAreaPage() {
  const [state, dispatch] = useReducer(reducer, initialState)

  const { request } = useGeolocation({
    onSuccess: (coords) => dispatch({ type: 'LOCATION_OK', coords }),
    onDenied: () => dispatch({ type: 'PERMISSION_DENIED' }),
    onError: () => dispatch({ type: 'LOCATION_ERROR' }),
  })

  const handleUseLocation = useCallback(() => {
    dispatch({ type: 'USE_LOCATION' })
    request()
  }, [request])

  const handleMove = useCallback((center: LatLng, zoom: number) => {
    dispatch({ type: 'MAP_MOVED', center, zoom })
  }, [])

  const [expanded, setExpanded] = useState(false)
  const toggleExpanded = useCallback(() => setExpanded((v) => !v), [])

  // F11 toggles the expanded map; Esc leaves it. F11 is intercepted so it does
  // not trigger the browser's own fullscreen at the same time.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault()
        setExpanded((v) => !v)
      } else if (e.key === 'Escape') {
        setExpanded(false)
      }
    }
    globalThis.addEventListener('keydown', onKeyDown)
    return () => globalThis.removeEventListener('keydown', onKeyDown)
  }, [])

  const isSearching = state.status === 'searching'

  return (
    <div className="flex h-full w-full flex-col">
      {!expanded && <AppHeader />}
      {!expanded && <StepProgress />}

      <div className="relative flex-1">
        {/* Map is always mounted in the background (CA11). */}
        <div className="absolute inset-0">
          <PropertyMap
            initialCenter={BRAZIL_CENTER}
            initialZoom={INITIAL_ZOOM}
            marker={state.marker}
            flyToZoom={FLY_TO_ZOOM}
            onMove={handleMove}
            expanded={expanded}
            onToggleExpand={toggleExpanded}
          />
        </div>

        {/* Bottom sheet on mobile, floating card on desktop (CA12). */}
        <BottomSheet>
          {isSearching ? (
            <PlaceSearch
              onSelect={(coords) =>
                dispatch({ type: 'RESULT_SELECTED', coords })
              }
              onCancel={() => dispatch({ type: 'CANCEL_SEARCH' })}
            />
          ) : (
            <LocationPanel
              status={state.status}
              onUseLocation={handleUseLocation}
              onRetry={handleUseLocation}
              onOpenSearch={() => dispatch({ type: 'OPEN_SEARCH' })}
            />
          )}
        </BottomSheet>
      </div>
    </div>
  )
}
