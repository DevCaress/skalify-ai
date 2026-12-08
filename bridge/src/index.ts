/**
 * Puente MIDI local: lee los puertos MIDI del sistema y los reenvía al
 * navegador por WebSocket. Necesario en Safari y Firefox, donde no existe
 * la Web MIDI API.
 *
 *   pnpm bridge
 */
import { WebSocketServer, type WebSocket } from 'ws'
import {
  PROTOCOL_VERSION,
  type BridgeClientMessage,
  type BridgeServerMessage,
  type MidiDeviceInfo,
} from '@shared/protocol'
import { MidiReader } from './midi-io.ts'

const PORT = Number(process.env.PIANO_BRIDGE_PORT ?? 8080)
const PATH = '/midi'

const reader = new MidiReader()
const clients = new Set<WebSocket>()
let selectedDevice: string | null = null

function send(socket: WebSocket, message: BridgeServerMessage): void {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message))
}

function broadcast(message: BridgeServerMessage): void {
  const payload = JSON.stringify(message)
  for (const client of clients) {
    if (client.readyState === client.OPEN) client.send(payload)
  }
}

function publishDevices(): void {
  const devices: MidiDeviceInfo[] = reader.listDevices()
  broadcast({ t: 'devices', devices })
}

reader.onMessage((message) => {
  const status = message[0]!
  const type = status & 0xf0
  const data1 = message[1] ?? 0
  const data2 = message[2] ?? 0
  const time = performance.now()

  if (type === 0x90 && data2 > 0) {
    broadcast({ t: 'noteon', note: data1, velocity: data2, time })
  } else if (type === 0x80 || (type === 0x90 && data2 === 0)) {
    broadcast({ t: 'noteoff', note: data1, time })
  } else if (type === 0xb0) {
    broadcast({ t: 'cc', controller: data1, value: data2, time })
  }
})

const server = new WebSocketServer({ port: PORT, path: PATH })

server.on('connection', (socket) => {
  clients.add(socket)
  console.log('· Cliente conectado')

  socket.on('message', (raw) => {
    let message: BridgeClientMessage
    try {
      message = JSON.parse(String(raw)) as BridgeClientMessage
    } catch {
      return
    }

    switch (message.t) {
      case 'hello': {
        console.log(`· Cliente hello (protocolo v${message.v ?? PROTOCOL_VERSION})`)
        break
      }
      case 'listDevices': {
        publishDevices()
        break
      }
      case 'selectDevice': {
        selectedDevice = message.id
        reader.selectDevice(selectedDevice)
        break
      }
      case 'ping': {
        send(socket, {
          t: 'pong',
          id: message.id,
          serverTime: performance.now(),
          clientTime: message.clientTime,
        })
        break
      }
    }
  })

  socket.on('close', () => {
    clients.delete(socket)
    console.log('· Cliente desconectado')
  })

  send(socket, { t: 'devices', devices: reader.listDevices() })
})

const devices = reader.listDevices()
console.log(`\n🎹  Puente MIDI escuchando en ws://localhost:${PORT}${PATH}`)
if (devices.length === 0) {
  console.log('   No se ha detectado ningún puerto MIDI. Conecta el piano y pulsa "listDevices" en la app.')
} else {
  console.log('   Puertos detectados:')
  for (const device of devices) console.log(`     · [${device.id}] ${device.name}`)
}
console.log('')

process.on('SIGINT', () => {
  console.log('\n· Cerrando el puente…')
  reader.close()
  server.close()
  process.exit(0)
})
