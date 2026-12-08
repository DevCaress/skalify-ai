import { BridgeMidiSource } from './bridge-source'
import { SimulatedSource } from './simulated'
import type { MidiDeviceInfo, MidiEvent, MidiSource, MidiStatus } from './types'
import { WebMidiSource } from './web-midi'

export type SourceId = MidiSource['id']

/**
 * Elige la fuente MIDI activa y unifica sus eventos.
 * El motor de juego solo ve `MidiEvent`, nunca sabe de dónde viene.
 */
export class MidiManager {
  private sources = new Map<SourceId, MidiSource>()
  private active: MidiSource | null = null
  private eventCbs = new Set<(event: MidiEvent) => void>()
  private deviceCbs = new Set<(devices: MidiDeviceInfo[]) => void>()
  private statusCbs = new Set<(status: MidiStatus, message?: string) => void>()
  private unsubscribe: (() => void) | null = null

  status: MidiStatus = 'idle'
  message = ''
  devices: MidiDeviceInfo[] = []
  activeSourceId: SourceId | null = null

  constructor() {
    this.register(new WebMidiSource())
    this.register(new BridgeMidiSource())
    this.register(new SimulatedSource())
  }

  private register(source: MidiSource): void {
    this.sources.set(source.id, source)
  }

  get source(): MidiSource | null {
    return this.active
  }

  get(id: SourceId): MidiSource | undefined {
    return this.sources.get(id)
  }

  async use(id: SourceId): Promise<void> {
    const source = this.sources.get(id)
    if (!source) return
    this.detach()
    this.active = source
    this.activeSourceId = id
    source.onEvent((event) => {
      for (const cb of this.eventCbs) cb(event)
    })
    source.onDevices((devices) => {
      this.devices = devices
      for (const cb of this.deviceCbs) cb(devices)
    })
    source.onStatus((status, message) => {
      this.status = status
      this.message = message ?? ''
      for (const cb of this.statusCbs) cb(status, message)
    })
    try {
      this.devices = await source.connect()
      for (const cb of this.deviceCbs) cb(this.devices)
    } catch (error) {
      this.status = 'error'
      this.message = (error as Error).message
      for (const cb of this.statusCbs) cb('error', this.message)
    }
  }

  selectDevice(id: string | null): void {
    this.active?.selectDevice(id)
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

  private detach(): void {
    this.unsubscribe?.()
    this.unsubscribe = null
    this.active?.disconnect()
  }
}
