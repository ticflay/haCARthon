import { useEffect, useState, type ReactNode } from 'react'
import {
  MapContainer,
  TileLayer,
  Marker,
  ZoomControl,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import L from 'leaflet'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import type { LatLng } from '../pages/propertyAreaReducer'

// Leaflet's default marker images don't resolve under a bundler. The prototype's
// _getIconUrl recomputes paths and overrides mergeOptions, so remove it first.
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })
  ._getIconUrl
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
})

type LayerId = 'google' | 'satellite' | 'street'

type LayerConfig = {
  label: string
  url: string
  attribution: string
  // Subdomains to spread tile requests across (when the URL has {s}).
  subdomains?: string[]
  // Highest zoom with real tiles for this source; above it the map overzooms.
  maxNativeZoom: number
}

// All sources are free and require no API key. Google Imagery is the default
// because Esri's World Imagery often has no detail over rural Brazil, while
// Google does; Esri stays available as an alternative, plus the OSM street map.
const LAYERS: Record<LayerId, LayerConfig> = {
  google: {
    label: 'Satélite',
    url: 'https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    attribution: 'Imagens &copy; Google',
    maxNativeZoom: 20,
  },
  satellite: {
    label: 'Esri',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution:
      'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    maxNativeZoom: 19,
  },
  street: {
    label: 'Mapa',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxNativeZoom: 19,
  },
}

type PropertyMapProps = {
  initialCenter: LatLng
  initialZoom: number
  /** Pin position shown on the map. */
  marker: LatLng | null
  /** When set, the map flies here. Changes only on programmatic recenter events. */
  flyTo: LatLng | null
  flyToZoom: number
  onMove?: (center: LatLng, zoom: number) => void
  /** When set, the pin becomes draggable and tapping the map repositions it. */
  onPickLocation?: (coords: LatLng) => void
  /** Hide the base location pin (e.g. while drawing the perimeter). */
  hideMarker?: boolean
  expanded?: boolean
  /** When omitted, the expand control is hidden (e.g. map used as a backdrop). */
  onToggleExpand?: () => void
  /** Points to frame with the "Voltar à área" control. Omit/empty to hide it. */
  recenterTarget?: LatLng[] | null
  /** When true, a tap adds a point — the map shows a pin cursor. */
  addPointMode?: boolean
  /** Hint that follows the cursor while adding a point (desktop hover). */
  addPointHint?: string | null
  /** Extra Leaflet layers rendered inside the map (e.g. the perimeter). */
  children?: ReactNode
}

// Tracks the cursor's pixel position over the map (for the follow-cursor hint).
function CursorTracker({
  onMove,
}: {
  onMove: (p: { x: number; y: number } | null) => void
}) {
  useMapEvents({
    mousemove: (e) => onMove({ x: e.containerPoint.x, y: e.containerPoint.y }),
    mouseout: () => onMove(null),
  })
  return null
}

// Lifts the Leaflet map instance up to the component so controls outside the
// MapContainer (which have no useMap context) can drive it imperatively.
function MapReady({ onReady }: { onReady: (map: L.Map) => void }) {
  const map = useMap()
  useEffect(() => {
    onReady(map)
  }, [map, onReady])
  return null
}

// Flies the map to `target` whenever it changes (e.g. location found / result selected).
function FlyTo({ target, zoom }: { target: LatLng | null; zoom: number }) {
  const map = useMap()
  useEffect(() => {
    if (target) {
      map.flyTo(target, zoom)
    }
  }, [map, target, zoom])
  return null
}

// Tapping the map repositions the pin (no recenter — the map stays put).
function LocationPicker({ onPick }: { onPick: (coords: LatLng) => void }) {
  useMapEvents({
    click: (e) => onPick([e.latlng.lat, e.latlng.lng]),
  })
  return null
}

// Reports user pan/zoom back to the page so state stays in sync (CA06).
function MoveReporter({
  onMove,
}: {
  onMove: (center: LatLng, zoom: number) => void
}) {
  const map = useMapEvents({
    moveend: () => {
      const c = map.getCenter()
      onMove([c.lat, c.lng], map.getZoom())
    },
  })
  return null
}

// The map's container resizes when the headers are toggled; Leaflet must be told.
function InvalidateOnResize({ trigger }: { trigger: boolean }) {
  const map = useMap()
  useEffect(() => {
    const id = setTimeout(() => map.invalidateSize(), 320)
    return () => clearTimeout(id)
  }, [map, trigger])
  return null
}

function LayerToggle({
  active,
  onChange,
}: {
  active: LayerId
  onChange: (id: LayerId) => void
}) {
  return (
    <div className="flex overflow-hidden rounded-xl border border-white/30 bg-forest-900/80 p-0.5 text-xs font-medium text-paper-50 shadow-lg backdrop-blur">
      {(Object.keys(LAYERS) as LayerId[]).map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          className={`rounded-lg px-3 py-1.5 transition ${active === id ? 'bg-paper-50 text-forest-900' : 'hover:bg-white/10'}`}
        >
          {LAYERS[id].label}
        </button>
      ))}
    </div>
  )
}

function ExpandButton({
  expanded,
  onToggle,
}: {
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={expanded ? 'Recolher mapa' : 'Expandir mapa'}
      title={expanded ? 'Recolher (Esc)' : 'Expandir (F11)'}
      className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/30 bg-forest-900/80 text-paper-50 shadow-lg backdrop-blur transition hover:bg-forest-900 active:scale-95"
    >
      {expanded ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="4 14 10 14 10 20" />
          <polyline points="20 10 14 10 14 4" />
          <line x1="14" y1="10" x2="21" y2="3" />
          <line x1="3" y1="21" x2="10" y2="14" />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="15 3 21 3 21 9" />
          <polyline points="9 21 3 21 3 15" />
          <line x1="21" y1="3" x2="14" y2="10" />
          <line x1="3" y1="21" x2="10" y2="14" />
        </svg>
      )}
    </button>
  )
}

function RecenterButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Voltar à área"
      title="Voltar à área"
      className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/30 bg-forest-900/80 text-paper-50 shadow-lg backdrop-blur transition hover:bg-forest-900 active:scale-95"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="7" />
        <line x1="12" y1="2" x2="12" y2="5" />
        <line x1="12" y1="19" x2="12" y2="22" />
        <line x1="2" y1="12" x2="5" y2="12" />
        <line x1="19" y1="12" x2="22" y2="12" />
      </svg>
    </button>
  )
}

export function PropertyMap({
  initialCenter,
  initialZoom,
  marker,
  flyTo,
  flyToZoom,
  onMove,
  onPickLocation,
  hideMarker = false,
  expanded = false,
  onToggleExpand,
  recenterTarget,
  addPointMode = false,
  addPointHint,
  children,
}: PropertyMapProps) {
  const [layer, setLayer] = useState<LayerId>('google')
  const [map, setMap] = useState<L.Map | null>(null)
  const [cursorPt, setCursorPt] = useState<{ x: number; y: number } | null>(null)
  const tiles = LAYERS[layer]

  const canRecenter = Boolean(map && recenterTarget && recenterTarget.length > 0)

  // Frame the drawn area (or fly to the single point) so it's easy to get back
  // after panning away.
  function recenter() {
    if (!map || !recenterTarget || recenterTarget.length === 0) return
    if (recenterTarget.length === 1) {
      map.flyTo(recenterTarget[0], Math.max(map.getZoom(), flyToZoom))
    } else {
      map.flyToBounds(L.latLngBounds(recenterTarget), { padding: [48, 48] })
    }
  }

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={initialCenter}
        zoom={initialZoom}
        maxZoom={21}
        className={`h-full w-full${addPointMode ? ' add-point-cursor' : ''}`}
        zoomControl={false}
      >
        {/* key forces a clean swap when the source changes. maxNativeZoom caps
            real tile fetches per source; maxZoom lets the map overzoom to 21 by
            upscaling, for precise vertex placement. */}
        <TileLayer
          key={layer}
          attribution={tiles.attribution}
          url={tiles.url}
          subdomains={tiles.subdomains ?? 'abc'}
          maxNativeZoom={tiles.maxNativeZoom}
          maxZoom={21}
        />
        {/* Bottom-right keeps the zoom clear of the panel/FAB (top-left) and
            the controls (top-right). */}
        <ZoomControl position="bottomright" />
        {marker && !hideMarker && (
          <Marker
            position={marker}
            draggable={Boolean(onPickLocation)}
            eventHandlers={
              onPickLocation
                ? {
                    dragend: (e) => {
                      const { lat, lng } = e.target.getLatLng()
                      onPickLocation([lat, lng])
                    },
                  }
                : undefined
            }
          />
        )}
        <MapReady onReady={setMap} />
        <FlyTo target={flyTo} zoom={flyToZoom} />
        {onPickLocation && <LocationPicker onPick={onPickLocation} />}
        {onMove && <MoveReporter onMove={onMove} />}
        {addPointHint && <CursorTracker onMove={setCursorPt} />}
        <InvalidateOnResize trigger={expanded} />
        {children}
      </MapContainer>

      {/* Follow-cursor hint while a click will add a point (desktop hover). */}
      {addPointHint && cursorPt && (
        <div
          className="pointer-events-none absolute z-1000 whitespace-nowrap rounded-md bg-forest-900/85 px-2.5 py-1 text-[12px] font-medium text-paper-50 shadow-lg backdrop-blur"
          style={{
            left: cursorPt.x,
            top: cursorPt.y,
            transform: 'translate(-50%, 16px)',
          }}
        >
          {addPointHint}
        </div>
      )}

      {/* View controls, top-right */}
      <div className="absolute right-3 top-3 z-1000 flex items-center gap-2">
        <LayerToggle active={layer} onChange={setLayer} />
        {canRecenter && <RecenterButton onClick={recenter} />}
        {onToggleExpand && (
          <ExpandButton expanded={expanded} onToggle={onToggleExpand} />
        )}
      </div>
    </div>
  )
}
