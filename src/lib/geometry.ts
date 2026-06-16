import type { LatLng } from '../pages/propertyAreaReducer'

// WGS84 mean Earth radius (meters). Good enough for field-scale measurements.
const EARTH_RADIUS_M = 6378137

function toRad(deg: number): number {
  return (deg * Math.PI) / 180
}

// Great-circle distance between two [lat,lng] points, in meters.
export function haversineMeters(a: LatLng, b: LatLng): number {
  const [lat1, lng1] = a
  const [lat2, lng2] = b
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const sinLat = Math.sin(dLat / 2)
  const sinLng = Math.sin(dLng / 2)
  const h =
    sinLat * sinLat +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sinLng * sinLng
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

// Lengths of each edge of the ring, in meters, in vertex order. When `closed`,
// the closing edge (last → first) is appended.
export function edgeLengths(vertices: LatLng[], closed: boolean): number[] {
  if (vertices.length < 2) return []
  const lengths: number[] = []
  for (let i = 0; i < vertices.length - 1; i++) {
    lengths.push(haversineMeters(vertices[i], vertices[i + 1]))
  }
  if (closed && vertices.length >= 3) {
    lengths.push(haversineMeters(vertices[vertices.length - 1], vertices[0]))
  }
  return lengths
}

// Total perimeter length in meters (sum of all edges, including the closing one
// when the ring is closed).
export function perimeterMeters(vertices: LatLng[], closed: boolean): number {
  return edgeLengths(vertices, closed).reduce((sum, l) => sum + l, 0)
}

// Midpoint of a segment as a plain [lat,lng] average. Fine at field scale where
// the great-circle and the planar midpoint are visually indistinguishable.
export function midpoint(a: LatLng, b: LatLng): LatLng {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
}

// Area of the polygon ring in square meters, via the spherical-excess formula.
// The ring is treated as implicitly closed (last → first), so it works for the
// live area shown from the 3rd vertex on, before the user formally closes it.
export function polygonAreaSquareMeters(vertices: LatLng[]): number {
  const n = vertices.length
  if (n < 3) return 0
  let total = 0
  for (let i = 0; i < n; i++) {
    const [lat1, lng1] = vertices[i]
    const [lat2, lng2] = vertices[(i + 1) % n]
    total +=
      toRad(lng2 - lng1) * (2 + Math.sin(toRad(lat1)) + Math.sin(toRad(lat2)))
  }
  // Sign depends on winding order, so take the magnitude.
  return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2)
}

// "850 m" / "1,23 km" (pt-BR decimal comma).
export function formatLength(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(2).replace('.', ',')} km`
}

// "640 m²" under 1 ha, "12,34 ha" above (pt-BR decimal comma).
export function formatArea(squareMeters: number): string {
  if (squareMeters < 10000) return `${Math.round(squareMeters)} m²`
  return `${(squareMeters / 10000).toFixed(2).replace('.', ',')} ha`
}
