import type { ChartNote } from '@/engine/chart'
import type { NoteFlash, NoteStatus } from '@/engine/session'
import { isBlackKey } from '@/engine/notes'
import { theme } from './theme'
import { KEYBOARD_STRIP_W, type Layout } from './layout'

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

  // Fondo del carril
  ctx.fillStyle = theme.laneBackground
  ctx.fillRect(0, 0, layout.width, layout.height)

  drawGrid(ctx, input)
  drawPianoStrip(ctx, input)
  // La línea de golpeo va debajo de las notas: si no, tapa el color del
  // acierto o del fallo justo en el momento en que se ve.
  drawHitLine(ctx, input)
  drawNotes(ctx, input)
  drawSectionMarkers(ctx, input)
}

function drawGrid(ctx: CanvasRenderingContext2D, input: RenderInput): void {
  const { layout, currentTime } = input
  ctx.save()
  ctx.strokeStyle = theme.gridLine
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let pitch = layout.lowMidi; pitch <= layout.highMidi; pitch++) {
    const y = Math.round(layout.y(pitch)) - layout.pxPerSemitone / 2
    ctx.moveTo(KEYBOARD_STRIP_W, y + 0.5)
    ctx.lineTo(layout.width, y + 0.5)
  }
  ctx.stroke()

  // Líneas de compás
  ctx.strokeStyle = theme.measureLine
  ctx.beginPath()
  for (const time of input.measureLines) {
    const x = Math.round(layout.x(time, currentTime)) + 0.5
    if (x < KEYBOARD_STRIP_W || x > layout.width) continue
    ctx.moveTo(x, 0)
    ctx.lineTo(x, layout.height)
  }
  ctx.stroke()
  ctx.restore()
}

function drawPianoStrip(ctx: CanvasRenderingContext2D, input: RenderInput): void {
  const { layout, held, expectedPitch } = input

  ctx.save()

  // Teclas blancas: banda continua y clara con separadores finos.
  for (let pitch = layout.lowMidi; pitch <= layout.highMidi; pitch++) {
    if (isBlackKey(pitch)) continue
    const y = layout.y(pitch) - layout.pxPerSemitone / 2
    const h = layout.pxPerSemitone
    ctx.fillStyle = held.has(pitch) ? theme.whiteKeyActive : theme.whiteKey
    ctx.fillRect(0, y, KEYBOARD_STRIP_W, h)
    ctx.strokeStyle = 'rgba(11, 13, 22, 0.55)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, Math.round(y) + 0.5)
    ctx.lineTo(KEYBOARD_STRIP_W, Math.round(y) + 0.5)
    ctx.stroke()
  }

  // Teclas negras: más estrechas, apoyadas en el borde izquierdo (el "fondo" del piano).
  const blackWidth = KEYBOARD_STRIP_W * 0.58
  for (let pitch = layout.lowMidi; pitch <= layout.highMidi; pitch++) {
    if (!isBlackKey(pitch)) continue
    const y = layout.y(pitch) - layout.pxPerSemitone / 2
    const h = layout.pxPerSemitone
    ctx.fillStyle = held.has(pitch) ? theme.blackKeyActive : theme.blackKey
    ctx.fillRect(0, y, blackWidth, h)
    ctx.strokeStyle = 'rgba(11, 13, 22, 0.8)'
    ctx.lineWidth = 1
    ctx.strokeRect(0.5, Math.round(y) + 0.5, blackWidth - 1, h - 1)
  }

  // Marca de la tecla que hay que tocar ahora mismo.
  if (expectedPitch !== null) {
    const y = layout.y(expectedPitch) - layout.pxPerSemitone / 2
    ctx.fillStyle = theme.expectedRing
    ctx.fillRect(KEYBOARD_STRIP_W - 5, y, 5, layout.pxPerSemitone)
  }

  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  ctx.fillRect(KEYBOARD_STRIP_W - 1, 0, 1, layout.height)
  ctx.restore()
}

function drawNotes(ctx: CanvasRenderingContext2D, input: RenderInput): void {
  const { layout, notes, statuses, flashes, expectedNoteId, currentTime } = input

  for (let i = 0; i < notes.length; i++) {
    const note = notes[i]!
    const status = statuses[i] ?? 'pending'
    const x1 = layout.x(note.start, currentTime)
    const x2 = layout.x(note.start + note.duration, currentTime)
    if (x2 < -20 || x1 > layout.width + 20) continue

    const w = Math.max(8, x2 - x1)
    const y = layout.y(note.pitch) - layout.pxPerSemitone / 2 + 2
    const h = Math.max(5, layout.pxPerSemitone - 4)
    const flash = flashes.get(note.id)

    let fill: string = note.hand === 'right' ? theme.rightHand : theme.leftHand
    let alpha = 0.92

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
      roundRect(ctx, x1, y, w, h, 4)
      ctx.fill()
      ctx.restore()
    }

    ctx.globalAlpha = alpha
    ctx.fillStyle = fill
    roundRect(ctx, x1, y, w, h, 4)
    ctx.fill()
    ctx.globalAlpha = 1

    // Borde de la nota esperada: la que hay que tocar ahora mismo.
    // Si la nota acaba de fallar o de acertarse, su color manda sobre el halo.
    if (note.id === expectedNoteId && status === 'pending' && !flash) {
      ctx.save()
      ctx.strokeStyle = theme.expectedRing
      ctx.lineWidth = 2
      ctx.shadowColor = theme.expectedRing
      ctx.shadowBlur = 12
      roundRect(ctx, x1 - 1, y - 1, w + 2, h + 2, 5)
      ctx.stroke()
      ctx.restore()
    }
  }
}

function drawHitLine(ctx: CanvasRenderingContext2D, input: RenderInput): void {
  const { layout } = input
  ctx.save()
  ctx.strokeStyle = theme.hitLineGlow
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.moveTo(layout.hitLineX, 0)
  ctx.lineTo(layout.hitLineX, layout.height)
  ctx.stroke()

  ctx.strokeStyle = theme.hitLine
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.moveTo(layout.hitLineX, 0)
  ctx.lineTo(layout.hitLineX, layout.height)
  ctx.stroke()
  ctx.restore()
}

function drawSectionMarkers(ctx: CanvasRenderingContext2D, input: RenderInput): void {
  const { layout, currentTime } = input
  ctx.save()
  ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif'
  ctx.textBaseline = 'top'
  for (const marker of input.sectionMarkers) {
    const x = layout.x(marker.time, currentTime)
    if (x < KEYBOARD_STRIP_W - 40 || x > layout.width) continue
    ctx.strokeStyle = theme.gridLineStrong
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(Math.round(x) + 0.5, 0)
    ctx.lineTo(Math.round(x) + 0.5, layout.height)
    ctx.stroke()

    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    ctx.fillText(marker.name, x + 6, 6)
  }
  ctx.restore()
}
