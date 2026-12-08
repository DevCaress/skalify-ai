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
  private voices = new Map<string, PianoVoice>()
  private index = 0
  private notes: ChartNote[] = []
  private horizon = 0.3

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
    for (const voice of this.voices.values()) voice.release()
    this.voices.clear()
    this.index = 0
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

      const when = this.ctx.currentTime + Math.max(0, note.start - playhead)
      const voice = new PianoVoice(this.ctx, this.destination)
      voice.start(note.pitch, note.velocity, when)
      const duration = Math.max(60, note.duration * 1000)
      window.setTimeout(() => {
        voice.release()
        this.voices.delete(note.id)
      }, duration + (when - this.ctx.currentTime) * 1000)
      this.voices.set(note.id, voice)
    }
  }
}
