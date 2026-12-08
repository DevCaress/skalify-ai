import {
  PROTOCOL_VERSION,
  type BridgeClientMessage,
  type BridgeServerMessage,
  type MidiDeviceInfo,
} from '@shared/protocol'
import type { MidiEvent, MidiSource, MidiStatus } from './types'

const DEFAULT_URL = 'ws://localhost:8080/midi'
const PING_INTERVAL_MS = 2000
const PONG_TIMEOUT_MS = 5000
const BACKOFF_START_MS = 500
const BACKOFF_MAX_MS = 8000

/**
 * Fuente MIDI mediante el puente local (Node) por WebSocket.
 * Funciona en cualquier navegador y cubre Safari y Firefox, donde no hay
 * Web MIDI API.
 */
export class BridgeMidiSource implements MidiSource {
  readonly id = 'bridge' as const
  readonly label = 'Puente local (WebSocket)'

  private socket: WebSocket | null = null
  private url = DEFAULT_URL
  private selected: string | null = null
  private devices: MidiDeviceInfo[] = []
  private eventCbs = new Set<(event: MidiEvent) => void>()
  private deviceCbs = new Set<(devices: MidiDeviceInfo[]) => void>()
  private statusCbs = new Set<(status: MidiStatus, message?: string) => void>()
  /** Desfase entre el reloj del servidor (performance.now de Node) y el del navegador. */
  private clockOffset = 0
  private pingId = 0
  private pingTimer: number | null = null
  private pongTimer: number | null = null
  private reconnectTimer: number | null = null
  private retry = 0
  private clientId = Math.random().toString(36).slice(2, 10)
  private closedByUser = false

  setUrl(url: string): void {
    this.url = url
  }

  async connect(): Promise<MidiDeviceInfo[]> {
    this.closedByUser = false
    this.emitStatus('connecting')
    await this.open()
    return this.devices
  }

  disconnect(): void {
    this.closedByUser = true
    this.clearTimers()
    this.socket?.close()
    this.socket = null
    this.emitStatus('idle')
  }

  selectDevice(id: string | null): void {
    this.selected = id
    this.send({ t: 'selectDevice', id })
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

  private open(): Promise<void> {
    return new Promise((resolve) => {
      let settled = false
      let socket: WebSocket
      try {
        socket = new WebSocket(this.url)
      } catch (error) {
        this.emitStatus('error', (error as Error).message)
        this.scheduleReconnect()
        resolve()
        return
      }
      this.socket = socket

      socket.onopen = () => {
        this.retry = 0
        this.send({ t: 'hello', v: PROTOCOL_VERSION, clientId: this.clientId })
        this.send({ t: 'listDevices' })
        if (this.selected) this.send({ t: 'selectDevice', id: this.selected })
        this.startPing()
        this.emitStatus('connected')
        if (!settled) {
          settled = true
          resolve()
        }
      }

      socket.onmessage = (message) => {
        try {
          this.handleMessage(JSON.parse(String(message.data)) as BridgeServerMessage)
        } catch {
          /* mensaje corrupto: se ignora */
        }
      }

      socket.onerror = () => {
        this.emitStatus('error', `No se pudo conectar con ${this.url}`)
      }

      socket.onclose = () => {
        this.clearTimers()
        this.socket = null
        if (!settled) {
          settled = true
          resolve()
        }
        if (this.closedByUser) return
        this.emitStatus('error', 'Puente MIDI desconectado')
        this.scheduleReconnect()
      }
    })
  }

  private handleMessage(message: BridgeServerMessage): void {
    switch (message.t) {
      case 'devices': {
        this.devices = message.devices
        for (const cb of this.deviceCbs) cb(this.devices)
        break
      }
      case 'noteon': {
        this.emit({ type: 'noteon', note: message.note, velocity: message.velocity, time: this.toBrowserTime(message.time) })
        break
      }
      case 'noteoff': {
        this.emit({ type: 'noteoff', note: message.note, time: this.toBrowserTime(message.time) })
        break
      }
      case 'cc': {
        this.emit({ type: 'cc', controller: message.controller, value: message.value, time: this.toBrowserTime(message.time) })
        break
      }
      case 'pong': {
        const rtt = performance.now() - message.clientTime
        // El instante del servidor que corresponde a nuestra ida: serverTime + rtt/2
        const offset = message.serverTime + rtt / 2 - message.clientTime
        this.clockOffset = offset
        if (this.pongTimer !== null) {
          window.clearTimeout(this.pongTimer)
          this.pongTimer = null
        }
        break
      }
      case 'error': {
        this.emitStatus('error', message.message)
        break
      }
    }
  }

  /** Convierte una marca de tiempo del servidor a `performance.now()` del navegador. */
  private toBrowserTime(serverTime: number): number {
    return serverTime - this.clockOffset
  }

  private emit(event: MidiEvent): void {
    for (const cb of this.eventCbs) cb(event)
  }

  private send(message: BridgeClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message))
    }
  }

  private startPing(): void {
    this.pingTimer = window.setInterval(() => {
      const id = ++this.pingId
      this.send({ t: 'ping', id, clientTime: performance.now() })
      if (this.pongTimer === null) {
        this.pongTimer = window.setTimeout(() => {
          this.pongTimer = null
          this.socket?.close()
        }, PONG_TIMEOUT_MS)
      }
    }, PING_INTERVAL_MS)
  }

  private scheduleReconnect(): void {
    if (this.closedByUser || this.reconnectTimer !== null) return
    const base = Math.min(BACKOFF_START_MS * 2 ** this.retry, BACKOFF_MAX_MS)
    this.retry += 1
    const delay = base * (0.8 + Math.random() * 0.4)
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null
      void this.open()
    }, delay)
  }

  private clearTimers(): void {
    if (this.pingTimer !== null) window.clearInterval(this.pingTimer)
    if (this.pongTimer !== null) window.clearTimeout(this.pongTimer)
    this.pingTimer = null
  }

  private emitStatus(status: MidiStatus, message?: string): void {
    for (const cb of this.statusCbs) cb(status, message)
  }
}
