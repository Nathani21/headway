import { describe, expect, it } from 'vitest'
import { distanceToSegment, locate, pointAt, projectLocal, simplify, toPolyline } from './geo'

const NYC = { lon: -73.9857, lat: 40.75 }

describe('projectLocal', () => {
  it('maps the origin to (0, 0)', () => {
    const p = projectLocal(NYC, NYC)
    expect(p.x).toBeCloseTo(0, 10)
    expect(p.y).toBeCloseTo(0, 10)
  })

  it('turns 0.01° of latitude into about 1112 m north', () => {
    const p = projectLocal({ lon: NYC.lon, lat: NYC.lat + 0.01 }, NYC)
    expect(p.x).toBeCloseTo(0, 10)
    expect(p.y).toBeCloseTo(1111.95, 1)
  })

  it('shrinks longitude by cos(latitude): 0.01° east is about 842 m at 40.75°N', () => {
    const p = projectLocal({ lon: NYC.lon + 0.01, lat: NYC.lat }, NYC)
    expect(p.x).toBeCloseTo(842.37, 1)
    expect(p.y).toBeCloseTo(0, 10)
  })

  it('gives negative values west and south of the origin', () => {
    const p = projectLocal({ lon: NYC.lon - 0.01, lat: NYC.lat - 0.01 }, NYC)
    expect(p.x).toBeLessThan(0)
    expect(p.y).toBeLessThan(0)
  })
})


describe('toPolyline', () => {
  it('measures an L shape: 3 m east then 4 m north is 7 m', () => {
    const line = toPolyline([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }])
    expect(line.cumulative).toEqual([0, 3, 7])
    expect(line.length).toBeCloseTo(7, 10)
  })

  it('measures a diagonal with Pythagoras (3-4-5 triangle)', () => {
    expect(toPolyline([{ x: 0, y: 0 }, { x: 3, y: 4 }]).length).toBeCloseTo(5, 10)
  })

  it('gives a single point a length of 0', () => {
    expect(toPolyline([{ x: 5, y: 6 }]).length).toBeCloseTo(0, 10)
  })

    it('keeps its own copy, so changing the input later has no effect', () => {
    const input = [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    const line = toPolyline(input)
    input[1].x = 20
    input.push({ x: 99, y: 99 })
    expect(line.length).toBeCloseTo(10, 10)
    expect(line.points).toHaveLength(2)
    const mid = pointAt(line, 5)
    expect(mid.x).toBeCloseTo(5, 10)
    expect(mid.y).toBeCloseTo(0, 10)
  })
  
  it('rejects an empty list', () => {
    expect(() => toPolyline([])).toThrow(RangeError)
  })
})

describe('pointAt', () => {
  const L = toPolyline([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }])

  it.each([
    [0, 0, 0],
    [1.5, 1.5, 0],
    [3, 3, 0],
    [5, 3, 2],
    [7, 3, 4],
  ])('at %f m is (%f, %f)', (d, x, y) => {
    const p = pointAt(L, d)
    expect(p.x).toBeCloseTo(x, 10)
    expect(p.y).toBeCloseTo(y, 10)
  })

  it('halfway along a 3-4-5 diagonal is (1.5, 2)', () => {
    const p = pointAt(toPolyline([{ x: 0, y: 0 }, { x: 3, y: 4 }]), 2.5)
    expect(p.x).toBeCloseTo(1.5, 10)
    expect(p.y).toBeCloseTo(2, 10)
  })

  it('clamps distances before the start and past the end', () => {
    expect(pointAt(L, -2)).toEqual({ x: 0, y: 0 })
    expect(pointAt(L, 10)).toEqual({ x: 3, y: 4 })
  })

  it('skips repeated points instead of dividing by zero', () => {
    const line = toPolyline([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 2, y: 0 }])
    expect(pointAt(line, 1)).toEqual({ x: 1, y: 0 })
  })

  it('returns a copy of the only point of a one-point line', () => {
    const only = { x: 5, y: 6 }
    const p = pointAt(toPolyline([only]), 3)
    expect(p).toEqual(only)
    expect(p).not.toBe(only)
  })

  it('rejects NaN and Infinity', () => {
    expect(() => pointAt(L, Number.NaN)).toThrow(RangeError)
    expect(() => pointAt(L, Infinity)).toThrow(RangeError)
  })
})


const pts = (xy: Array<[number, number]>) => xy.map(([x, y]) => ({ x, y }))

describe('distanceToSegment', () => {
  const a = { x: 0, y: 0 }
  const b = { x: 4, y: 0 }

  it('measures straight across when the point is beside the segment', () => {
    expect(distanceToSegment({ x: 2, y: 3 }, a, b)).toBeCloseTo(3, 10)
  })

  it('measures to the nearest end when the point is past it (3-4-5)', () => {
    expect(distanceToSegment({ x: 7, y: 4 }, a, b)).toBeCloseTo(5, 10)
    expect(distanceToSegment({ x: -3, y: -4 }, a, b)).toBeCloseTo(5, 10)
  })

  it('treats a zero-length segment as a point', () => {
    expect(distanceToSegment({ x: 3, y: 4 }, a, a)).toBeCloseTo(5, 10)
  })
})

describe('simplify', () => {
  it('drops points that lie on a straight line', () => {
    expect(simplify(pts([[0, 0], [1, 0], [2, 0], [3, 0]]), 0)).toEqual(pts([[0, 0], [3, 0]]))
  })

  it('keeps a bump bigger than the tolerance and drops one that is not', () => {
    const bump = pts([[0, 0], [1, 1], [2, 0]])
    expect(simplify(bump, 0.5)).toHaveLength(3)
    expect(simplify(bump, 2)).toHaveLength(2)
  })

  it('drops a point exactly at the tolerance (it must be strictly farther)', () => {
    expect(simplify(pts([[0, 0], [1, 1], [2, 0]]), 1)).toHaveLength(2)
  })

  it('matches the standard worked example', () => {
    const line = pts([[0, 0], [1, 0.1], [2, -0.1], [3, 5], [4, 6], [5, 7], [6, 8.1], [7, 9], [8, 9], [9, 9]])
    expect(simplify(line, 1)).toEqual(pts([[0, 0], [2, -0.1], [3, 5], [7, 9], [9, 9]]))
  })

  it('keeps both sides of a U-turn', () => {
    const uTurn = pts([[0, 0], [10, 0], [10, 1], [0, 1]])
    expect(simplify(uTurn, 0.5)).toEqual(uTurn)
  })

  it('returns copies for 0, 1 and 2 points', () => {
    expect(simplify([], 1)).toEqual([])
    const one = { x: 1, y: 2 }
    const out = simplify([one], 1)
    expect(out).toEqual([one])
    expect(out[0]).not.toBe(one)
  })

  it('rejects a negative or non-finite tolerance', () => {
    expect(() => simplify(pts([[0, 0], [1, 1], [2, 0]]), -1)).toThrow(RangeError)
    expect(() => simplify(pts([[0, 0], [1, 1], [2, 0]]), Number.NaN)).toThrow(RangeError)
  })
})


describe('locate', () => {
  const L = toPolyline([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }])

  it.each([
    ['beside the first segment', { x: 1, y: -2 }, 1, 2],
    ['beside the second segment', { x: 5, y: 2 }, 5, 2],
    ['on the corner', { x: 3, y: 0 }, 3, 0],
    ['before the start (offset √2)', { x: -1, y: -1 }, 0, Math.SQRT2],
    ['past the end (offset √2)', { x: 4, y: 5 }, 7, Math.SQRT2],
  ])('places a point %s', (_: string, p: { x: number; y: number }, distance: number, offset: number) => {
    const at = locate(L, p)
    expect(at.distance).toBeCloseTo(distance, 10)
    expect(at.offset).toBeCloseTo(offset, 10)
  })

  it('picks the earlier place when two are equally close', () => {
    // (1, 2) is 2 m from (1, 0) on the first segment and 2 m from (3, 2) on the second
    expect(locate(L, { x: 1, y: 2 }).distance).toBeCloseTo(1, 10)
  })

  it('measures from the only point of a one-point line', () => {
    const at = locate(toPolyline([{ x: 1, y: 1 }]), { x: 4, y: 5 })
    expect(at.distance).toBe(0)
    expect(at.offset).toBeCloseTo(5, 10)
  })
})