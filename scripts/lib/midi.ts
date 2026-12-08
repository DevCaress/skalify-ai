/**
 * Parser MIDI mínimo (Standard MIDI File) escrito a propósito.
 *
 * Solo necesitamos: metadatos de cabecera, mapa de tempo, compás, nombres de
 * pista y las notas con su duración. Evita depender de una librería que
 * envejezca mal para algo tan acotado.
 */

export interface RawNote {
  tick: number
  pitch: number
  velocity: number
  durationTicks: number
}

export interface RawTrack {
  name: string
  notes: RawNote[]
}

export interface TempoEvent {
  tick: number
  microsecondsPerQuarter: number
  bpm: number
}

export interface TimeSignatureEvent {
  tick: number
  numerator: number
  denominator: number
}

export interface MidiFile {
  format: number
  ppqn: number
  tracks: RawTrack[]
  tempos: TempoEvent[]
  timeSignatures: TimeSignatureEvent[]
}

const META_TRACK_NAME = 0x03
const META_TEMPO = 0x51
const META_TIME_SIGNATURE = 0x58

class Reader {
  pos = 0
  constructor(readonly data: Uint8Array) {}

  u8(): number {
    return this.data[this.pos++]!
  }

  u16(): number {
    const v = (this.data[this.pos]! << 8) | this.data[this.pos + 1]!
    this.pos += 2
    return v
  }

  u32(): number {
    const v =
      ((this.data[this.pos]! << 24) |
        (this.data[this.pos + 1]! << 16) |
        (this.data[this.pos + 2]! << 8) |
        this.data[this.pos + 3]!) >>>
      0
    this.pos += 4
    return v
  }

  /** Variable-length quantity (7 bits por byte, MSB = continuación). */
  varlen(): number {
    let value = 0
    for (;;) {
      const byte = this.u8()
      value = (value << 7) | (byte & 0x7f)
      if ((byte & 0x80) === 0) return value
    }
  }

  bytes(n: number): Uint8Array {
    const out = this.data.subarray(this.pos, this.pos + n)
    this.pos += n
    return out
  }

  ascii(n: number): string {
    return new TextDecoder('latin1').decode(this.bytes(n))
  }
}

export function parseMidi(data: Uint8Array): MidiFile {
  const r = new Reader(data)
  if (r.ascii(4) !== 'MThd') throw new Error('No es un fichero MIDI válido')
  const headerLength = r.u32()
  if (headerLength < 6) throw new Error('Cabecera MIDI demasiado corta')
  const format = r.u16()
  const trackCount = r.u16()
  const division = r.u16()
  if (division & 0x8000) throw new Error('División SMPTE no soportada')
  const ppqn = division

  const tracks: RawTrack[] = []
  const tempos: TempoEvent[] = []
  const timeSignatures: TimeSignatureEvent[] = []

  for (let t = 0; t < trackCount; t++) {
    if (r.ascii(4) !== 'MTrk') throw new Error(`Pista ${t} inválida`)
    const length = r.u32()
    const end = r.pos + length
    let tick = 0
    let runningStatus: number | null = null
    let name = ''
    /** Notas abiertas por tono (pila: un tono puede ser repiqueado). */
    const pending = new Map<number, number[]>()
    const notes: RawNote[] = []
    let lastVelocity = 64

    while (r.pos < end) {
      tick += r.varlen()
      let status = r.u8()
      if (status < 0x80) {
        if (runningStatus === null) throw new Error('Running status sin estado previo')
        status = runningStatus
      } else if (status < 0xf0) {
        runningStatus = status
      }

      if (status === 0xff) {
        const type = r.u8()
        const len = r.varlen()
        const payload = r.bytes(len)
        if (type === META_TRACK_NAME) {
          name = new TextDecoder('latin1').decode(payload)
        } else if (type === META_TEMPO) {
          const us = (payload[0]! << 16) | (payload[1]! << 8) | payload[2]!
          tempos.push({ tick, microsecondsPerQuarter: us, bpm: 60_000_000 / us })
        } else if (type === META_TIME_SIGNATURE) {
          timeSignatures.push({
            tick,
            numerator: payload[0]!,
            denominator: 1 << payload[1]!,
          })
        }
        continue
      }

      if (status === 0xf0 || status === 0xf7) {
        r.bytes(r.varlen())
        continue
      }

      const kind = status & 0xf0
      const data1 = r.u8()
      const data2 = kind === 0xc0 || kind === 0xd0 ? 0 : r.u8()

      if (kind === 0x90 && data2 > 0) {
        lastVelocity = data2
        const stack = pending.get(data1) ?? []
        stack.push(tick)
        pending.set(data1, stack)
      } else if (kind === 0x80 || (kind === 0x90 && data2 === 0)) {
        const stack = pending.get(data1)
        const start = stack?.shift()
        if (start !== undefined) {
          notes.push({ tick: start, pitch: data1, velocity: lastVelocity, durationTicks: tick - start })
        }
      }
    }

    tracks.push({ name, notes })
  }

  tempos.sort((a, b) => a.tick - b.tick)
  timeSignatures.sort((a, b) => a.tick - b.tick)

  return { format, ppqn, tracks, tempos, timeSignatures }
}

/** Convierte un tick a segundos usando el mapa de tempo. */
export function makeTickToSeconds(tempos: TempoEvent[], ppqn: number): (tick: number) => number {
  const map = tempos.length
    ? tempos
    : [{ tick: 0, microsecondsPerQuarter: 500_000, bpm: 120 }]
  return (tick: number): number => {
    let seconds = 0
    let currentTick = 0
    let currentUs = map[0]!.microsecondsPerQuarter
    for (const event of map) {
      if (event.tick >= tick) break
      seconds += ((event.tick - currentTick) / ppqn) * (currentUs / 1_000_000)
      currentTick = event.tick
      currentUs = event.microsecondsPerQuarter
    }
    seconds += ((tick - currentTick) / ppqn) * (currentUs / 1_000_000)
    return seconds
  }
}
