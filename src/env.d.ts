/// <reference types="vite/client" />

/**
 * Tipos mínimos de la Web MIDI API. No se añade @types/webmidi para no
 * depender de una tercera-party con tipos más antiguos que la API real.
 */
interface MIDIPortInfo {
  id: string
  manufacturer: string | null
  name: string | null
  state: 'connected' | 'disconnected'
  type: 'input' | 'output'
  version: string | null
}

interface MIDIMessageEvent extends Event {
  readonly data: Uint8Array
  readonly timeStamp: number
}

interface MIDIInput extends MIDIPortInfo {
  onmidimessage: ((event: MIDIMessageEvent) => void) | null
}

interface MIDIOutput extends MIDIPortInfo {
  send(data: number[] | Uint8Array): void
  clear(): void
}

interface MIDIInputMap {
  readonly size: number
  get(id: string): MIDIInput | undefined
  forEach(callback: (input: MIDIInput) => void): void
}

interface MIDIOutputMap {
  readonly size: number
  get(id: string): MIDIOutput | undefined
  forEach(callback: (output: MIDIOutput) => void): void
}

interface MIDIAccess {
  readonly inputs: MIDIInputMap
  readonly outputs: MIDIOutputMap
  onstatechange: ((event: Event & { port: MIDIPortInfo }) => void) | null
  sysexEnabled: boolean
}

interface Navigator {
  requestMIDIAccess?(options?: { sysex?: boolean; software?: boolean }): Promise<MIDIAccess>
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}
