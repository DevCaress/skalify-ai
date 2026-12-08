<script setup lang="ts">
import { computed } from 'vue'
import { useGameStore } from '@/stores/game'
import { noteName } from '@/engine/notes'

const game = useGameStore()

const expected = computed(() => game.visibleNotes[game.cursor] ?? null)
const sectionName = computed(() => {
  const time = game.clock.songTime()
  const section = (game.prepared?.sections ?? []).find(
    (candidate) => time >= candidate.start && time < candidate.end,
  )
  return section?.name ?? '—'
})
const percent = computed(() => Math.round(game.score.accuracy * 100))
</script>

<template>
  <div class="hud">
    <div class="stat">
      <span class="label">Precisión</span>
      <strong>{{ percent }}%</strong>
    </div>
    <div class="stat">
      <span class="label">Aciertos</span>
      <strong>{{ game.score.hits }}</strong>
    </div>
    <div class="stat">
      <span class="label">Fallos</span>
      <strong class="bad">{{ game.score.misses }}</strong>
    </div>
    <div class="stat">
      <span class="label">Racha</span>
      <strong>{{ game.score.streak }}</strong>
    </div>
    <div class="stat grow">
      <span class="label">Sección</span>
      <strong class="section">{{ sectionName }}</strong>
    </div>
    <div class="stat">
      <span class="label">Toca</span>
      <strong class="note">{{ expected ? noteName(expected.pitch) : '—' }}</strong>
    </div>

    <div class="progress" :title="`${Math.round(game.score.progress * 100)}%`">
      <div class="bar" :style="{ width: `${game.score.progress * 100}%` }" />
    </div>
  </div>
</template>

<style scoped>
.hud {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--panel);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 62px;
}

.stat.grow {
  flex: 1;
}

.label {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--muted);
}

strong {
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}

strong.bad {
  color: #f87171;
}

strong.note {
  color: #fde68a;
}

strong.section {
  font-size: 13px;
  color: #c7d2fe;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: rgba(255, 255, 255, 0.06);
  border-radius: 0 0 12px 12px;
  overflow: hidden;
}

.bar {
  height: 100%;
  background: linear-gradient(90deg, #8b7cff, #2dd4bf);
  transition: width 0.15s ease-out;
}
</style>
