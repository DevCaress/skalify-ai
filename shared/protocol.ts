/**
 * Protocolo entre el puente MIDI local (Node) y el navegador.
 * Compartido por `src/` (cliente) y `bridge/` (servidor).
 */

export interface MidiDeviceInfo {
  id: string
  name: string
  manufacturer?: string
}

export const PROTOCOL_VERSION = 1

export type BridgeClientMessage =
  | { t: 'hello'; v: number; clientId: string }
  | { t: 'listDevices' }
  | { t: 'selectDevice'; id: string | null }
  | { t: 'ping'; id: number; clientTime: number }

export type BridgeServerMessage =
  | { t: 'devices'; devices: MidiDeviceInfo[] }
  | { t: 'noteon'; note: number; velocity: number; time: number }
  | { t: 'noteoff'; note: number; time: number }
  | { t: 'cc'; controller: number; value: number; time: number }
  | { t: 'pong'; id: number; serverTime: number; clientTime: number }
  | { t: 'error'; message: string }
