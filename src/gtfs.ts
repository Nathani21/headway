import { projectLocal, simplify } from './geo.ts'
import type { LonLat, Point } from './geo.ts'

/**
 * Parses CSV text as GTFS uses it (RFC 4180): commas, double-quoted fields,
 * "" inside quotes for a literal quote, CRLF or LF line ends, optional BOM.
 * Blank lines are skipped.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0

  const endRow = (): void => {
    row.push(field)
    if (row.length > 1 || row[0] !== '') rows.push(row)
    row = []
    field = ''
  }

  for (; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += c
      }
    } else if (c === '"') {
      inQuotes = true
    } else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n') {
      endRow()
    } else if (c !== '\r') {
      field += c
    }
  }
  if (field !== '' || row.length > 0) endRow()
  return rows
}

/**
 * Reads a GTFS table and returns only the named columns, in the order asked for.
 * Columns are found by header name, so the file's column order doesn't matter.
 * Throws if a column is missing; short rows are padded with "".
 */
export function readTable(text: string, columns: readonly string[]): string[][] {
  const [header, ...rows] = parseCsv(text)
  if (!header) throw new Error('The file is empty')
  const names = header.map((h) => h.trim())
  const indexes = columns.map((column) => {
    const index = names.indexOf(column)
    if (index === -1) throw new Error(`Missing column "${column}" (found: ${names.join(', ')})`)
    return index
  })
  return rows.map((row) => indexes.map((index) => (row[index] ?? '').trim()))
}

/** One subway route, ready to draw. */
export interface Line {
  id: string
  name: string
  /** Hex colour without "#", e.g. "EE352E". */
  color: string
  textColor: string
  /** Each path is flat [x0, y0, x1, y1, …] in whole metres from the origin. */
  paths: number[][]
}

export interface BuildStats {
  routes: number
  routesWithoutShapes: string[]
  shapes: number
  pointsBefore: number
  pointsAfter: number
}

const HEX = /^[0-9A-Fa-f]{6}$/
const FALLBACK_COLOR = '808183'

function hexOr(value: string, fallback: string): string {
  return HEX.test(value) ? value.toUpperCase() : fallback
}

/** Number(value), except that an empty or blank field gives NaN instead of 0. */
function toNumber(value: string): number {
  return value.trim() === '' ? Number.NaN : Number(value)
}

/**
 * Turns GTFS rows into drawable lines: for each route, the shapes its
 * direction-0 trips use, projected to metres, simplified and rounded.
 *
 * routes: [route_id, route_short_name, route_color, route_text_color]
 * trips:  [route_id, shape_id, direction_id]
 * shapes: [shape_id, shape_pt_lat, shape_pt_lon, shape_pt_sequence]
 */
export function buildLines(
  routes: readonly string[][],
  trips: readonly string[][],
  shapes: readonly string[][],
  origin: LonLat,
  tolerance: number,
): { lines: Line[]; stats: BuildStats } {
  const shapesByRoute = new Map<string, Set<string>>()
  for (const [routeId, shapeId, direction] of trips) {
    if (shapeId === '' || direction !== '0') continue
    let set = shapesByRoute.get(routeId)
    if (!set) {
      set = new Set()
      shapesByRoute.set(routeId, set)
    }
    set.add(shapeId)
  }

  const pointsByShape = new Map<string, { seq: number; lonLat: LonLat }[]>()
  for (const [shapeId, lat, lon, seq] of shapes) {
    const point = { seq: toNumber(seq), lonLat: { lon: toNumber(lon), lat: toNumber(lat) } }
    if (![point.seq, point.lonLat.lon, point.lonLat.lat].every(Number.isFinite)) {
      throw new Error(`Bad shape point in "${shapeId}": lat=${lat} lon=${lon} seq=${seq}`)
    }
    let list = pointsByShape.get(shapeId)
    if (!list) {
      list = []
      pointsByShape.set(shapeId, list)
    }
    list.push(point)
  }

  const stats: BuildStats = { routes: 0, routesWithoutShapes: [], shapes: 0, pointsBefore: 0, pointsAfter: 0 }
  const lines: Line[] = []

  for (const [id, name, color, textColor] of routes) {
    stats.routes++
    const paths: number[][] = []
    for (const shapeId of [...(shapesByRoute.get(id) ?? [])].sort()) {
      const list = pointsByShape.get(shapeId)
      if (!list || list.length < 2) continue
      list.sort((a, b) => a.seq - b.seq)
      const projected: Point[] = list.map((p) => projectLocal(p.lonLat, origin))
      const simple = simplify(projected, tolerance)
      paths.push(simple.flatMap((p) => [Math.round(p.x), Math.round(p.y)]))
      stats.shapes++
      stats.pointsBefore += list.length
      stats.pointsAfter += simple.length
    }
    if (paths.length === 0) {
      stats.routesWithoutShapes.push(id)
      continue
    }
    lines.push({
      id,
      name: name || id,
      color: hexOr(color, FALLBACK_COLOR),
      textColor: hexOr(textColor, 'FFFFFF'),
      paths,
    })
  }

  return { lines, stats }
}