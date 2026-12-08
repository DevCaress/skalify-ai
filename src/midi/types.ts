import type { MidiDeviceInfo } from '@shared/protocol'

export type { MidiDeviceInfo }

/**
 * Evento MIDI normalizado. `time` está en el mismo origen temporal que
 * `performance.now()` (milisegundos), para el puente se corrige con el
 * desfase medido por el ping/pong.
 */
export type MidiEvent =
  | { type: 'noteon'; note: number; velocity: number; time: number }
  | { type: 'noteoff'; note: number; time: number }
  | { type: 'cc'; controller: number; value: number; time: number }

export type MidiStatus = 'idle' | 'connecting' | 'connected' | 'error' | 'unsupported'

export interface MidiSource {
  readonly id: 'web-midi' | 'bridge' | 'simulated'
  readonly label: string
  connect(): Promise<MidiDeviceInfo[]>
  disconnect(): void
  selectDevice(id: string | null): void
  onEvent(cb: (event: MidiEvent) => void): () => void
  onDevices(cb: (devices: MidiDeviceInfo[]) => void): () => void
  onStatus(cb: (status: MidiStatus, message?: string) => void): () => void
}

/** Convierte un mensaje MIDI crudo en un evento normalizado. */
export function normalizeMessage(data: Uint8Array, receivedAt: number): MidiEvent | null {
  const status = data[0]!
  const type = status & 0xf0
  const d1 = data[1] ?? 0
  const d2 = data[2] ?? 0

  if (type === 0x90) {
    // velocity 0 equivale a note-off
    if (d2 === 0) return { type: 'noteoff', note: d1, time: receivedAt }
    return { type: 'noteon', note: d1, velocity: d2, time: receivedAt }
  }
  if (type === 0x80) return { type: 'noteoff', note: d1, time: receivedAt }
  if (type === 0xb0) return { type: 'cc', controller: d1, value: d2, time: receivedAt }
  return null
}
