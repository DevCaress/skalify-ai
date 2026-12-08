<script setup lang="ts">
import { computed } from 'vue'
import { useGameStore } from '@/stores/game'
import { useSettingsStore } from '@/stores/settings'
import { MIN_INPUT_OFFSET_MS, MAX_INPUT_OFFSET_MS } from '@/engine/constants'

const game = useGameStore()
const settings = useSettingsStore()

const statusLabel = computed(() => {
  switch (game.midiStatus) {
    case 'connected':
      return 'Conectado'
    case 'connecting':
      return 'Conectando…'
    case 'error':
      return 'Error'
    case 'unsupported':
      return 'No disponible en este navegador'
    default:
      return 'Desconectado'
  }
})

const sources = [
  { id: 'web-midi' as const, label: 'Web MIDI (Chrome/Edge)' },
  { id: 'bridge' as const, label: 'Puente local (Safari/Firefox)' },
  { id: 'simulated' as const, label: 'Simulado (sin piano)' },
]

function onSourceChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value as 'web-midi' | 'bridge' | 'simulated'
  game.updateMidiSource(value)
}

function onDeviceChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  game.selectDevice(value || null)
}

function onOffsetInput(event: Event): void {
  settings.inputOffsetMs = Number((event.target as HTMLInputElement).value)
  game.clock.inputOffsetMs = settings.inputOffsetMs
}
</script>

<template>
  <div class="panel">
    <h3>MIDI</h3>

    <label class="field">
      <span>Fuente</span>
      <select :value="settings.sourceId" @change="onSourceChange">
        <option v-for="source in sources" :key="source.id" :value="source.id">{{ source.label }}</option>
      </select>
    </label>

    <label v-if="game.devices.length" class="field">
      <span>Dispositivo</span>
      <select :value="settings.deviceId ?? ''" @change="onDeviceChange">
        <option value="">Automático</option>
        <option v-for="device in game.devices" :key="device.id" :value="device.id">
          {{ device.name }}
        </option>
      </select>
    </label>

    <p class="status" :class="game.midiStatus">{{ statusLabel }}</p>
    <p v-if="game.midiMessage" class="hint">{{ game.midiMessage }}</p>

    <label class="field">
      <span>
        Ajuste de latencia
        <em>{{ settings.inputOffsetMs }} ms</em>
      </span>
      <input
        type="range"
        :min="MIN_INPUT_OFFSET_MS"
        :max="MAX_INPUT_OFFSET_MS"
        step="1"
        :value="settings.inputOffsetMs"
        @input="onOffsetInput"
      />
    </label>
    <p class="hint">
      Sube el valor si tocas antes de tiempo, bájalo si tocas tarde.
      Calibración: {{ settings.calibrationOffsetMs }} ms.
    </p>
  </div>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 12px;
  background: var(--panel);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

h3 {
  margin: 0;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--muted);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 13px;
}

.field span {
  display: flex;
  justify-content: space-between;
  color: #cbd5f5;
}

.field em {
  font-style: normal;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

select,
input[type='range'] {
  width: 100%;
}

select {
  padding: 6px 8px;
  border-radius: 8px;
  background: #171a2b;
  color: #e2e8f0;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

input[type='range'] {
  accent-color: #8b7cff;
}

.status {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.status.connected {
  color: #4ade80;
}

.status.error {
  color: #f87171;
}

.hint {
  margin: 0;
  font-size: 11px;
  color: var(--muted);
  line-height: 1.45;
}
</style>
