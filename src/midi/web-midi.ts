import { normalizeMessage, type MidiDeviceInfo, type MidiEvent, type MidiSource, type MidiStatus } from './types'

/**
 * Fuente MIDI mediante la Web MIDI API del navegador.
 * Disponible en Chrome, Edge y Opera. En Safari y Firefox no existe: ahí hay
 * que usar el puente local.
 */
export class WebMidiSource implements MidiSource {
  readonly id = 'web-midi' as const
  readonly label = 'Web MIDI (navegador)'

  private access: MIDIAccess | null = null
  private inputs = new Map<string, MIDIInput>()
  private selected: string | null = null
  private eventCbs = new Set<(event: MidiEvent) => void>()
  private deviceCbs = new Set<(devices: MidiDeviceInfo[]) => void>()
  private statusCbs = new Set<(status: MidiStatus, message?: string) => void>()

  get supported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function'
  }

  async connect(): Promise<MidiDeviceInfo[]> {
    if (!this.supported) {
      this.emitStatus('unsupported', 'Este navegador no soporta Web MIDI. Usa el puente local (pnpm bridge).')
      throw new Error('Web MIDI no disponible')
    }
    this.emitStatus('connecting')
    try {
      this.access = await navigator.requestMIDIAccess!()
    } catch (error) {
      this.emitStatus('error', (error as Error).message)
      throw error
    }
    this.access.onstatechange = () => this.refreshDevices()
    this.refreshDevices()
    this.emitStatus('connected')
    return this.listDevices()
  }

  disconnect(): void {
    for (const input of this.inputs.values()) input.onmidimessage = null
    this.inputs.clear()
    this.access = null
    this.emitStatus('idle')
  }

  selectDevice(id: string | null): void {
    this.selected = id
    this.refreshDevices()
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

  private listDevices(): MidiDeviceInfo[] {
    if (!this.access) return []
    const devices: MidiDeviceInfo[] = []
    this.access.inputs.forEach((input) => {
      devices.push({
        id: input.id,
        name: input.name ?? 'Entrada MIDI',
        manufacturer: input.manufacturer ?? undefined,
      })
    })
    return devices
  }

  private refreshDevices(): void {
    if (!this.access) return
    const devices = this.listDevices()
    const available = new Set(devices.map((device) => device.id))

    for (const [id, input] of this.inputs) {
      if (!available.has(id)) {
        input.onmidimessage = null
        this.inputs.delete(id)
      }
    }
    for (const device of devices) {
      if (this.inputs.has(device.id)) continue
      const input = this.access.inputs.get(device.id)
      if (!input) continue
      input.onmidimessage = (event) => this.handleMessage(event)
      this.inputs.set(device.id, input)
    }

    // Si no hay dispositivo elegido, usamos el primero disponible.
    if (!this.selected || !available.has(this.selected)) {
      this.selected = devices[0]?.id ?? null
    }
    this.attachSelected()

    for (const cb of this.deviceCbs) cb(devices)
  }

  private attachSelected(): void {
    for (const [id, input] of this.inputs) {
      input.onmidimessage = id === this.selected ? (event) => this.handleMessage(event) : null
    }
  }

  private handleMessage(event: MIDIMessageEvent): void {
    // Algunos navegadores dan timeStamp = 0 o de otro origen temporal.
    const now = performance.now()
    const timestamp = event.timeStamp
    const time = timestamp > 0 && timestamp <= now + 1000 ? timestamp : now
    if (!event.data) return
    const normalized = normalizeMessage(event.data, time)
    if (!normalized) return
    for (const cb of this.eventCbs) cb(normalized)
  }

  private emitStatus(status: MidiStatus, message?: string): void {
    for (const cb of this.statusCbs) cb(status, message)
  }
}
