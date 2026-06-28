import * as polygonClipping from 'polygon-clipping'
import type { LatLng } from '../pages/propertyAreaReducer'

// WGS84 mean Earth radius (meters). Good enough for field-scale measurements.
const EARTH_RADIUS_M = 6378137

function toRad(deg: number): number {
  return (deg * Math.PI) / 180
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI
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

// Projects a point to local planar meters relative to a reference (equirect-
// angular approximation — accurate at field scale). The reference is the origin.
function localXY(p: LatLng, ref: LatLng): [number, number] {
  const x = EARTH_RADIUS_M * toRad(p[1] - ref[1]) * Math.cos(toRad(ref[0]))
  const y = EARTH_RADIUS_M * toRad(p[0] - ref[0])
  return [x, y]
}

// Inverse of localXY: turns local planar meters (relative to `ref`) back into a
// [lat,lng] point.
function localToLatLng([x, y]: [number, number], ref: LatLng): LatLng {
  const lat = ref[0] + toDeg(y / EARTH_RADIUS_M)
  const lng = ref[1] + toDeg(x / (EARTH_RADIUS_M * Math.cos(toRad(ref[0]))))
  return [lat, lng]
}

// Perpendicular distance (meters) from point `p` to the segment `a`–`b`.
function pointToSegmentMeters(p: LatLng, a: LatLng, b: LatLng): number {
  const [px, py] = localXY(p, a)
  const [bx, by] = localXY(b, a)
  const segLen2 = bx * bx + by * by
  if (segLen2 === 0) return Math.hypot(px, py)
  const t = Math.max(0, Math.min(1, (px * bx + py * by) / segLen2))
  return Math.hypot(px - t * bx, py - t * by)
}

// The array index at which to splice a new vertex so it lands on the edge
// nearest to `point` — i.e. between its two closest consecutive vertices. The
// closing edge (last → first) is considered when `closed`. Falls back to
// appending (index = length) when there aren't yet two vertices to form an edge.
export function nearestInsertIndex(
  vertices: LatLng[],
  point: LatLng,
  closed: boolean,
): number {
  const n = vertices.length
  if (n < 2) return n
  const edgeCount = closed ? n : n - 1
  let best = Infinity
  let insertAt = n
  for (let i = 0; i < edgeCount; i++) {
    const d = pointToSegmentMeters(point, vertices[i], vertices[(i + 1) % n])
    if (d < best) {
      best = d
      insertAt = i + 1
    }
  }
  return insertAt
}

// Whether `point` lies inside the polygon `ring`, by ray casting. Treats
// [lat,lng] as planar (x = lng, y = lat) — accurate at field scale. Points
// exactly on an edge may read either way; that's fine for the in/out gate.
export function pointInPolygon(point: LatLng, ring: LatLng[]): boolean {
  if (ring.length < 3) return false
  const x = point[1]
  const y = point[0]
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][1]
    const yi = ring[i][0]
    const xj = ring[j][1]
    const yj = ring[j][0]
    const crosses =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi
    if (crosses) inside = !inside
  }
  return inside
}

// The closest point to `p` on the segment `a`–`b`, returned as [lat,lng]. The
// projection is computed in local planar meters (relative to `a`) and the result
// interpolated linearly in lat/lng — visually exact at field scale.
function closestPointOnSegment(p: LatLng, a: LatLng, b: LatLng): LatLng {
  const [px, py] = localXY(p, a)
  const [bx, by] = localXY(b, a)
  const segLen2 = bx * bx + by * by
  if (segLen2 === 0) return a
  const t = Math.max(0, Math.min(1, (px * bx + py * by) / segLen2))
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
}

// The point on the polygon's boundary (its closing ring) nearest to `point`.
// Used to "clamp" a dragged marker back onto the limit when it leaves the area.
export function nearestPointOnPolygon(point: LatLng, ring: LatLng[]): LatLng {
  if (ring.length === 0) return point
  if (ring.length === 1) return ring[0]
  let best = ring[0]
  let bestDist = Infinity
  for (let i = 0; i < ring.length; i++) {
    const proj = closestPointOnSegment(point, ring[i], ring[(i + 1) % ring.length])
    const d = haversineMeters(point, proj)
    if (d < bestDist) {
      bestDist = d
      best = proj
    }
  }
  return best
}

// Ramer–Douglas–Peucker: drops points that lie within `toleranceMeters` of the
// line between the kept neighbours. Endpoints are always kept.
function rdp(points: LatLng[], toleranceMeters: number): LatLng[] {
  if (points.length <= 2) return points
  const end = points.length - 1
  let maxDist = 0
  let index = 0
  for (let i = 1; i < end; i++) {
    const d = pointToSegmentMeters(points[i], points[0], points[end])
    if (d > maxDist) {
      maxDist = d
      index = i
    }
  }
  if (maxDist <= toleranceMeters) return [points[0], points[end]]
  const left = rdp(points.slice(0, index + 1), toleranceMeters)
  const right = rdp(points.slice(index), toleranceMeters)
  return [...left.slice(0, -1), ...right]
}

/**
 * Simplifies a recorded path to the fewest vertices that still represent its
 * shape within `toleranceMeters`. Curvy stretches keep more points, straight
 * ones fewer — so the vertex count adapts to each boundary's complexity.
 */
export function simplifyPath(
  points: LatLng[],
  toleranceMeters: number,
): LatLng[] {
  return rdp(points, toleranceMeters)
}

// "850 m" / "1,23 km"; very large values go compact ("39 mil km") so they never
// overflow the small stat cards (pt-BR decimal comma + grouping).
export function formatLength(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`
  const km = meters / 1000
  if (km < 1000)
    return `${km.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`
  return `${km.toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })} km`
}

// Always in hectares (CAR works in ha): "0,005 ha" for tiny plots, "12,34 ha"
// normally, compact ("7 bi ha") for very large values so they stay readable in
// the stat cards. Small areas (< 1 ha) keep more decimals so they don't collapse
// to "0,00 ha".
export function formatArea(squareMeters: number): string {
  const ha = squareMeters / 10000
  if (ha >= 1000)
    return `${ha.toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })} ha`
  const decimals = ha < 1 ? 3 : 2
  return `${ha.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} ha`
}

// polygon-clipping's ESM build exposes its API as the default export, while its
// bundled typings declare named exports — normalize both shapes.
const clipping =
  (polygonClipping as unknown as { default?: typeof polygonClipping }).default ??
  polygonClipping

// Our rings are [lat, lng]; polygon-clipping works in [x, y] = [lng, lat].
function toXY(ring: LatLng[]): [number, number][] {
  return ring.map(([lat, lng]) => [lng, lat])
}
function toLatLng(ring: [number, number][]): LatLng[] {
  return ring.map(([x, y]) => [y, x])
}

// polygon-clipping returns closed rings (first vertex repeated at the end); our
// editor stores open rings, so drop the duplicate closing vertex.
function dropClosing(ring: LatLng[]): LatLng[] {
  const first = ring[0]
  const last = ring.at(-1)
  if (ring.length > 1 && last && first[0] === last[0] && first[1] === last[1]) {
    return ring.slice(0, -1)
  }
  return ring
}

/**
 * The parts of `subject` that fall INSIDE `limit`, as open rings. A subject that
 * straddles a concave limit can yield several pieces — all are returned. With no
 * usable limit the subject is returned as-is; entirely-outside yields [].
 * Used to display/measure a cover area without mutating the drawn geometry.
 */
export function clipRings(subject: LatLng[], limit: LatLng[]): LatLng[][] {
  if (subject.length < 3) return []
  if (limit.length < 3) return [subject]
  const result = clipping.intersection([toXY(subject)], [toXY(limit)])
  return result.map((poly) => dropClosing(toLatLng(poly[0])))
}

// Total area (m²) of `subject` that lies inside `limit` — the figure shown in ha
// for a (possibly overflowing) cover area.
export function clippedArea(subject: LatLng[], limit: LatLng[]): number {
  return clipRings(subject, limit).reduce(
    (sum, ring) => sum + polygonAreaSquareMeters(ring),
    0,
  )
}

/**
 * The parts of `subject` that fall OUTSIDE `limit`, as open rings — used to
 * paint the excess area (cut on save) in red while drawing.
 */
export function outsideLimit(subject: LatLng[], limit: LatLng[]): LatLng[][] {
  if (subject.length < 3 || limit.length < 3) return []
  const result = clipping.difference([toXY(subject)], [toXY(limit)])
  return result.map((poly) => dropClosing(toLatLng(poly[0])))
}

/**
 * Turns an open line (a road/utility centerline) into a corridor polygon of the
 * given width in meters, by unioning a rectangle per segment. Returns a single
 * open ring ([lat,lng], no repeated closing vertex). Empty when there is no
 * drawable line. Used for the linear "servidão" easements (line + width).
 */
export function bufferLine(line: LatLng[], widthMeters: number): LatLng[] {
  if (line.length < 2 || widthMeters <= 0) return []
  const ref = line[0]
  const half = widthMeters / 2
  const pts = line.map((p) => localXY(p, ref))
  const quads: [number, number][][][] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i]
    const [bx, by] = pts[i + 1]
    const dx = bx - ax
    const dy = by - ay
    const len = Math.hypot(dx, dy)
    if (len === 0) continue
    // Perpendicular unit vector, scaled to half-width.
    const nx = (-dy / len) * half
    const ny = (dx / len) * half
    quads.push([
      [
        [ax + nx, ay + ny],
        [bx + nx, by + ny],
        [bx - nx, by - ny],
        [ax - nx, ay - ny],
      ],
    ])
  }
  if (quads.length === 0) return []
  const merged = clipping.union(quads[0], ...quads.slice(1))
  if (!merged.length) return []
  // Take the largest outer ring (segments share endpoints, so the union is a
  // single connected corridor; pick the biggest piece just in case).
  let best = merged[0][0]
  for (const poly of merged) {
    if (poly[0].length > best.length) best = poly[0]
  }
  return dropClosing(best.map(([x, y]) => localToLatLng([x, y], ref)))
}
