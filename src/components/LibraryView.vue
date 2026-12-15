<script setup lang="ts">
import { computed, ref } from 'vue'
import { getProgress, type SongProgress } from '@/engine/storage'
import { exercises } from '@/exercises/registry'
import { songs } from '@/songs/registry'

type Category = 'exercises' | 'songs'

const emit = defineEmits<{ open: [songId: string] }>()

const category = ref<Category | null>(null)

const progressBySong = computed(() => {
  const map: Record<string, SongProgress | undefined> = {}
  for (const song of songs) map[song.id] = getProgress(song.id)
  return map
})

function formatDuration(seconds: number): string {
  const total = Math.round(seconds)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function stars(count: number): string {
  return '★'.repeat(Math.min(3, Math.max(0, count)))
}
</script>

<template>
  <section class="library">
    <h2>¿Qué quieres tocar hoy?</h2>
    <p class="lead">Elige una categoría para ver lo que hay dentro.</p>

    <div class="categories">
      <button
        class="category"
        :class="{ active: category === 'exercises' }"
        :aria-pressed="category === 'exercises'"
        @click="category = 'exercises'"
      >
        <span class="icon">✦</span>
        <span class="title">Ejercicios</span>
        <span class="desc">Técnica, escalas y arpegios para calentar.</span>
        <span class="count">
          {{ exercises.length ? `${exercises.length} ${exercises.length === 1 ? 'ejercicio' : 'ejercicios'}` : 'Próximamente' }}
        </span>
      </button>

      <button
        class="category"
        :class="{ active: category === 'songs' }"
        :aria-pressed="category === 'songs'"
        @click="category = 'songs'"
      >
        <span class="icon">♪</span>
        <span class="title">Canciones</span>
        <span class="desc">Piezas completas para tocar de principio a fin.</span>
        <span class="count">{{ songs.length }} {{ songs.length === 1 ? 'canción' : 'canciones' }}</span>
      </button>
    </div>

    <div v-if="category === 'songs'" class="items">
      <h3>Canciones</h3>
      <button v-for="song in songs" :key="song.id" class="item" @click="emit('open', song.id)">
        <span class="item-icon">♪</span>
        <span class="item-body">
          <span class="item-title">{{ song.title }}</span>
          <span class="item-sub">
            {{ song.composer }}<template v-if="song.subtitle"> — {{ song.subtitle }}</template>
          </span>
          <span class="item-meta">
            {{ formatDuration(song.chart.duration) }} · {{ song.chart.bpm }} BPM ·
            {{ song.chart.sections.length }} secciones · {{ song.chart.notes.length }} notas
          </span>
        </span>
        <span class="item-progress">
          <template v-if="progressBySong[song.id]">
            <span class="stars" :aria-label="`${progressBySong[song.id]!.stars} de 3 estrellas`">
              {{ stars(progressBySong[song.id]!.stars) }}<span class="off">{{ stars(3 - progressBySong[song.id]!.stars) }}</span>
            </span>
            <span class="best">
              Mejor precisión {{ Math.round(progressBySong[song.id]!.bestAccuracy * 100) }}%
            </span>
          </template>
          <template v-else>
            <span class="best">Sin tocar</span>
          </template>
        </span>
      </button>
    </div>

    <div v-else-if="category === 'exercises'" class="items">
      <h3>Ejercicios</h3>
      <p v-if="!exercises.length" class="empty">
        Próximamente: aquí irán los ejercicios de técnica. Mientras tanto, elige una canción para
        empezar.
      </p>
      <article v-for="exercise in exercises" :key="exercise.id" class="item static">
        <span class="item-icon">✦</span>
        <span class="item-body">
          <span class="item-title">{{ exercise.title }}</span>
          <span class="item-sub">{{ exercise.focus }}</span>
          <span v-if="exercise.description" class="item-meta">{{ exercise.description }}</span>
        </span>
      </article>
    </div>
  </section>
</template>

<style scoped>
.library {
  max-width: 880px;
  margin: 0 auto;
  padding: 24px 0 40px;
}

h2 {
  margin: 0;
  font-size: 26px;
  letter-spacing: -0.02em;
}

.lead {
  margin: 6px 0 20px;
  font-size: 14px;
  color: var(--muted);
}

.categories {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 640px) {
  .categories {
    grid-template-columns: minmax(0, 1fr);
  }
}

.category {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 20px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: var(--panel);
  color: var(--text);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.15s,
    background 0.15s,
    transform 0.15s;
}

.category:hover {
  border-color: rgba(139, 124, 255, 0.45);
  transform: translateY(-1px);
}

.category.active {
  border-color: rgba(139, 124, 255, 0.75);
  background: linear-gradient(160deg, rgba(139, 124, 255, 0.16), rgba(45, 212, 191, 0.06));
}

.icon {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  margin-bottom: 6px;
  border-radius: 11px;
  background: linear-gradient(135deg, #8b7cff, #2dd4bf);
  color: #0b0d16;
  font-size: 18px;
  font-weight: 700;
}

.title {
  font-size: 18px;
  font-weight: 600;
}

.desc {
  font-size: 13px;
  color: #cbd5f5;
  line-height: 1.45;
}

.count {
  margin-top: 6px;
  font-size: 12px;
  color: var(--muted);
}

.items {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 26px;
}

.items h3 {
  margin: 0;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--muted);
}

.item {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: var(--panel);
  color: var(--text);
  text-align: left;
  font-family: inherit;
}

button.item {
  cursor: pointer;
  transition:
    border-color 0.15s,
    background 0.15s;
}

button.item:hover {
  border-color: rgba(139, 124, 255, 0.55);
  background: #171a2b;
}

.item-icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: rgba(139, 124, 255, 0.16);
  color: #c7bfff;
  font-size: 18px;
}

.item-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  flex: 1;
}

.item-title {
  font-size: 16px;
  font-weight: 600;
}

.item-sub {
  font-size: 13px;
  color: #cbd5f5;
}

.item-meta {
  font-size: 12px;
  color: var(--muted);
}

.item-progress {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  flex: none;
}

.stars {
  font-size: 16px;
  letter-spacing: 2px;
  color: #fbbf24;
}

.stars .off {
  color: rgba(255, 255, 255, 0.16);
}

.best {
  font-size: 12px;
  color: var(--muted);
}

.empty {
  margin: 0;
  padding: 22px 16px;
  border-radius: 12px;
  border: 1px dashed rgba(255, 255, 255, 0.12);
  font-size: 13px;
  color: var(--muted);
  line-height: 1.5;
  text-align: center;
}
</style>
