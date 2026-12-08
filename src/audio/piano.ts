import { PIANO_ATTACK, PIANO_DECAY, PIANO_FILTER_HZ, PIANO_RELEASE, PIANO_SUSTAIN } from '@/engine/constants'

const MIDI_A4 = 440
const A4_MIDI = 69

export function midiToFrequency(midi: number): number {
  return MIDI_A4 * 2 ** ((midi - A4_MIDI) / 12)
}

/**
 * Voz de piano sintetizada: dos osciladores FM (portadora + moduladora con
 * envolvente de índice), un filtro paso bajo y un transitorio de ruido que
 * imita el golpe del martillo.
 */
export class PianoVoice {
  private ctx: AudioContext
  private destination: AudioNode
  private carrier: OscillatorNode
  private modulator: OscillatorNode
  private modulationGain: GainNode
  private amplitude: GainNode
  private filter: BiquadFilterNode
  private noise: AudioBufferSourceNode | null = null
  private started = false
  private released = false
  /** Instante del reloj de audio en el que empieza a sonar la nota. */
  private startTime = 0

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx
    this.destination = destination

    this.carrier = ctx.createOscillator()
    this.carrier.type = 'sine'

    this.modulator = ctx.createOscillator()
    this.modulator.type = 'sine'

    this.modulationGain = ctx.createGain()
    this.modulationGain.gain.value = 0

    this.amplitude = ctx.createGain()
    this.amplitude.gain.value = 0

    this.filter = ctx.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.filter.frequency.value = PIANO_FILTER_HZ
    this.filter.Q.value = 0.6

    this.modulator.connect(this.modulationGain)
    this.modulationGain.connect(this.carrier.frequency)
    this.carrier.connect(this.amplitude)
    this.amplitude.connect(this.filter)
    this.filter.connect(this.destination)
  }

  /** Arranca la nota en el instante `time` del reloj de audio. */
  start(pitch: number, velocity: number, time: number): void {
    if (this.started) return
    this.started = true
    this.startTime = time

    const frequency = midiToFrequency(pitch)
    const normalized = Math.min(1, Math.max(0, velocity / 127))
    const peak = 0.15 + 0.85 * normalized ** 1.5

    this.carrier.frequency.setValueAtTime(frequency, time)
    this.modulator.frequency.setValueAtTime(frequency, time)

    // Envolvente del índice de modulación: brillo que se apaga rápido.
    this.modulationGain.gain.setValueAtTime(frequency * 3, time)
    this.modulationGain.gain.exponentialRampToValueAtTime(Math.max(1, frequency * 0.15), time + 0.12)

    // ADSR de la amplitud.
    this.amplitude.gain.setValueAtTime(0.0001, time)
    this.amplitude.gain.exponentialRampToValueAtTime(peak, time + PIANO_ATTACK)
    this.amplitude.gain.exponentialRampToValueAtTime(
      Math.max(0.0002, peak * PIANO_SUSTAIN),
      time + PIANO_ATTACK + PIANO_DECAY,
    )

    this.carrier.start(time)
    this.modulator.start(time)
    this.playHammer(time, peak)
  }

  /** Suelta la nota en el instante `time` (o ya si es null). */
  release(time?: number): void {
    if (!this.started || this.released) return
    this.released = true
    const t = time ?? this.ctx.currentTime

    if (t <= this.startTime) {
      // La nota aún no ha sonado (estaba programada con antelación):
      // se cancela por completo para que no suene.
      try {
        this.amplitude.gain.cancelScheduledValues(0)
        this.amplitude.gain.setValueAtTime(0, t)
        this.carrier.stop(t)
        this.modulator.stop(t)
        this.noise?.stop(t)
      } catch {
        /* el nodo ya está parado */
      }
      return
    }

    const gain = this.amplitude.gain
    try {
      gain.cancelScheduledValues(t)
      gain.setValueAtTime(Math.max(gain.value, 0.0002), t)
      gain.exponentialRampToValueAtTime(0.0001, t + PIANO_RELEASE)
    } catch {
      /* el nodo ya está parado */
    }
    this.carrier.stop(t + PIANO_RELEASE + 0.05)
    this.modulator.stop(t + PIANO_RELEASE + 0.05)
    this.noise?.stop(t + 0.05)
  }

  private playHammer(time: number, peak: number): void {
    const length = Math.floor(this.ctx.sampleRate * 0.008)
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2
    }
    const source = this.ctx.createBufferSource()
    source.buffer = buffer
    const gain = this.ctx.createGain()
    gain.gain.value = peak * 0.35
    const band = this.ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 2400
    source.connect(band)
    band.connect(gain)
    gain.connect(this.destination)
    source.start(time)
    this.noise = source
  }
}
