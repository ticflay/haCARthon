// Slippy-map tile math and bulk download for offline use.

export type TileCoord = { x: number; y: number; z: number; url: string }

// Web Mercator tile index for a geographic point at zoom z.
export function lngLatToTile(lat: number, lng: number, z: number): { x: number; y: number } {
  const n = 2 ** z
  const x = Math.floor(((lng + 180) / 360) * n)
  const latRad = (lat * Math.PI) / 180
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n)
  return { x, y }
}

export type Bounds = { north: number; south: number; east: number; west: number }

// Esri World Imagery tile URL (cacheable, better ToS for field use than Google).
const ESRI_URL = (z: number, y: number, x: number) =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`

// All tiles covering a geographic bounds across a zoom range.
export function tilesForBounds(bounds: Bounds, minZoom: number, maxZoom: number): TileCoord[] {
  const tiles: TileCoord[] = []
  for (let z = minZoom; z <= maxZoom; z++) {
    const tl = lngLatToTile(bounds.north, bounds.west, z)
    const br = lngLatToTile(bounds.south, bounds.east, z)
    const xMin = Math.min(tl.x, br.x)
    const xMax = Math.max(tl.x, br.x)
    const yMin = Math.min(tl.y, br.y)
    const yMax = Math.max(tl.y, br.y)
    for (let x = xMin; x <= xMax; x++) {
      for (let y = yMin; y <= yMax; y++) {
        tiles.push({ x, y, z, url: ESRI_URL(z, y, x) })
      }
    }
  }
  return tiles
}

// Estimated download size in MB (rough: ~25 KB/tile satellite imagery).
export function estimateSizeMB(count: number): number {
  return Math.round((count * 25) / 1024)
}

export const MAX_TILES = 2000

export type DownloadProgress = { done: number; total: number }

// Fetch tiles in parallel (concurrency-limited) so they land in the Workbox
// `map-tiles` cache via the runtime CacheFirst handler. Cancellable via signal.
export async function downloadTiles(
  tiles: TileCoord[],
  opts: {
    concurrency?: number
    signal?: AbortSignal
    onProgress?: (p: DownloadProgress) => void
  } = {},
): Promise<void> {
  const { concurrency = 6, signal, onProgress } = opts
  const total = tiles.length
  let done = 0
  let index = 0

  async function worker() {
    while (index < total) {
      if (signal?.aborted) return
      const tile = tiles[index++]
      try {
        await fetch(tile.url, { signal, mode: 'no-cors' })
      } catch {
        // Ignore individual tile failures — partial coverage is better than aborting all.
        if (signal?.aborted) return
      }
      done++
      onProgress?.({ done, total })
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, total) }, () => worker())
  await Promise.all(workers)
}

// Count how many Esri tiles for a bounds+zoom are already in the `map-tiles` cache.
export async function countCachedTiles(bounds: Bounds, minZoom: number, maxZoom: number): Promise<number> {
  const cache = await caches.open('map-tiles')
  const tiles = tilesForBounds(bounds, minZoom, maxZoom)
  const checks = await Promise.all(tiles.map((t) => cache.match(t.url)))
  return checks.filter(Boolean).length
}
