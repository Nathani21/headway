import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildLines, readTable } from '../src/gtfs.ts'

const ORIGIN = { lon: -73.9857, lat: 40.75 }
const TOLERANCE_M = 10
const inputDir = process.argv[2] ?? 'gtfs'
const outputFile = join('public', 'data', 'lines.json')

const read = (file: string, columns: readonly string[]): string[][] =>
  readTable(readFileSync(join(inputDir, file), 'utf8'), columns)

const routes = read('routes.txt', ['route_id', 'route_short_name', 'route_color', 'route_text_color'])
const trips = read('trips.txt', ['route_id', 'shape_id', 'direction_id'])
const shapes = read('shapes.txt', ['shape_id', 'shape_pt_lat', 'shape_pt_lon', 'shape_pt_sequence'])

const { lines, stats } = buildLines(routes, trips, shapes, ORIGIN, TOLERANCE_M)
const json = JSON.stringify({ version: 1, origin: ORIGIN, toleranceMetres: TOLERANCE_M, lines })

mkdirSync(join('public', 'data'), { recursive: true })
writeFileSync(outputFile, json)

console.log(`Routes: ${stats.routes} (${lines.length} drawn)`)
console.log(`Without shapes: ${stats.routesWithoutShapes.join(', ') || 'none'}`)
console.log(`Shapes: ${stats.shapes}`)
console.log(`Points: ${stats.pointsBefore} -> ${stats.pointsAfter}`)
console.log(`Wrote ${outputFile} (${(json.length / 1024).toFixed(1)} KB)`)