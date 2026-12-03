import { describe, expect, it } from 'vitest'
import { pointAt, projectLocal, toPolyline } from './geo'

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