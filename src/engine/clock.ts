import { FALLBACK_OUTPUT_LATENCY_SEC } from './constants'

/**
 * Reloj de la canción.
 *
 * Une el reloj del AudioContext con `performance.now()` (que es el que usan
 * los eventos MIDI) y corrige la latencia para que el instante en el que el
 * usuario "toca" coincida con el instante en el que suena la nota.
 *
 *   songTime(perfMs) = ancla + (perfMs - anclaPerf)/1000
 *                      - latencia de salida de audio
 *                      + (offset manual + offset de calibración)/1000
 *
 * Además puede **congelarse**: cuando el juego espera a que el usuario toque
 * la nota correcta, el reloj se detiene en el instante de esa nota. Así la
 * nota queda justo sobre la línea de golpeo y el usuario puede tomarse el
 * tiempo que necesite sin que se salga del lienzo.
 */
export class SongClock {
  private anchorPerfMs = 0
  private anchorSongTime = 0
  private running = false
  private frozen = false
  private frozenElapsed = 0

  /** Latencia de salida del audio (s), medida por el navegador. */
  outputLatency = FALLBACK_OUTPUT_LATENCY_SEC
  /** Ajuste manual del usuario (ms). Positivo = el input llega "más tarde". */
  inputOffsetMs = 0
  /** Offset medido con el metrónomo (ms). */
  calibrationOffsetMs = 0

  start(songTime = 0, delayMs = 250): void {
    this.anchorSongTime = songTime
    this.anchorPerfMs = performance.now() + delayMs
    this.running = true
    this.frozen = false
  }

  stop(): void {
    this.running = false
    this.frozen = false
  }

  get isRunning(): boolean {
    return this.running
  }

  get isFrozen(): boolean {
    return this.frozen
  }

  /** Corrección total aplicada a los tiempos de entrada, en segundos. */
  private get correction(): number {
    return -this.outputLatency + (this.inputOffsetMs + this.calibrationOffsetMs) / 1000
  }

  /** Instante de la canción (segundos) para una marca de tiempo de entrada. */
  songTime(perfMs: number = performance.now()): number {
    if (!this.running) return this.anchorSongTime
    const elapsed = this.frozen ? this.frozenElapsed : (perfMs - this.anchorPerfMs) / 1000
    return this.anchorSongTime + elapsed + this.correction
  }

  /**
   * Instante de la canción según el reloj de pared (sin congelar). Sirve para
   * medir cuánto se ha retrasado el jugador respecto al tempo ideal.
   */
  wallSongTime(perfMs: number = performance.now()): number {
    if (!this.running) return this.anchorSongTime
    return this.anchorSongTime + (perfMs - this.anchorPerfMs) / 1000 + this.correction
  }

  /** Marca de tiempo de entrada que corresponde a un instante de la canción. */
  perfTimeFor(songTime: number): number {
    return (
      this.anchorPerfMs +
      (songTime - this.anchorSongTime - this.correction) * 1000
    )
  }

  /** Congela el reloj en un instante de la canción. */
  freezeAt(songTime: number): void {
    if (!this.running || this.frozen) return
    const elapsed = songTime - this.anchorSongTime - this.correction
    this.frozenElapsed = Math.max(0, elapsed)
    this.frozen = true
  }

  /** Reanuda el reloj desde el instante congelado. */
  unfreeze(): void {
    if (!this.frozen) return
    this.anchorPerfMs = performance.now() - this.frozenElapsed * 1000
    this.frozen = false
  }
}
