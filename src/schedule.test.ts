import { describe, expect, it } from 'vitest'
import { DAY_S, distanceAt, parseGtfsTime, runningAt } from './schedule.ts'
import type { Trip } from './schedule.ts'

const trip = (times: number[], distances: number[]): Trip => ({ line: 0, path: 0, times, distances })

describe('parseGtfsTime', () => {
  it.each([
    ['00:00:00', 0],
    ['7:05:09', 7 * 3600 + 5 * 60 + 9],
    ['23:59:59', DAY_S - 1],
    ['24:00:00', DAY_S],
    ['25:10:00', DAY_S + 70 * 60],
    [' 08:30:00 ', 8 * 3600 + 30 * 60],
  ])('reads %s as %i s', (text: string, seconds: number) => {
    expect(parseGtfsTime(text)).toBe(seconds)
  })

  it.each(['24:60:00', '12:00:60', '12:5:00', '', 'a:00:00', '1234:00:00', '12:00'])('rejects "%s"', (text: string) => {
    expect(() => parseGtfsTime(text)).toThrow('Bad GTFS time')
  })
})

describe('distanceAt', () => {
  // Leaves at 100 s, reaches a stop 600 m away at 160 s, waits 30 s, then 900 m more by 250 s.
  const t = trip([100, 160, 190, 250], [0, 600, 600, 1500])

  it.each([
    [100, 0],
    [130, 300],
    [160, 600],
    [175, 600],
    [190, 600],
    [220, 1050],
    [250, 1500],
  ])('at %i s is %i m along', (time: number, metres: number) => {
    expect(distanceAt(t, time)).toBeCloseTo(metres, 10)
  })

  it('is undefined before the first and after the last keyframe', () => {
    expect(distanceAt(t, 99)).toBeUndefined()
    expect(distanceAt(t, 251)).toBeUndefined()
  })

  it('never divides by zero when two keyframes share a time', () => {
    expect(distanceAt(trip([100, 100, 200], [0, 50, 150]), 100)).toBeCloseTo(50, 10)
  })

  it('is undefined for a trip with no keyframes', () => {
    expect(distanceAt(trip([], []), 0)).toBeUndefined()
  })
})

describe('runningAt', () => {
  const lateNight = trip([86_000, 87_000], [0, 1000]) // 23:53:20 to 24:10:00
  const early = trip([300, 400], [0, 100]) // 00:05:00 to 00:06:40

  it('finds a trip before midnight on its own service day', () => {
    expect(runningAt([lateNight, early], 86_500)).toEqual([{ trip: 0, distance: 500 }])
  })

  it("finds yesterday's late trip after midnight (00:03:20 is 24:03:20 of the day before)", () => {
    expect(runningAt([lateNight, early], 200)).toEqual([{ trip: 0, distance: 600 }])
  })

  it('finds both when they overlap', () => {
    expect(runningAt([lateNight, early], 350)).toEqual([
      { trip: 0, distance: 750 },
      { trip: 1, distance: 50 },
    ])
  })

  it('returns nothing when no trip is running', () => {
    expect(runningAt([lateNight, early], 1000)).toEqual([])
  })
})