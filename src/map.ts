import type { Line } from './gtfs.ts'

/** The smallest box around every point of every line, in metres. */
export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** How metres map to screen pixels: screen = (x·scale + offsetX, −y·scale + offsetY). */
export interface View {
  scale: number
  offsetX: number
  offsetY: number
}

const HEX = /^[0-9A-F]{6}$/

/** Largest distance from the origin a point may be, in metres (1000 km; NYC spans about 60 km). */
export const MAX_COORDINATE_M = 1_000_000

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPath(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length >= 4 &&
    value.length % 2 === 0 &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= MAX_COORDINATE_M)
  )
}

/**
 * Checks data loaded from lines.json and returns its lines.
 * Treats the file as untrusted: every field is checked, and the first problem
 * found is reported with the line it was in.
 */
export function parseLinesFile(data: unknown): Line[] {
  if (!isRecord(data)) throw new Error('lines.json is not an object')
  if (data.version !== 1) throw new Error(`Unsupported lines.json version: ${String(data.version)}`)
  if (!Array.isArray(data.lines) || data.lines.length === 0) throw new Error('lines.json has no lines')

  return data.lines.map((raw, i): Line => {
    if (!isRecord(raw)) throw new Error(`Line ${i} is not an object`)
    const { id, name, color, textColor, paths } = raw
    if (typeof id !== 'string' || id === '') throw new Error(`Line ${i} has no id`)
    if (typeof name !== 'string') throw new Error(`Line ${id} has no name`)
    if (typeof color !== 'string' || !HEX.test(color)) throw new Error(`Line ${id} has a bad color`)
    if (typeof textColor !== 'string' || !HEX.test(textColor)) throw new Error(`Line ${id} has a bad textColor`)
    if (!Array.isArray(paths) || paths.length === 0 || !paths.every(isPath)) {
      throw new Error(`Line ${id} has a bad path`)
    }
    return { id, name, color, textColor, paths }
  })
}

/** The bounding box of all lines. Throws if there are no points. */
export function boundsOf(lines: readonly Line[]): Bounds {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const line of lines) {
    for (const path of line.paths) {
      for (let i = 0; i < path.length; i += 2) {
        minX = Math.min(minX, path[i])
        maxX = Math.max(maxX, path[i])
        minY = Math.min(minY, path[i + 1])
        maxY = Math.max(maxY, path[i + 1])
      }
    }
  }
  if (minX === Infinity) throw new Error('No points to fit')
  return { minX, minY, maxX, maxY }
}

/**
 * Scales and centres the bounds inside a width × height screen with `padding`
 * pixels on every side, keeping the aspect ratio (no stretching).
 * North is up, so metres' y is flipped for the screen.
 */
export function fitView(b: Bounds, width: number, height: number, padding: number): View {
  const spanX = b.maxX - b.minX
  const spanY = b.maxY - b.minY
  const availableX = Math.max(width - 2 * padding, 1)
  const availableY = Math.max(height - 2 * padding, 1)
  const scales = [spanX > 0 ? availableX / spanX : Infinity, spanY > 0 ? availableY / spanY : Infinity]
  const fitted = Math.min(...scales)
  const scale = Number.isFinite(fitted) ? fitted : 1
  const centreX = (b.minX + b.maxX) / 2
  const centreY = (b.minY + b.maxY) / 2
  return {
    scale,
    offsetX: width / 2 - centreX * scale,
    offsetY: height / 2 + centreY * scale,
  }
}