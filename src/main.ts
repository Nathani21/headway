import './style.css'
import type { Line } from './gtfs.ts'
import { boundsOf, fitView, parseLinesFile } from './map.ts'
import type { Bounds } from './map.ts'

const BACKGROUND = '#0b0d10'
const PADDING_PX = 24

function getCanvas(): HTMLCanvasElement {
  const canvas = document.querySelector<HTMLCanvasElement>('#map')
  if (!canvas) throw new Error('Missing #map canvas')
  return canvas
}

function getContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D is not supported')
  return ctx
}

const canvas = getCanvas()
const ctx = getContext(canvas)

let lines: Line[] = []
let bounds: Bounds | null = null
let message = 'headway'

function tracePaths(line: Line, scale: number, offsetX: number, offsetY: number): void {
  ctx.beginPath()
  for (const path of line.paths) {
    ctx.moveTo(path[0] * scale + offsetX, -path[1] * scale + offsetY)
    for (let i = 2; i < path.length; i += 2) {
      ctx.lineTo(path[i] * scale + offsetX, -path[i + 1] * scale + offsetY)
    }
  }
}

function draw(): void {
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.fillStyle = BACKGROUND
  ctx.fillRect(0, 0, width, height)

  if (!bounds) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
    ctx.font = '500 16px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(message, width / 2, height / 2)
    return
  }

  const { scale, offsetX, offsetY } = fitView(bounds, width, height, PADDING_PX)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.globalCompositeOperation = 'lighter'

  // Glow: a wide, faint stroke under each line. 'lighter' adds colours where lines overlap.
  for (const line of lines) {
    tracePaths(line, scale, offsetX, offsetY)
    ctx.strokeStyle = `#${line.color}`
    ctx.globalAlpha = 0.12
    ctx.lineWidth = 6
    ctx.stroke()
  }

  // Core: a thin, bright stroke on top.
  for (const line of lines) {
    tracePaths(line, scale, offsetX, offsetY)
    ctx.strokeStyle = `#${line.color}`
    ctx.globalAlpha = 0.9
    ctx.lineWidth = 1.25
    ctx.stroke()
  }
}

async function load(): Promise<void> {
  try {
    const response = await fetch('/data/lines.json')
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    lines = parseLinesFile(await response.json())
    bounds = boundsOf(lines)
  } catch (error) {
    console.error('Could not load the subway lines:', error)
    message = 'Could not load the subway lines. Try refreshing.'
  }
  draw()
}

window.addEventListener('resize', draw)
draw()
void load()