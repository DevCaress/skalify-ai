import type { ChartNote } from '@/engine/chart'
import { PianoVoice } from './piano'

/**
 * Reproduce la canción de referencia.
 *
 * La programación se hace por ventanas a partir del *reloj de la canción* (no
 * del reloj de pared), de modo que si el juego se congela esperando al
 * usuario, la música también se detiene: no se adelanta al jugador.
 */
export class SongPlayer {
  private ctx: AudioContext
  private destination: AudioNode
  private voices = new Map<string, { voice: PianoVoice; pitch: number }>()
  private index = 0
  private notes: ChartNote[] = []
  /**
   * Cuánto se programa por delante. Con el juego congelado esperando al
   * jugador, una ventana corta dejaría la guía muda: con ~1 s se oye el
   * pasaje siguiente mientras el usuario practica la nota que tiene delante.
   */
  private horizon = 0.9
  /** Tonos que el usuario tiene pulsados: la referencia no los repite. */
  private held = new Set<number>()
  /** Nota que le toca tocar al usuario: la referencia se la deja. */
  private expectedId: string | null = null

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx
    this.destination = destination
  }

  /** Carga las notas y reinicia la cola de reproducción. */
  load(notes: ChartNote[]): void {
    this.stop()
    this.notes = notes
    this.index = 0
  }

  stop(): void {
    for (const entry of this.voices.values()) entry.voice.release()
    this.voices.clear()
    this.index = 0
  }

  /**
   * Marca un tono como pulsado por el usuario. La referencia deja de tocar
   * ese tono: si no, se oiría la nota dos veces (la guía y la del usuario).
   */
  setHeld(pitch: number, held: boolean): void {
    if (held) this.held.add(pitch)
    else this.held.delete(pitch)
    if (held) this.releasePitch(pitch)
  }

  /**
   * Indica qué nota espera el juego. Esa nota la toca el usuario, así que la
   * referencia no la suena: es lo que hacía que se oyera doble.
   */
  setExpected(id: string | null): void {
    this.expectedId = id
  }

  /** Corta la nota de la referencia que esté sonando en ese tono. */
  releasePitch(pitch: number): void {
    for (const [id, entry] of this.voices) {
      if (entry.pitch !== pitch) continue
      entry.voice.release()
      this.voices.delete(id)
    }
  }

  /**
   * Programa las notas que entran en la ventana `[playhead, playhead + horizon]`.
   * `playhead` es el instante de la canción que se está mostrando.
   */
  update(playhead: number): void {
    const limit = playhead + this.horizon
    while (this.index < this.notes.length) {
      const note = this.notes[this.index]!
      if (note.start > limit) break
      this.index += 1
      if (note.start < playhead - 0.15) continue
      // Si el usuario tiene ese tono pulsado, la referencia no lo toca.
      if (this.held.has(note.pitch)) continue
      // La nota que espera el usuario es suya: la referencia no la toca.
      if (note.id === this.expectedId) continue

      const when = this.ctx.currentTime + Math.max(0, note.start - playhead)
      const voice = new PianoVoice(this.ctx, this.destination)
      voice.start(note.pitch, note.velocity, when)
      const duration = Math.max(60, note.duration * 1000)
      window.setTimeout(() => {
        voice.release()
        this.voices.delete(note.id)
      }, duration + (when - this.ctx.currentTime) * 1000)
      this.voices.set(note.id, { voice, pitch: note.pitch })
    }
  }
}
