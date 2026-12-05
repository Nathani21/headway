import { describe, expect, it } from 'vitest'
import type { Line } from './gtfs.ts'
import { MAX_COORDINATE_M, boundsOf, fitView, parseLinesFile } from './map.ts'

const line = (paths: number[][]): Line => ({ id: 'A', name: 'A', color: '0039A6', textColor: 'FFFFFF', paths })
const toScreen = (v: { scale: number; offsetX: number; offsetY: number }, x: number, y: number) => ({
  x: x * v.scale + v.offsetX,
  y: -y * v.scale + v.offsetY,
})

describe('parseLinesFile', () => {
  const good = { version: 1, lines: [line([[0, 0, 10, 10]])] }

  it('returns the lines of a valid file', () => {
    expect(parseLinesFile(good)).toEqual(good.lines)
  })

  it.each([
    ['not an object', null, 'not an object'],
    ['an array', [], 'not an object'],
    ['a wrong version', { version: 2, lines: good.lines }, 'Unsupported lines.json version: 2'],
    ['no lines', { version: 1, lines: [] }, 'has no lines'],
    ['a line that is not an object', { version: 1, lines: [42] }, 'Line 0 is not an object'],
    ['an empty id', { version: 1, lines: [{ ...good.lines[0], id: '' }] }, 'Line 0 has no id'],
    ['a lowercase colour', { version: 1, lines: [{ ...good.lines[0], color: '0039a6' }] }, 'Line A has a bad color'],
    ['a colour with #', { version: 1, lines: [{ ...good.lines[0], color: '#0039A6' }] }, 'Line A has a bad color'],
    ['a bad text colour', { version: 1, lines: [{ ...good.lines[0], textColor: 'white' }] }, 'Line A has a bad textColor'],
    ['no paths', { version: 1, lines: [line([])] }, 'Line A has a bad path'],
    ['a one-point path', { version: 1, lines: [line([[0, 0]])] }, 'Line A has a bad path'],
    ['an odd number of values', { version: 1, lines: [line([[0, 0, 1, 1, 2]])] }, 'Line A has a bad path'],
    ['a string in a path', { version: 1, lines: [{ ...good.lines[0], paths: [[0, 0, '1', 1]] }] }, 'Line A has a bad path'],
    ['null in a path (what JSON makes of NaN)', { version: 1, lines: [{ ...good.lines[0], paths: [[0, 0, null, 1]] }] }, 'Line A has a bad path'],
  ])('rejects %s', (_: string, data: unknown, message: string) => {
    expect(() => parseLinesFile(data)).toThrow(message)
  })

  
  it('rejects huge coordinates that would overflow the screen maths (1e308 + 1e308 = Infinity)', () => {
    expect(() => parseLinesFile({ version: 1, lines: [line([[1e308, 0, 1e308, 100]])] })).toThrow('Line A has a bad path')
  })

  it('accepts coordinates up to the limit and rejects one metre past it', () => {
    const atLimit = { version: 1, lines: [line([[-MAX_COORDINATE_M, 0, MAX_COORDINATE_M, 0]])] }
    const pastLimit = { version: 1, lines: [line([[0, 0, MAX_COORDINATE_M + 1, 0]])] }
    expect(parseLinesFile(atLimit)).toEqual(atLimit.lines)
    expect(() => parseLinesFile(pastLimit)).toThrow('Line A has a bad path')
  })
})

describe('boundsOf', () => {
  it('covers every point of every path of every line', () => {
    const lines = [line([[0, 5, 10, -3]]), line([[-2, 0, 4, 4], [7, 12, 8, 1]])]
    expect(boundsOf(lines)).toEqual({ minX: -2, minY: -3, maxX: 10, maxY: 12 })
  })

  it('throws when there is nothing to fit', () => {
    expect(() => boundsOf([])).toThrow('No points to fit')
  })
})

describe('fitView', () => {
  it('fits a 100 m square into 300 px with 50 px padding at 2 px per metre', () => {
    const v = fitView({ minX: 0, minY: 0, maxX: 100, maxY: 100 }, 300, 300, 50)
    expect(v.scale).toBeCloseTo(2, 10)
    const bottomLeft = toScreen(v, 0, 0)
    const topRight = toScreen(v, 100, 100)
    expect(bottomLeft.x).toBeCloseTo(50, 10)
    expect(bottomLeft.y).toBeCloseTo(250, 10)
    expect(topRight.x).toBeCloseTo(250, 10)
    expect(topRight.y).toBeCloseTo(50, 10)
  })

  it('keeps the aspect ratio and centres the short side (200 × 100 m in 300 × 300 px)', () => {
    const v = fitView({ minX: 0, minY: 0, maxX: 200, maxY: 100 }, 300, 300, 0)
    expect(v.scale).toBeCloseTo(1.5, 10)
    const centre = toScreen(v, 100, 50)
    expect(centre.x).toBeCloseTo(150, 10)
    expect(centre.y).toBeCloseTo(150, 10)
    const bottomLeft = toScreen(v, 0, 0)
    expect(bottomLeft.x).toBeCloseTo(0, 10)
    expect(bottomLeft.y).toBeCloseTo(225, 10)
  })

  it('uses scale 1 and centres a single point', () => {
    const v = fitView({ minX: 5, minY: 5, maxX: 5, maxY: 5 }, 100, 80, 10)
    expect(v.scale).toBe(1)
    const p = toScreen(v, 5, 5)
    expect(p.x).toBeCloseTo(50, 10)
    expect(p.y).toBeCloseTo(40, 10)
  })

  it('stays positive when the padding is bigger than the screen', () => {
    const v = fitView({ minX: 0, minY: 0, maxX: 100, maxY: 100 }, 50, 50, 40)
    expect(v.scale).toBeGreaterThan(0)
  })
})