import { Input } from '@julusian/midi'
import type { MidiDeviceInfo } from '@shared/protocol'

/**
 * Lectura de puertos MIDI del sistema. Envuelve `@julusian/midi` (binarios
 * precompilados, sin compilación nativa) y expone una lista de puertos.
 */
export class MidiReader {
  private input: Input | null = null
  private listeners = new Set<(message: number[]) => void>()

  constructor() {
    try {
      this.input = new Input()
      this.input.ignoreTypes(true, true, true)
      this.input.on('message', (_deltaTime: number, message: number[]) => {
        for (const listener of this.listeners) listener(message)
      })
    } catch (error) {
      console.error(
        `✗ No se pudo inicializar el acceso MIDI: ${(error as Error).message}\n` +
          '  La app seguirá funcionando con el teclado en pantalla o con Web MIDI en Chrome.',
      )
      this.input = null
    }
  }

  get available(): boolean {
    return this.input !== null
  }

  listDevices(): MidiDeviceInfo[] {
    if (!this.input) return []
    const count = this.input.getPortCount()
    const devices: MidiDeviceInfo[] = []
    for (let index = 0; index < count; index++) {
      const name = this.input.getPortName(index)
      if (!name) continue
      devices.push({ id: String(index), name })
    }
    return devices
  }

  selectDevice(id: string | null): void {
    if (!this.input) return
    this.input.closePort()
    if (id === null) return
    const index = Number(id)
    if (!Number.isInteger(index) || index < 0 || index >= this.input.getPortCount()) {
      console.error(`✗ Puerto MIDI inválido: ${id}`)
      return
    }
    try {
      this.input.openPort(index)
      console.log(`· Escuchando en: ${this.input.getPortName(index)}`)
    } catch (error) {
      console.error(`✗ No se pudo abrir el puerto ${id}: ${(error as Error).message}`)
    }
  }

  onMessage(listener: (message: number[]) => void): void {
    this.listeners.add(listener)
  }

  close(): void {
    this.input?.closePort()
    this.input?.destroy()
    this.input = null
    this.listeners.clear()
  }
}
