import { describe, expect, it } from 'vitest'
import { projectLocal } from './geo'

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