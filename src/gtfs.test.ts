import { describe, expect, it } from 'vitest'
import { buildLines, parseCsv, readTable } from './gtfs.ts'

describe('parseCsv', () => {
  it('handles quoted commas, doubled quotes, CRLF and blank lines', () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\n\n1,\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['1', ''],
    ])
  })

  it('strips a byte-order mark and reads a last line with no newline', () => {
    expect(parseCsv('\uFEFFh1,h2\nv1,v2')).toEqual([
      ['h1', 'h2'],
      ['v1', 'v2'],
    ])
  })

  it('keeps a newline that is inside quotes', () => {
    expect(parseCsv('"multi\nline",z')).toEqual([['multi\nline', 'z']])
  })
})

describe('readTable', () => {
  it('picks columns by name, in the order asked for, padding short rows', () => {
    expect(readTable('b,a,c\n1,2,3\n4\n', ['a', 'b'])).toEqual([
      ['2', '1'],
      ['', '4'],
    ])
  })

  it('names the missing column and the ones it found', () => {
    expect(() => readTable('a,b\n1,2', ['c'])).toThrow('Missing column "c" (found: a, b)')
  })

  it('rejects an empty file', () => {
    expect(() => readTable('', ['c'])).toThrow('The file is empty')
  })
})

describe('buildLines', () => {
  // At the equator 0.001° is 111.195 m both ways, so points round to 0, ±111.
  const ORIGIN = { lon: 0, lat: 0 }
  const routes = [
    ['1', '1', 'ee352e', ''],
    ['A', 'A', 'not-a-colour', '000000'],
    ['GS', 'S', '', ''],
  ]
  const trips = [
    ['1', 'S1', '0'],
    ['1', 'S1', '0'],
    ['1', 'S1-back', '1'],
    ['A', 'SA', '0'],
    ['GS', '', '0'],
  ]
  const shapes = [
    // S1 arrives out of order, with a middle point on the straight line
    ['S1', '0', '0.001', '2'],
    ['S1', '0', '0', '0'],
    ['S1', '0', '0.0005', '1'],
    ['S1-back', '1', '1', '0'],
    ['S1-back', '2', '2', '1'],
    ['SA', '0.001', '0', '0'],
    ['SA', '-0.001', '0', '1'],
  ]
  const { lines, stats } = buildLines(routes, trips, shapes, ORIGIN, 10)

  it('uses each direction-0 shape once, sorted by sequence, simplified and rounded', () => {
    expect(lines[0].paths).toEqual([[0, 0, 111, 0]])
  })

  it('ignores direction-1 shapes', () => {
    expect(stats.shapes).toBe(2)
    expect(stats.pointsBefore).toBe(5)
    expect(stats.pointsAfter).toBe(4)
  })

  it('upper-cases good colours and falls back for bad or empty ones', () => {
    expect(lines[0].color).toBe('EE352E')
    expect(lines[0].textColor).toBe('FFFFFF')
    expect(lines[1].color).toBe('808183')
    expect(lines[1].textColor).toBe('000000')
  })

  it('projects north as positive y', () => {
    expect(lines[1].paths).toEqual([[0, 111, 0, -111]])
  })

  it('skips routes with no shape and reports them', () => {
    expect(lines).toHaveLength(2)
    expect(stats.routes).toBe(3)
    expect(stats.routesWithoutShapes).toEqual(['GS'])
  })

  it('rejects a shape point that is not a number', () => {
    expect(() => buildLines(routes, trips, [['S1', 'x', '0', '0']], ORIGIN, 10)).toThrow('Bad shape point in "S1"')
  })
  
  it.each([
    ['empty latitude', ['S1', '', '0', '0']],
    ['empty longitude', ['S1', '0', '', '0']],
    ['blank sequence', ['S1', '0', '0', ' ']],
  ])('rejects an %s instead of reading it as 0', (_, row) => {
    expect(() => buildLines(routes, trips, [row], ORIGIN, 10)).toThrow('Bad shape point in "S1"')
  })

  it('rejects a short shapes.txt row (readTable pads missing fields with "")', () => {
    const columns = ['shape_id', 'shape_pt_lat', 'shape_pt_lon', 'shape_pt_sequence']
    const rows = readTable('shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\nS1,40.7\n', columns)
    expect(() => buildLines(routes, trips, rows, ORIGIN, 10)).toThrow('Bad shape point in "S1"')
  })

  it("still accepts an explicit '0'", () => {
    const zeros = [
      ['S1', '0', '0', '0'],
      ['S1', '0', '0.001', '1'],
    ]
    expect(() => buildLines(routes, trips, zeros, ORIGIN, 10)).not.toThrow()
  })
})