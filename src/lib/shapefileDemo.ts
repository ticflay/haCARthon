import type { LatLng } from '../pages/propertyAreaReducer'
import type { AppPolygon, CoverPolygon, ReservaPolygon, ServidaoPolygon } from './delimitationDraft'

/**
 * Demonstration-only shapefile helpers. The app does not yet read/write real
 * shapefiles (.shp/.dbf/.shx) — export downloads a placeholder example file and
 * import ignores the chosen file and fills the step with sample data, so the
 * import/export flow can be shown end-to-end. Swap these for a real shapefile
 * codec later without touching the UI.
 */

// Rough meters-per-degree at field scale (good enough for placing demo shapes).
const M_PER_DEG_LAT = 111_320

function toRad(deg: number): number {
  return (deg * Math.PI) / 180
}

// Offsets a point by (east, north) meters — used to lay out the sample geometry
// around a reference point.
function offsetMeters([lat, lng]: LatLng, east: number, north: number): LatLng {
  const dLat = north / M_PER_DEG_LAT
  const dLng = east / (M_PER_DEG_LAT * Math.cos(toRad(lat)))
  return [lat + dLat, lng + dLng]
}

function centroid(ring: LatLng[]): LatLng {
  const sum = ring.reduce(
    (acc, [lat, lng]) => [acc[0] + lat, acc[1] + lng],
    [0, 0],
  )
  return [sum[0] / ring.length, sum[1] / ring.length]
}

// Shrinks a ring toward a pivot so a smaller shape lands inside it.
function scaleAround(ring: LatLng[], factor: number, pivot: LatLng): LatLng[] {
  return ring.map(([lat, lng]) => [
    pivot[0] + (lat - pivot[0]) * factor,
    pivot[1] + (lng - pivot[1]) * factor,
  ])
}

// An irregular ~5-corner plot (~400 m across) around the reference point, for an
// imported "limite".
export function fakeLimit(center: LatLng): LatLng[] {
  const corners: [number, number][] = [
    [-200, -150],
    [120, -220],
    [260, 40],
    [80, 230],
    [-190, 160],
  ]
  return corners.map(([e, n]) => offsetMeters(center, e, n))
}

// A homestead point near the middle of the limit (slightly off-center).
export function fakeHomestead(limit: LatLng[]): LatLng {
  const c = centroid(limit)
  return offsetMeters(c, 30, -20)
}

// A couple of sample cover areas sitting inside the limit: the mandatory
// "consolidada" plus a "remanescente".
export function fakeCover(limit: LatLng[]): CoverPolygon[] {
  const c = centroid(limit)
  const consolidada = scaleAround(limit, 0.5, offsetMeters(c, -60, -40))
  const remanescente = scaleAround(limit, 0.32, offsetMeters(c, 90, 80))
  return [
    { id: globalThis.crypto.randomUUID(), type: 'consolidada', vertices: consolidada },
    { id: globalThis.crypto.randomUUID(), type: 'remanescente', vertices: remanescente },
  ]
}

// A sample easement corridor crossing the limit: a thin band (a "road"/utility
// strip) that enters and exits the property, so the clip-but-keep behavior shows.
export function fakeServidao(limit: LatLng[]): ServidaoPolygon[] {
  const c = centroid(limit)
  // A narrow corridor running roughly W→E across the centroid, ~600 m long,
  // ~40 m wide, extending past the limit on both ends.
  const corridor: LatLng[] = [
    offsetMeters(c, -320, -20),
    offsetMeters(c, 320, -20),
    offsetMeters(c, 320, 20),
    offsetMeters(c, -320, 20),
  ]
  return [
    { id: globalThis.crypto.randomUUID(), type: 'infraestrutura', vertices: corridor },
  ]
}

// A sample APP waterway corridor: a river strip (buffered line) running across
// the limit, demonstrating the automatic APP faixa.
export function fakeAppRestrito(limit: LatLng[]): AppPolygon[] {
  const c = centroid(limit)
  // A corridor running roughly N→S, offset slightly west, 10 m wide total.
  const corridor: LatLng[] = [
    offsetMeters(c, -85, -280),
    offsetMeters(c, -85, 280),
    offsetMeters(c, -95, 280),
    offsetMeters(c, -95, -280),
  ]
  return [
    { id: globalThis.crypto.randomUUID(), type: 'rio-ate-10', vertices: corridor },
  ]
}

// Sample Reserva Legal areas inside the limit: one proposta and one averbada.
export function fakeReservaLegal(limit: LatLng[]): ReservaPolygon[] {
  const c = centroid(limit)
  const proposta = scaleAround(limit, 0.28, offsetMeters(c, 70, 70))
  const averbada = scaleAround(limit, 0.18, offsetMeters(c, -80, -60))
  return [
    { id: globalThis.crypto.randomUUID(), type: 'proposta', vertices: proposta },
    { id: globalThis.crypto.randomUUID(), type: 'averbada', vertices: averbada },
  ]
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

// Downloads a placeholder example file for the given layer. Not a real
// shapefile yet — just a stand-in so the export action is demonstrable.
export function downloadExampleShapefile(layer: string): void {
  const content =
    `Exemplo de exportacao — camada "${layer}".\n\n` +
    'Arquivo de demonstracao gerado pelo app (sem dados reais).\n' +
    'Na versao final, esta acao gerara um shapefile compactado ' +
    '(.shp/.dbf/.shx/.prj).\n'
  const blob = new Blob([content], { type: 'application/octet-stream' })
  triggerDownload(blob, `${layer}-exemplo.zip`)
}
