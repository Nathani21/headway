/** A position in degrees, as GTFS gives it. */
export interface LonLat {
  lon: number
  lat: number
}

/** A position in metres on a flat map: x east, y north of the origin. */
export interface Point {
  x: number
  y: number
}

/** Mean Earth radius in metres (IUGG). */
export const EARTH_RADIUS_M = 6_371_008.8

const DEG = Math.PI / 180

/**
 * Projects a lon/lat position to metres east (x) and north (y) of an origin,
 * using a local equirectangular projection: longitude is shrunk by
 * cos(origin latitude) so east-west and north-south metres match.
 * Accurate to well under 1% across a city the size of New York.
 */
export function projectLocal(p: LonLat, origin: LonLat): Point {
  const x = (p.lon - origin.lon) * DEG * EARTH_RADIUS_M * Math.cos(origin.lat * DEG)
  const y = (p.lat - origin.lat) * DEG * EARTH_RADIUS_M
  return { x, y }
}


/** A line made of points, with the distance along it precomputed at each point. */
export interface Polyline {
  readonly points: readonly Readonly<Point>[]
  /** cumulative[i] = distance in metres from the first point to points[i]. */
  readonly cumulative: readonly number[]
  /** Total length in metres. */
  readonly length: number
}

/**
 * Builds a Polyline, measuring each segment with Pythagoras.
 * Done once per subway line, so pointAt can be fast every frame.
 */
export function toPolyline(points: readonly Point[]): Polyline {
  if (points.length === 0) throw new RangeError('A polyline needs at least one point')
  const own = points.map((p) => ({ x: p.x, y: p.y }))
  const cumulative = [0]
  for (let i = 1; i < own.length; i++) {
    const a = own[i - 1]
    const b = own[i]
    cumulative.push(cumulative[i - 1] + Math.hypot(b.x - a.x, b.y - a.y))
  }
  return { points: own, cumulative, length: cumulative[cumulative.length - 1] }
}

/**
 * The point at a given distance along a polyline (arc-length parameterisation).
 * Distances below 0 or past the end are clamped to the ends.
 * Finds the segment by binary search, then interpolates linearly inside it.
 */
export function pointAt(line: Polyline, distance: number): Point {
  if (!Number.isFinite(distance)) {
    throw new RangeError(`Distance must be a finite number, got ${distance}`)
  }
  const { points, cumulative, length } = line
  if (points.length === 1) return { ...points[0] }

  const d = Math.min(Math.max(distance, 0), length)
  let lo = 0
  let hi = points.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (cumulative[mid] <= d) lo = mid
    else hi = mid
  }

  const segment = cumulative[hi] - cumulative[lo]
  const t = segment > 0 ? (d - cumulative[lo]) / segment : 0
  const a = points[lo]
  const b = points[hi]
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}


/**
 * Shortest distance from p to the segment a–b (not the infinite line):
 * project p onto the line, clamp to the segment's ends, then measure.
 * A zero-length segment is treated as a single point.
 */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared === 0) return Math.hypot(p.x - a.x, p.y - a.y)
  const t = Math.min(Math.max(((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared, 0), 1)
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/**
 * Ramer–Douglas–Peucker: keeps the first and last points, then repeatedly keeps
 * the point farthest from the current segment while it is more than `tolerance`
 * metres away. Uses a stack instead of recursion, so very long shapes are safe.
 * Returns new point objects; the input is not changed.
 */
export function simplify(points: readonly Point[], tolerance: number): Point[] {
  if (!Number.isFinite(tolerance) || tolerance < 0) {
    throw new RangeError(`Tolerance must be a finite number ≥ 0, got ${tolerance}`)
  }
  const n = points.length
  if (n <= 2) return points.map((p) => ({ x: p.x, y: p.y }))

  const keep = new Uint8Array(n)
  keep[0] = 1
  keep[n - 1] = 1
  const stack: Array<[number, number]> = [[0, n - 1]]

  while (stack.length > 0) {
    const range = stack.pop()
    if (!range) break
    const [start, end] = range
    let farthest = -1
    let maxDistance = -1
    for (let i = start + 1; i < end; i++) {
      const d = distanceToSegment(points[i], points[start], points[end])
      if (d > maxDistance) {
        maxDistance = d
        farthest = i
      }
    }
    if (farthest !== -1 && maxDistance > tolerance) {
      keep[farthest] = 1
      stack.push([start, farthest], [farthest, end])
    }
  }

  return points.filter((_, i) => keep[i] === 1).map((p) => ({ x: p.x, y: p.y }))
}


/** Where a point sits relative to a polyline. */
export interface Location {
  /** Distance along the line, in metres, to the closest point on it. */
  distance: number
  /** How far the point is from the line, in metres. */
  offset: number
}

/**
 * Finds the closest point on a polyline to p and returns how far along the line
 * it is, plus how far p is from the line. The inverse of pointAt: used to place
 * each station on its line's shape.
 * When two places are equally close, the earlier one along the line wins.
 */
export function locate(line: Polyline, p: Point): Location {
  const { points, cumulative } = line
  if (points.length === 1) {
    return { distance: 0, offset: Math.hypot(p.x - points[0].x, p.y - points[0].y) }
  }
  let best: Location = { distance: 0, offset: Infinity }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const lengthSquared = dx * dx + dy * dy
    const t =
      lengthSquared === 0 ? 0 : Math.min(Math.max(((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared, 0), 1)
    const offset = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
    if (offset < best.offset) {
      best = { distance: cumulative[i - 1] + t * (cumulative[i] - cumulative[i - 1]), offset }
    }
  }
  return best
}