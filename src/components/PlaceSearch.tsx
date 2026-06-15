import { useEffect, useMemo, useRef, useState } from 'react'
import type { LatLng } from '../pages/propertyAreaReducer'

type PlaceSearchProps = {
  onSelect: (coords: LatLng, label: string) => void
  onCancel: () => void
}

type Suggestion = {
  id: string
  label: string
  coords: LatLng
}

const DEBOUNCE_MS = 400
const MIN_QUERY = 3
const COORD_PATTERN = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/

// "lat, lng" typed directly becomes an immediate suggestion (CA09).
function parseCoordinates(query: string): Suggestion | null {
  const match = COORD_PATTERN.exec(query)
  if (!match) return null
  const lat = Number(match[1])
  const lng = Number(match[2])
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return {
    id: 'coords',
    label: `Coordenadas: ${lat}, ${lng}`,
    coords: [lat, lng],
  }
}

type NominatimItem = { place_id: number; display_name: string; lat: string; lon: string }

async function searchNominatim(
  query: string,
  signal: AbortSignal,
): Promise<Suggestion[]> {
  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('format', 'json')
  url.searchParams.set('q', query)
  url.searchParams.set('limit', '5')
  url.searchParams.set('countrycodes', 'br') // CAR is a Brazilian registry
  url.searchParams.set('accept-language', 'pt-BR')

  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Nominatim ${response.status}`)
  const data = (await response.json()) as NominatimItem[]
  return data.map((item) => ({
    id: String(item.place_id),
    label: item.display_name,
    coords: [Number(item.lat), Number(item.lon)],
  }))
}

export function PlaceSearch({ onSelect, onCancel }: PlaceSearchProps) {
  const [query, setQuery] = useState('')
  const [remote, setRemote] = useState<Suggestion[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Derived from the query during render — no effect needed.
  const trimmed = query.trim()
  const coordResult = useMemo(() => parseCoordinates(trimmed), [trimmed])
  const shouldSearch = !coordResult && trimmed.length >= MIN_QUERY

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  // Only the async Nominatim lookup lives in an effect; every setState here
  // runs inside async callbacks, never synchronously in the effect body.
  useEffect(() => {
    if (!shouldSearch) return

    const controller = new AbortController()
    const timer = setTimeout(() => {
      setLoading(true)
      setError(false)
      searchNominatim(trimmed, controller.signal)
        .then((found) => {
          setRemote(found)
          setLoading(false)
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return
          setError(true)
          setLoading(false)
        })
    }, DEBOUNCE_MS)

    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [trimmed, shouldSearch])

  let results: Suggestion[] = []
  if (coordResult) results = [coordResult]
  else if (shouldSearch) results = remote

  const showLoading = shouldSearch && loading
  const showError = shouldSearch && error && !loading
  const showEmpty = shouldSearch && !loading && !error && remote.length === 0

  return (
    <div className="flex flex-col gap-3">
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-moss-500">
        Pesquisar local
      </span>
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Endereço, município ou coordenadas"
          className="w-full rounded-xl border border-paper-100 bg-white px-3 py-2.5 text-sm text-ink-900 outline-none transition placeholder:text-ink-600/60 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20"
        />
        <button
          type="button"
          onClick={onCancel}
          className="shrink-0 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-600 transition hover:bg-paper-100"
        >
          Cancelar
        </button>
      </div>

      {showLoading && <p className="text-sm text-ink-600">Pesquisando...</p>}

      {showError && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          Não foi possível pesquisar agora. Tente novamente.
        </p>
      )}

      {showEmpty && (
        <p className="text-sm text-ink-600">Nenhum resultado encontrado.</p>
      )}

      {results.length > 0 && (
        <ul className="max-h-72 divide-y divide-paper-100 overflow-y-auto rounded-xl border border-paper-100">
          {results.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => onSelect(r.coords, r.label)}
                className="block w-full px-3 py-2.5 text-left text-sm text-ink-900 transition hover:bg-forest-600/10"
              >
                {r.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
