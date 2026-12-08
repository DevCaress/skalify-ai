import type { ChartNote } from '@/engine/chart'
import type { MidiDeviceInfo, MidiEvent, MidiSource, MidiStatus } from './types'

/**
 * Fuente simulada: reproduce el chart con un jitter humano (gaussiano).
 * Sirve para probar el motor y el render sin un piano conectado.
 *
 * Va sincronizada con el reloj de la canción (no con el reloj de pared), de
 * modo que si el juego se congela esperando al usuario, el simulador también
 * se detiene.
 */
export class SimulatedSource implements MidiSource {
  readonly id = 'simulated' as const
  readonly label = 'Simulado (sin piano)'

  private eventCbs = new Set<(event: MidiEvent) => void>()
  private deviceCbs = new Set<(devices: MidiDeviceInfo[]) => void>()
  private statusCbs = new Set<(status: MidiStatus, message?: string) => void>()
  private notes: ChartNote[] = []
  /** Instante (en tiempo de canción) en el que se emite cada nota. */
  private fireAt: number[] = []
  private released = new Set<number>()

  async connect(): Promise<MidiDeviceInfo[]> {
    this.emitStatus('connected')
    const devices: MidiDeviceInfo[] = [{ id: 'simulated', name: 'Simulador' }]
    for (const cb of this.deviceCbs) cb(devices)
    return devices
  }

  disconnect(): void {
    this.stop()
    this.emitStatus('idle')
  }

  selectDevice(): void {
    /* no hay dispositivos que elegir */
  }

  onEvent(cb: (event: MidiEvent) => void): () => void {
    this.eventCbs.add(cb)
    return () => this.eventCbs.delete(cb)
  }

  onDevices(cb: (devices: MidiDeviceInfo[]) => void): () => void {
    this.deviceCbs.add(cb)
    return () => this.deviceCbs.delete(cb)
  }

  onStatus(cb: (status: MidiStatus, message?: string) => void): () => void {
    this.statusCbs.add(cb)
    return () => this.statusCbs.delete(cb)
  }

  /** Carga las notas a tocar, con un pequeño jitter humano. */
  load(notes: ChartNote[], jitterMs = 35): void {
    this.stop()
    this.notes = notes
    this.fireAt = notes.map((note) => note.start + (gaussian() * jitterMs) / 1000)
  }

  /** Emite las notas cuyo instante ya ha llegado en el reloj de la canción. */
  update(playhead: number): void {
    for (let i = 0; i < this.notes.length; i++) {
      const note = this.notes[i]!
      const fireAt = this.fireAt[i]!
      if (fireAt > playhead) break
      this.emit({ type: 'noteon', note: note.pitch, velocity: note.velocity, time: performance.now() })
      const duration = Math.max(0.06, note.duration)
      window.setTimeout(() => {
        this.emit({ type: 'noteoff', note: note.pitch, time: performance.now() })
      }, duration * 1000)
    }
  }

  stop(): void {
    this.notes = []
    this.fireAt = []
    this.released.clear()
  }

  private emit(event: MidiEvent): void {
    for (const cb of this.eventCbs) cb(event)
  }

  private emitStatus(status: MidiStatus, message?: string): void {
    for (const cb of this.statusCbs) cb(status, message)
  }
}

/** Muestra gaussiana con media 0 y desviación 1 (Box-Muller). */
function gaussian(): number {
  let u = 0
  let v = 0
  while (u === 0) u = Math.random()
  while (v === 0) v = Math.random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}
