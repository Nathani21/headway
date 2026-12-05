/** Seconds in a day: GTFS service days can run past this (25:10:00 is 1:10 a.m. next day). */
export const DAY_S = 86_400

/**
 * Converts a GTFS time ("H:MM:SS" or "HH:MM:SS", hours may be 24 or more) into
 * seconds after the start of the service day. Throws on anything else.
 */
export function parseGtfsTime(text: string): number {
  const match = /^(\d{1,3}):([0-5]\d):([0-5]\d)$/.exec(text.trim())
  if (!match) throw new Error(`Bad GTFS time: "${text}"`)
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
}

/**
 * One scheduled train: a list of keyframes saying how far along its line's path
 * it is at each time. A stop gives two keyframes (arrive, depart) at the same
 * distance, so the train waits there.
 */
export interface Trip {
  /** Index into the lines array. */
  line: number
  /** Index into that line's paths. */
  path: number
  /** Seconds after the start of the service day, never decreasing. */
  times: readonly number[]
  /** Metres along the path at each time. */
  distances: readonly number[]
}

/**
 * How far along its path a trip is at time t (seconds after the service day
 * starts), interpolating linearly between keyframes. Undefined when the trip
 * hasn't started or has finished.
 */
export function distanceAt(trip: Trip, t: number): number | undefined {
  const { times, distances } = trip
  const last = times.length - 1
  if (last < 0 || t < times[0] || t > times[last]) return undefined
  if (t === times[last]) return distances[last]

  // Largest lo with times[lo] <= t; then times[lo + 1] > t, so the span is never 0.
  let lo = 0
  let hi = last
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (times[mid] <= t) lo = mid
    else hi = mid
  }
  const span = times[hi] - times[lo]
  return distances[lo] + ((distances[hi] - distances[lo]) * (t - times[lo])) / span
}

/** A trip that is running at a given moment, and how far along its path it is. */
export interface Running {
  trip: number
  distance: number
}

/**
 * Every trip running at a clock time (seconds after midnight, 0 to 86 399).
 * Also checks clock + 24 h, so yesterday's late trips (times past 24:00:00)
 * still show after midnight.
 */
export function runningAt(trips: readonly Trip[], clock: number): Running[] {
  const running: Running[] = []
  for (let i = 0; i < trips.length; i++) {
    const today = distanceAt(trips[i], clock)
    if (today !== undefined) {
      running.push({ trip: i, distance: today })
      continue
    }
    const yesterday = distanceAt(trips[i], clock + DAY_S)
    if (yesterday !== undefined) running.push({ trip: i, distance: yesterday })
  }
  return running
}