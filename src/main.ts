import './style.css'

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

function draw(): void {
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(canvas.clientWidth * dpr)
  canvas.height = Math.round(canvas.clientHeight * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  ctx.fillStyle = '#0b0d10'
  ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight)

  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
  ctx.font = '500 20px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('headway', canvas.clientWidth / 2, canvas.clientHeight / 2)
}

window.addEventListener('resize', draw)
draw()