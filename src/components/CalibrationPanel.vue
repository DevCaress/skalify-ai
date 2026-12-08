<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGameStore } from '@/stores/game'
import { useSettingsStore } from '@/stores/settings'
import { CALIBRATION_TAPS_REQUIRED } from '@/engine/constants'

const game = useGameStore()
const settings = useSettingsStore()

const running = ref(false)
const taps = ref(0)

const result = computed(() => game.calibrationResult())

async function start(): Promise<void> {
  await game.startCalibration()
  running.value = true
  taps.value = 0
}

function stop(): void {
  game.stopCalibration()
  running.value = false
}

function apply(): void {
  const measured = result.value
  if (!measured) return
  game.applyCalibration(measured.offsetMs)
  stop()
}

function onTap(): void {
  game.registerCalibrationTap(performance.now())
  taps.value += 1
}
</script>

<template>
  <div class="panel">
    <h3>Calibración</h3>
    <p class="hint">
      Suena un metrónomo. Golpea cualquier tecla del piano al ritmo del clic: la
      mediana de tus golpes mide el desfase entre lo que oyes y lo que llega.
    </p>

    <div class="row">
      <button v-if="!running" class="chip" @click="start">Empezar</button>
      <button v-else class="chip" @click="stop">Parar</button>
      <button class="chip ghost" @click="onTap">Contar golpe</button>
    </div>

    <p v-if="running" class="hint">Golpes registrados: {{ taps }} / {{ CALIBRATION_TAPS_REQUIRED }}</p>

    <div v-if="result" class="result">
      <p>
        Desfase medido: <strong>{{ result.offsetMs.toFixed(0) }} ms</strong>
        (dispersión {{ result.stdDevMs.toFixed(0) }} ms)
      </p>
      <p v-if="!result.consistent" class="warn">
        Los golpes son muy irregulares: intenta de nuevo golpeando con naturalidad.
      </p>
      <button class="chip" @click="apply">Aplicar</button>
    </div>

    <p class="hint">Ajuste actual: {{ settings.calibrationOffsetMs }} ms</p>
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

.row {
  display: flex;
  gap: 6px;
}

.chip {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #171a2b;
  color: #cbd5f5;
  font-size: 12px;
  cursor: pointer;
}

.chip.ghost {
  background: transparent;
  color: var(--muted);
}

.result {
  padding: 10px;
  border-radius: 8px;
  background: rgba(139, 124, 255, 0.08);
  font-size: 13px;
}

.result p {
  margin: 0 0 8px;
}

.warn {
  color: #fbbf24;
}

.hint {
  margin: 0;
  font-size: 11px;
  color: var(--muted);
  line-height: 1.45;
}
</style>
