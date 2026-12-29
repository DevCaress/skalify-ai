<script setup lang="ts">
import LandingHero from '@/components/LandingHero.vue'

const emit = defineEmits<{ enter: [] }>()

const base = import.meta.env.BASE_URL
const videoSrc = `${base}promo/piano-cs-demo.mp4`
const posterSrc = `${base}promo/stills/04-aciertos.webp`

const nav = [
  { id: 'como-funciona', label: 'Cómo funciona' },
  { id: 'demo', label: 'Vídeo' },
  { id: 'caracteristicas', label: 'Características' },
]

const steps = [
  {
    title: 'Conecta tu piano',
    text: 'Enchufa el piano por USB y elige la fuente MIDI en el panel lateral. ¿No tienes piano a mano? Toca con el teclado en pantalla, con el ratón o con el dedo.',
  },
  {
    title: 'Elige una pieza',
    text: 'Empieza por el ejercicio de los cinco dedos o ve a por Für Elise. Puedes practicar una sola mano, unas secciones concretas o a menor velocidad.',
  },
  {
    title: 'Toca y acierta',
    text: 'El HUD te dice qué nota toca. Si aciertas, la nota se pone verde y la pieza avanza. Si fallas, se pone roja y el juego espera a que lo intentes de nuevo.',
  },
]

const features = [
  {
    title: 'A tu ritmo',
    text: 'Por defecto el juego espera indefinidamente a que toques la nota correcta, así que la nota no se escapa de la pantalla. Si lo prefieres, puedes poner un límite de espera.',
  },
  {
    title: 'Tu piano MIDI, de verdad',
    text: 'Web MIDI en Chrome, Edge y Opera: el navegador habla directamente con el piano. En Safari, Firefox o iPad, un puente local lee el puerto MIDI del sistema.',
  },
  {
    title: 'Teclado en pantalla',
    text: 'Cada nota cae justo encima de su tecla. Puedes tocar con el ratón o con el dedo, y la tecla que toca se marca en amarillo.',
  },
  {
    title: 'Progreso guardado',
    text: 'Al terminar una pieza se guardan en tu navegador tu mejor precisión, tu mejor racha y las estrellas conseguidas.',
  },
  {
    title: 'Ajustes finos',
    text: 'Ajuste de latencia, calibración con metrónomo, tolerancia de octava, adelanto de la nota siguiente y penalización de notas extra.',
  },
  {
    title: 'Práctica a medida',
    text: 'Elige qué secciones tocar, qué mano y a qué velocidad: 50 %, 75 % o 100 %.',
  },
]

const pieces = [
  {
    icon: '♪',
    title: 'Für Elise',
    sub: 'L. van Beethoven — Bagatela nº 25 en La menor (WoO 59)',
    meta: ['3/8', '♩ = 72', '905 notas', '2:10', '5 secciones'],
    text: 'Por defecto se tocan las secciones A-B-A. La partitura procede del Mutopia Project (edición de Breitkopf & Härtel, 1888) y es de dominio público.',
  },
  {
    icon: '✦',
    title: 'Los cinco dedos en Do',
    sub: 'Posición de la mano',
    meta: ['Ejercicio'],
    text: 'Do-Re-Mi-Fa-Sol con los dedos 1-2-3-4-5, subiendo y bajando. Primero la mano derecha y después la izquierda.',
  },
]

const requirements = [
  { source: 'Web MIDI', when: 'Chrome, Edge u Opera', what: 'El navegador habla directamente con el piano.' },
  {
    source: 'Puente local',
    when: 'Safari, Firefox o iPad',
    what: 'Un proceso en tu ordenador lee el puerto MIDI del sistema.',
  },
  {
    source: 'Teclado en pantalla',
    when: 'Cualquier navegador',
    what: 'Sin piano: tocas con el ratón o con el dedo.',
  },
  {
    source: 'Simulado',
    when: 'Sin piano',
    what: 'Reproduce la partitura con un jitter humano para probar el motor.',
  },
]

const stills = [
  {
    src: `${base}promo/stills/02-biblioteca.webp`,
    alt: 'Biblioteca de piano-cs con las categorías Ejercicios y Canciones y la pieza Für Elise.',
    caption: 'Elige una pieza en la biblioteca.',
  },
  {
    src: `${base}promo/stills/04-aciertos.webp`,
    alt: 'Partida en curso: las notas caen hacia el teclado y las acertadas se pintan de verde.',
    caption: 'Acierta: la nota se pone verde y la racha sube.',
  },
  {
    src: `${base}promo/stills/05-fallo.webp`,
    alt: 'Partida en curso: una nota fallada se pinta de rojo y el juego se queda esperando.',
    caption: 'Falla: la nota se pone roja y el juego te espera.',
  },
]

/** Navegación suave sin tocar el hash: el hash se usa para las vistas de la app. */
function scrollToSection(id: string, event: Event): void {
  event.preventDefault()
  const target = document.getElementById(id)
  if (!target) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
}
</script>

<template>
  <div class="landing">
    <header class="top">
      <div class="brand">
        <span class="logo" aria-hidden="true">♪</span>
        <span>
          <span class="brand-name">piano-cs</span>
          <span class="brand-tagline">Aprende a tocar con tu piano MIDI</span>
        </span>
      </div>

      <nav class="nav" aria-label="Secciones de la página">
        <a
          v-for="item in nav"
          :key="item.id"
          :href="`#${item.id}`"
          @click="scrollToSection(item.id, $event)"
          >{{ item.label }}</a
        >
        <button class="primary" type="button" @click="emit('enter')">Empezar a tocar</button>
      </nav>
    </header>

    <main>
      <section class="hero" aria-labelledby="h-hero">
        <div class="hero-copy">
          <h1 id="h-hero">El juego no avanza hasta que tocas la tecla correcta</h1>
          <p class="lead">
            Las notas de la pieza caen hacia la línea de golpeo. Si aciertas, se pintan de verde y la música
            sigue; si fallas, se pintan de rojo y el juego se queda esperando. Aprende a tocar el piano con tu
            piano MIDI.
          </p>
          <div class="cta">
            <button class="primary" type="button" @click="emit('enter')">Empezar a tocar</button>
            <a class="ghost" href="#demo" @click="scrollToSection('demo', $event)">Ver el vídeo</a>
          </div>
          <p class="micro">No hay que instalar nada. Sin piano también puedes jugar con el teclado en pantalla.</p>
        </div>

        <LandingHero />
      </section>

      <section id="como-funciona" class="section" aria-labelledby="h-como">
        <h2 id="h-como">Cómo funciona</h2>
        <p class="sub">Tres pasos y empiezas a tocar.</p>
        <ol class="steps">
          <li v-for="(step, index) in steps" :key="step.title" class="card">
            <span class="step-number" aria-hidden="true">{{ index + 1 }}</span>
            <h3>{{ step.title }}</h3>
            <p>{{ step.text }}</p>
          </li>
        </ol>
      </section>

      <section id="demo" class="section" aria-labelledby="h-demo">
        <h2 id="h-demo">Míralo en diez segundos</h2>
        <p class="sub">
          La biblioteca, la cuenta atrás, los aciertos en verde y un fallo en rojo que detiene la pieza hasta que
          tocas la nota correcta.
        </p>
        <video
          class="video"
          :src="videoSrc"
          :poster="posterSrc"
          controls
          playsinline
          preload="metadata"
          width="1920"
          height="1080"
          aria-label="Vídeo de demostración de piano-cs"
        >
          Tu navegador no puede reproducir este vídeo.
        </video>
        <ul class="stills">
          <li v-for="still in stills" :key="still.src">
            <figure>
              <img :src="still.src" :alt="still.alt" width="1920" height="1080" loading="lazy" decoding="async" />
              <figcaption>{{ still.caption }}</figcaption>
            </figure>
          </li>
        </ul>
      </section>

      <section id="caracteristicas" class="section" aria-labelledby="h-caracteristicas">
        <h2 id="h-caracteristicas">Pensado para practicar de verdad</h2>
        <p class="sub">Lo que hace distinto a piano-cs.</p>
        <ul class="grid">
          <li v-for="feature in features" :key="feature.title" class="card">
            <h3>{{ feature.title }}</h3>
            <p>{{ feature.text }}</p>
          </li>
        </ul>
      </section>

      <section id="piezas" class="section" aria-labelledby="h-piezas">
        <h2 id="h-piezas">Qué puedes tocar</h2>
        <p class="sub">Una pieza completa y un ejercicio para calentar.</p>
        <ul class="pieces">
          <li v-for="piece in pieces" :key="piece.title" class="card">
            <span class="piece-icon" aria-hidden="true">{{ piece.icon }}</span>
            <h3>{{ piece.title }}</h3>
            <p class="piece-sub">{{ piece.sub }}</p>
            <ul class="chips">
              <li v-for="chip in piece.meta" :key="chip" class="chip">{{ chip }}</li>
            </ul>
            <p>{{ piece.text }}</p>
          </li>
        </ul>
      </section>

      <section id="requisitos" class="section" aria-labelledby="h-requisitos">
        <h2 id="h-requisitos">Qué necesitas</h2>
        <p class="sub">Elige la fuente MIDI que mejor te venga en el panel de la app.</p>
        <ul class="requirements">
          <li v-for="item in requirements" :key="item.source" class="card">
            <h3>{{ item.source }}</h3>
            <p class="when">{{ item.when }}</p>
            <p>{{ item.what }}</p>
          </li>
        </ul>
        <p class="note">
          El puente local se levanta con <code>pnpm bridge</code> y necesita Node. En Chrome, Edge y Opera no hace
          falta nada.
        </p>
      </section>

      <section class="closing" aria-labelledby="h-cierre">
        <h2 id="h-cierre">¿Qué quieres tocar hoy?</h2>
        <p>Ejercicios y canciones te esperan en la biblioteca.</p>
        <button class="primary" type="button" @click="emit('enter')">Ir a la biblioteca</button>
      </section>
    </main>

    <footer class="footer">
      <p>piano-cs</p>
      <p>Für Elise: L. van Beethoven (WoO 59), dominio público. Partitura del Mutopia Project.</p>
    </footer>
  </div>
</template>

<style scoped>
.landing {
  max-width: 1120px;
  margin: 0 auto;
  padding: 4px 0 24px;
}

.landing :focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
  border-radius: 6px;
}

/* --- Cabecera ------------------------------------------------------------- */

.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 28px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.logo {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: linear-gradient(135deg, #8b7cff, #2dd4bf);
  color: #0b0d16;
  font-size: 20px;
  font-weight: 700;
}

.brand-name {
  display: block;
  font-size: 19px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.brand-tagline {
  display: block;
  font-size: 12px;
  color: var(--muted);
}

.nav {
  display: flex;
  align-items: center;
  gap: 22px;
}

.nav a {
  font-size: 14px;
  color: #cbd5f5;
  text-decoration: none;
}

.nav a:hover {
  color: #fff;
}

@media (max-width: 760px) {
  .nav a {
    display: none;
  }
}

@media (max-width: 520px) {
  .brand-tagline {
    display: none;
  }

  .nav {
    gap: 12px;
  }

  .nav button.primary {
    padding: 8px 14px;
    font-size: 13px;
  }
}

/* --- Botones -------------------------------------------------------------- */

button.primary {
  padding: 9px 20px;
  border-radius: 10px;
  font-size: 14px;
  white-space: nowrap;
}

.cta button.primary,
.closing button.primary {
  padding: 13px 24px;
  border-radius: 12px;
  font-size: 16px;
}

.ghost {
  display: inline-flex;
  align-items: center;
  padding: 13px 22px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: #cbd5f5;
  font-size: 16px;
  font-weight: 600;
  text-decoration: none;
}

.ghost:hover {
  border-color: rgba(255, 255, 255, 0.3);
}

/* --- Hero ----------------------------------------------------------------- */

.hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
  gap: 48px;
  align-items: center;
  padding: 16px 0 56px;
}

@media (max-width: 980px) {
  .hero {
    grid-template-columns: minmax(0, 1fr);
    gap: 32px;
  }
}

h1 {
  margin: 0;
  font-size: clamp(34px, 5vw, 56px);
  font-weight: 800;
  line-height: 1.04;
  letter-spacing: -0.035em;
}

.lead {
  max-width: 52ch;
  margin: 18px 0 0;
  font-size: 18px;
  line-height: 1.55;
  color: #cbd5f5;
}

.cta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 28px;
}

.micro {
  margin: 14px 0 0;
  font-size: 13px;
  color: var(--muted);
}

/* --- Secciones ------------------------------------------------------------ */

.section {
  padding: 56px 0;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.section h2,
.closing h2 {
  margin: 0;
  font-size: clamp(24px, 3vw, 32px);
  letter-spacing: -0.02em;
}

.sub {
  max-width: 62ch;
  margin: 8px 0 28px;
  font-size: 15px;
  line-height: 1.55;
  color: var(--muted);
}

.card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 20px;
  border-radius: 14px;
  background: var(--panel);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.card h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.card p {
  margin: 0;
  font-size: 14px;
  line-height: 1.55;
  color: #cbd5f5;
}

.steps,
.grid,
.pieces,
.requirements,
.stills {
  margin: 0;
  padding: 0;
  list-style: none;
}

.steps,
.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 900px) {
  .steps,
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .steps,
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.step-number {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  margin-bottom: 4px;
  border-radius: 10px;
  background: linear-gradient(135deg, #8b7cff, #2dd4bf);
  color: #0b0d16;
  font-size: 15px;
  font-weight: 700;
}

/* --- Vídeo y capturas ----------------------------------------------------- */

.video {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  border-radius: 14px;
  background: #05060c;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.stills {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-top: 18px;
}

@media (max-width: 900px) {
  .stills {
    grid-template-columns: minmax(0, 1fr);
  }
}

.stills figure {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
}

.stills img {
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  border-radius: 12px;
  background: #05060c;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.stills figcaption {
  font-size: 13px;
  line-height: 1.45;
  color: var(--muted);
}

/* --- Piezas --------------------------------------------------------------- */

.pieces {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 760px) {
  .pieces {
    grid-template-columns: minmax(0, 1fr);
  }
}

.piece-icon {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  margin-bottom: 4px;
  border-radius: 12px;
  background: rgba(139, 124, 255, 0.16);
  color: #c7bfff;
  font-size: 18px;
}

.piece-sub {
  color: var(--muted) !important;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 2px 0 4px;
  padding: 0;
  list-style: none;
}

.chip {
  padding: 4px 10px;
  border-radius: 999px;
  background: #171a2b;
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #cbd5f5;
  font-size: 12px;
}

/* --- Requisitos ----------------------------------------------------------- */

.requirements {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 980px) {
  .requirements {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 560px) {
  .requirements {
    grid-template-columns: minmax(0, 1fr);
  }
}

.when {
  color: var(--accent) !important;
  font-weight: 600;
}

.note {
  margin: 16px 0 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--muted);
}

code {
  padding: 2px 6px;
  border-radius: 6px;
  background: #171a2b;
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #cbd5f5;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
}

/* --- Cierre y pie --------------------------------------------------------- */

.closing {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  margin-top: 24px;
  padding: 44px 24px;
  border-radius: 18px;
  text-align: center;
  background: linear-gradient(160deg, rgba(139, 124, 255, 0.18), rgba(45, 212, 191, 0.08));
  border: 1px solid rgba(139, 124, 255, 0.45);
}

.closing p {
  margin: 0;
  font-size: 15px;
  color: #cbd5f5;
}

.footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 24px;
  padding-top: 28px;
  font-size: 12px;
  color: var(--muted);
}

.footer p {
  margin: 0;
}
</style>
