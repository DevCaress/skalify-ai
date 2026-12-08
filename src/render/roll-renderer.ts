import type { ChartNote } from '@/engine/chart'
import type { NoteFlash, NoteStatus } from '@/engine/session'
import { theme } from './theme'
import type { Layout } from './layout'

export interface RenderInput {
  layout: Layout
  notes: ChartNote[]
  statuses: NoteStatus[]
  flashes: Map<string, NoteFlash>
  expectedNoteId: string | null
  expectedPitch: number | null
  currentTime: number
  held: Set<number>
  /** Instantes (segundos) de las líneas de compás. */
  measureLines: number[]
  /** Marcadores de sección a dibujar. */
  sectionMarkers: { time: number; name: string }[]
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius)
    return
  }
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

export function renderRoll(ctx: CanvasRenderingContext2D, input: RenderInput): void {
  const { layout } = input
  ctx.clearRect(0, 0, layout.width, layout.height)
  ctx.fillStyle = theme.laneBackground
  ctx.fillRect(0, 0, layout.width, layout.height)

  drawGrid(ctx, input)
  drawNotes(ctx, input)
  drawHitLine(ctx, input)
  drawSectionMarkers(ctx, input)
}

/** Líneas verticales de las separaciones de tecla y horizontales de compás. */
function drawGrid(ctx: CanvasRenderingContext2D, input: RenderInput): void {
  const { layout, currentTime } = input

  ctx.save()
  ctx.strokeStyle = theme.gridLine
  ctx.lineWidth = 1
  ctx.beginPath()
  for (const key of layout.keyLayout.keys) {
    if (key.black) continue
    const x = Math.round(key.x) + 0.5
    ctx.moveTo(x, 0)
    ctx.lineTo(x, layout.height)
  }
  ctx.stroke()

  ctx.strokeStyle = theme.measureLine
  ctx.beginPath()
  for (const time of input.measureLines) {
    const y = Math.round(layout.y(time, currentTime)) + 0.5
    if (y < -10 || y > layout.height) continue
    ctx.moveTo(0, y)
    ctx.lineTo(layout.width, y)
  }
  ctx.stroke()
  ctx.restore()
}

function drawNotes(ctx: CanvasRenderingContext2D, input: RenderInput): void {
  const { layout, notes, statuses, flashes, expectedNoteId, currentTime } = input

  // Las notas blancas primero y las negras después, para que las negras queden
  // por encima cuando coinciden.
  const order = notes
    .map((note, index) => ({ note, index }))
    .sort((a, b) => {
      const blackA = layout.keyLayout.byPitch.get(a.note.pitch)?.black ?? false
      const blackB = layout.keyLayout.byPitch.get(b.note.pitch)?.black ?? false
      if (blackA !== blackB) return blackA ? 1 : -1
      return 0
    })

  for (const { note, index } of order) {
    const status = statuses[index] ?? 'pending'
    const key = layout.keyLayout.byPitch.get(note.pitch)
    if (!key) continue

    const yBottom = layout.y(note.start, currentTime)
    const yTop = layout.y(note.start + note.duration, currentTime)
    if (yBottom < -20 || yTop > layout.height + 20) continue

    const margin = key.black ? 1 : 2
    const x = key.x + margin
    const w = Math.max(4, key.width - margin * 2)
    const h = Math.max(5, yBottom - yTop)
    const y = yTop

    const flash = flashes.get(note.id)

    let fill: string = note.hand === 'right' ? theme.rightHand : theme.leftHand
    let alpha = 0.9

    if (status === 'hit') {
      fill = theme.hit
      alpha = 0.95
    } else if (status === 'missed') {
      fill = theme.miss
      alpha = 0.55
    } else if (status === 'skipped') {
      fill = theme.skipped
      alpha = 0.6
    }

    if (flash) {
      fill = flash.kind === 'hit' ? theme.hit : theme.miss
      alpha = 1
      ctx.save()
      ctx.shadowColor = flash.kind === 'hit' ? theme.hitGlow : theme.missGlow
      ctx.shadowBlur = 16
      ctx.fillStyle = fill
      roundRect(ctx, x, y, w, h, 4)
      ctx.fill()
      ctx.restore()
    }

    ctx.globalAlpha = alpha
    ctx.fillStyle = fill
    roundRect(ctx, x, y, w, h, 4)
    ctx.fill()
    ctx.globalAlpha = 1

    // La nota que espera el usuario se marca con un borde claro.
    if (note.id === expectedNoteId && status === 'pending' && !flash) {
      ctx.save()
      ctx.strokeStyle = theme.expectedRing
      ctx.lineWidth = 2
      ctx.shadowColor = theme.expectedRing
      ctx.shadowBlur = 10
      roundRect(ctx, x - 1, y - 1, w + 2, h + 2, 5)
      ctx.stroke()
      ctx.restore()
    }
  }
}

/** Línea de golpeo horizontal, justo encima del piano. */
function drawHitLine(ctx: CanvasRenderingContext2D, input: RenderInput): void {
  const { layout } = input
  ctx.save()
  ctx.strokeStyle = theme.hitLineGlow
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.moveTo(0, layout.hitLineY)
  ctx.lineTo(layout.width, layout.hitLineY)
  ctx.stroke()

  ctx.strokeStyle = theme.hitLine
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.moveTo(0, layout.hitLineY)
  ctx.lineTo(layout.width, layout.hitLineY)
  ctx.stroke()
  ctx.restore()
}

function drawSectionMarkers(ctx: CanvasRenderingContext2D, input: RenderInput): void {
  const { layout, currentTime } = input
  ctx.save()
  ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif'
  ctx.textBaseline = 'top'
  for (const marker of input.sectionMarkers) {
    const y = layout.y(marker.time, currentTime)
    if (y < -20 || y > layout.height) continue
    ctx.strokeStyle = theme.gridLineStrong
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, Math.round(y) + 0.5)
    ctx.lineTo(layout.width, Math.round(y) + 0.5)
    ctx.stroke()

    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    ctx.fillText(marker.name, 8, y + 4)
  }
  ctx.restore()
}
