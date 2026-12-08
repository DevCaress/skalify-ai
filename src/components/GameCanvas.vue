<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useGameStore } from '@/stores/game'
import { useSettingsStore } from '@/stores/settings'
import { createLayout, fitPxPerSemitone } from '@/render/layout'
import { renderRoll } from '@/render/roll-renderer'
import {
  DEFAULT_PX_PER_SEMITONE,
  MAX_PX_PER_SEMITONE,
  MIN_PX_PER_SEMITONE,
} from '@/engine/constants'

const game = useGameStore()
const settings = useSettingsStore()

const containerRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const size = ref({ width: 800, height: 420 })

let frameHandle = 0
let observer: ResizeObserver | null = null

const range = computed(() => game.prepared?.range ?? { lowMidi: 48, highMidi: 84 })

function resize(): void {
  const canvas = canvasRef.value
  const container = containerRef.value
  if (!canvas || !container) return
  const rect = container.getBoundingClientRect()
  const width = Math.max(320, Math.floor(rect.width))
  const height = Math.max(200, Math.floor(rect.height))
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.floor(width * dpr)
  canvas.height = Math.floor(height * dpr)
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  size.value = { width, height }
}

function draw(): void {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const pxPerSemitone = fitPxPerSemitone(
    size.value.height,
    range.value.lowMidi,
    range.value.highMidi,
    DEFAULT_PX_PER_SEMITONE,
    MIN_PX_PER_SEMITONE,
    MAX_PX_PER_SEMITONE,
  )

  const layout = createLayout({
    width: size.value.width,
    height: size.value.height,
    pxPerSecond: settings.pxPerSecond,
    pxPerSemitone,
    lowMidi: range.value.lowMidi,
    highMidi: range.value.highMidi,
  })

  const prep = game.prepared
  renderRoll(ctx, {
    layout,
    notes: prep?.notes ?? [],
    statuses: game.session.statuses,
    flashes: game.session.flashes,
    expectedNoteId: game.expectedNoteId,
    expectedPitch: game.visibleNotes[game.cursor]?.pitch ?? null,
    currentTime: game.clock.songTime(),
    held: game.session.held,
    measureLines: game.measureLines,
    sectionMarkers: game.sectionMarkers,
  })
}

function loop(): void {
  game.tick()
  draw()
  frameHandle = requestAnimationFrame(loop)
}

onMounted(() => {
  resize()
  observer = new ResizeObserver(() => resize())
  if (containerRef.value) observer.observe(containerRef.value)
  frameHandle = requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frameHandle)
  observer?.disconnect()
})

watch(() => settings.pxPerSecond, () => draw())
</script>

<template>
  <div ref="containerRef" class="game-canvas">
    <canvas ref="canvasRef" />
    <div v-if="game.gameState === 'countingIn'" class="count-in">
      {{ Math.ceil(game.countInRemaining / 1000) }}
    </div>
    <div v-else-if="game.gameState === 'finished'" class="overlay">
      <div class="overlay-card">
        <h2>¡Completado!</h2>
        <p>
          Precisión {{ Math.round(game.score.accuracy * 100) }}% ·
          {{ game.score.stars }} ★ · Racha máxima {{ game.score.maxStreak }}
        </p>
        <button class="primary" @click="game.start()">Repetir</button>
      </div>
    </div>
    <div v-else-if="game.gameState === 'idle'" class="overlay">
      <div class="overlay-card">
        <h2>{{ game.song?.title }}</h2>
        <p>{{ game.song?.subtitle ?? game.song?.composer }}</p>
        <button class="primary" @click="game.start()">Empezar</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.game-canvas {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 260px;
  overflow: hidden;
  border-radius: 14px;
  background: var(--lane);
}

canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.count-in {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 96px;
  font-weight: 700;
  color: #fff;
  text-shadow: 0 4px 30px rgba(0, 0, 0, 0.6);
  pointer-events: none;
}

.overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(5, 6, 12, 0.72);
  backdrop-filter: blur(3px);
}

.overlay-card {
  text-align: center;
  padding: 24px 32px;
  border-radius: 16px;
  background: rgba(20, 23, 38, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45);
}

.overlay-card h2 {
  margin: 0 0 6px;
  font-size: 22px;
}

.overlay-card p {
  margin: 0 0 18px;
  color: var(--muted);
  font-size: 14px;
}
</style>
