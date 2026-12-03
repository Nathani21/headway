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