/**
 * Landing de piano-cs.
 *
 * Solo hay una pieza con lógica: la demo interactiva de «Pruébalo». Reproduce
 * la regla del juego real —la nota cae, se congela en la línea de golpeo y no
 * avanza hasta que se toca la tecla correcta— sobre un teclado de diez teclas.
 */
(() => {
  'use strict';

  const root = document.getElementById('demo');
  if (!root) return;

  const roll = root.querySelector('.demo-roll');
  const line = root.querySelector('.demo-line');
  const keysEl = root.querySelector('.demo-keys');
  const doneEl = root.querySelector('.demo-done');
  const hud = {
    acc: root.querySelector('[data-hud="acc"]'),
    hits: root.querySelector('[data-hud="hits"]'),
    miss: root.querySelector('[data-hud="miss"]'),
    streak: root.querySelector('[data-hud="streak"]'),
    next: root.querySelector('[data-hud="next"]'),
    stars: root.querySelector('[data-hud="stars"]'),
    summary: root.querySelector('[data-hud="summary"]'),
  };
  if (!roll || !line || !keysEl || !doneEl || !hud.acc) return;

  // --- Teclado: Do4 (60) a Mi5 (76) ----------------------------------------
  // El motivo de Für Elise va de La4 a Mi5 y el bajo de Do4 a Do5, así que
  // hacen falta diez teclas blancas.

  const FIRST = 60;
  const LAST = 76;
  const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const BLACK = new Set([1, 3, 6, 8, 10]);
  /** Letra que se pinta en cada tecla (la del teclado español). */
  const LETTERS = {
    60: 'a', 61: 'w', 62: 's', 63: 'e', 64: 'd', 65: 'f', 66: 't',
    67: 'g', 68: 'y', 69: 'h', 70: 'u', 71: 'j', 72: 'k', 73: 'o',
    74: 'l', 75: 'p', 76: 'ñ',
  };
  /** Posición física de la tecla, para que valga en cualquier distribución. */
  const CODES = {
    60: 'KeyA', 61: 'KeyW', 62: 'KeyS', 63: 'KeyE', 64: 'KeyD', 65: 'KeyF', 66: 'KeyT',
    67: 'KeyG', 68: 'KeyY', 69: 'KeyH', 70: 'KeyU', 71: 'KeyJ', 72: 'KeyK', 73: 'KeyO',
    74: 'KeyL', 75: 'KeyP', 76: 'Semicolon',
  };
  const byLetter = new Map(Object.entries(LETTERS).map(([midi, letter]) => [letter, Number(midi)]));
  const byCode = new Map(Object.entries(CODES).map(([midi, code]) => [code, Number(midi)]));

  const isBlack = (midi) => BLACK.has(midi % 12);
  const nameOf = (midi) => NAMES[midi % 12] + (Math.floor(midi / 12) - 1);

  // --- Partitura: inicio de Für Elise, con silencios (null) ----------------

  const MELODY = [
    76, 75, 76, 75, 76, 71, 74, 72, 69, null,
    60, 64, 69, null,
    71, 60, 64, 69, null,
    71, 64, 68, 71, null,
    72, 64, null,
    76, 75, 76, 75, 76, 71, 74, 72, 69,
  ];
  const STEP = 0.42; // segundos entre notas
  const notes = MELODY.map((midi, i) => ({ midi, t: i * STEP })).filter((n) => n.midi !== null);

  // --- Geometría y ritmo ---------------------------------------------------

  const NOTE_H = 44; // px, debe coincidir con .n en styles.css
  const PPS = 130; // px por segundo
  const LINE_RATIO = 0.8; // la línea de golpeo está al 80 % del alto del roll
  const EARLY = 0.6; // s: margen para tocar la nota pendiente antes de que llegue a la línea
  const START_AT = -1.4; // s: el roll arranca vacío y la primera nota cae desde arriba
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let idx = 0;
  let hits = 0;
  let misses = 0;
  let streak = 0;
  let failed = false; // la nota pendiente ya se ha fallado alguna vez
  let waiting = false;
  let done = false;
  let now = START_AT;
  let lastTs = null;
  let soundOn = true;
  let rollH = 0;
  let lineY = 0;

  // --- Construcción del DOM ------------------------------------------------

  const keyEls = new Map();
  let whites = 0;
  for (let midi = FIRST; midi <= LAST; midi++) {
    const key = document.createElement('button');
    key.type = 'button';
    key.className = isBlack(midi) ? 'k black' : 'k white';
    key.dataset.midi = String(midi);
    key.setAttribute('aria-label', `Tecla ${nameOf(midi)}`);
    if (isBlack(midi)) key.style.setProperty('--i', String(whites));
    else whites++;

    const letter = document.createElement('kbd');
    letter.textContent = LETTERS[midi];
    const label = document.createElement('span');
    label.textContent = nameOf(midi);
    key.append(letter, label);

    keysEl.appendChild(key);
    keyEls.set(midi, key);
  }

  const noteEls = notes.map((note) => {
    const el = document.createElement('div');
    el.className = note.midi < 68 ? 'n left' : 'n right';
    roll.appendChild(el);
    return el;
  });

  // --- Sonido --------------------------------------------------------------

  let audioCtx = null;

  function tone(midi) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') void audioCtx.resume();

      const t = audioCtx.currentTime;
      const freq = 440 * 2 ** ((midi - 69) / 12);

      const out = audioCtx.createGain();
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(0.2, t + 0.012);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      out.connect(audioCtx.destination);

      const body = audioCtx.createOscillator();
      body.type = 'triangle';
      body.frequency.value = freq;
      body.connect(out);

      const shimmer = audioCtx.createOscillator();
      shimmer.type = 'sine';
      shimmer.frequency.value = freq * 2;
      const shimmerGain = audioCtx.createGain();
      shimmerGain.gain.value = 0.22;
      shimmer.connect(shimmerGain).connect(out);

      body.start(t);
      shimmer.start(t);
      body.stop(t + 1);
      shimmer.stop(t + 1);
    } catch {
      /* sin audio disponible: la demo sigue funcionando */
    }
  }

  // --- Medición -----------------------------------------------------------

  function layout() {
    rollH = roll.clientHeight;
    lineY = Math.round(rollH * LINE_RATIO);
    line.style.top = `${lineY}px`;

    const base = keysEl.getBoundingClientRect().left;
    notes.forEach((note, i) => {
      const rect = keyEls.get(note.midi).getBoundingClientRect();
      const width = Math.round(rect.width * (isBlack(note.midi) ? 0.86 : 0.66));
      noteEls[i].style.width = `${width}px`;
      noteEls[i].style.left = `${Math.round(rect.left - base + rect.width / 2 - width / 2)}px`;
    });

    render();
  }

  // --- Dibujo -------------------------------------------------------------

  function render() {
    for (let i = 0; i < notes.length; i++) {
      const el = noteEls[i];
      const bottom = lineY - (notes[i].t - now) * PPS;
      const top = bottom - NOTE_H;

      if (bottom < 0 || top > rollH) {
        el.style.opacity = '0';
        continue;
      }

      let opacity = 1;
      if (i < idx) opacity = Math.min(1, Math.max(0, 1 - (top - lineY) / (rollH - lineY + NOTE_H)));
      else if (top < 0) opacity = Math.max(0, 1 + top / NOTE_H);

      el.style.transform = `translateY(${top.toFixed(1)}px)`;
      el.style.opacity = opacity.toFixed(2);
    }
  }

  const accuracy = () => (hits + misses === 0 ? 1 : hits / (hits + misses));

  function refresh() {
    for (let i = 0; i < notes.length; i++) {
      noteEls[i].classList.toggle('hit', i < idx);
      noteEls[i].classList.toggle('wait', i === idx && waiting && !failed);
      noteEls[i].classList.toggle('miss', i === idx && failed);
    }

    const pending = done ? null : notes[idx];
    for (const [midi, key] of keyEls) key.classList.toggle('target', pending !== null && midi === pending.midi);

    hud.acc.textContent = `${Math.round(accuracy() * 100)}%`;
    hud.hits.textContent = String(hits);
    hud.miss.textContent = String(misses);
    hud.streak.textContent = String(streak);
    hud.next.textContent = pending ? nameOf(pending.midi) : '✓';
  }

  // --- Juego --------------------------------------------------------------

  const flashTimers = new Map();
  function flash(key, kind) {
    const timer = flashTimers.get(key);
    if (timer) clearTimeout(timer);
    key.classList.remove('hit', 'miss', 'tap');
    key.classList.add(kind);
    flashTimers.set(
      key,
      setTimeout(() => {
        key.classList.remove(kind);
        flashTimers.delete(key);
      }, 260),
    );
  }

  function finish() {
    done = true;
    waiting = false;
    const acc = accuracy();
    const stars = acc >= 0.85 ? 3 : acc >= 0.6 ? 2 : 1;
    hud.stars.innerHTML = '★'.repeat(stars) + `<span class="off">${'★'.repeat(3 - stars)}</span>`;
    hud.stars.setAttribute('aria-label', `${stars} de 3 estrellas`);
    hud.summary.textContent =
      `Precisión ${Math.round(acc * 100)} % · ${hits} ${hits === 1 ? 'acierto' : 'aciertos'} · ` +
      `${misses} ${misses === 1 ? 'fallo' : 'fallos'}`;
    doneEl.hidden = false;
  }

  function press(midi) {
    if (done) return;
    const key = keyEls.get(midi);
    if (!key) return;

    tone(midi);
    const pending = notes[idx];

    if (midi === pending.midi) {
      if (pending.t - now > EARLY) {
        // La tecla correcta, pero la nota aún está lejos de la línea: no cuenta.
        flash(key, 'tap');
        return;
      }
      // Si se toca antes de tiempo, el roll se adelanta hasta la nota: así la
      // nota acertada se ve siempre en la línea de golpeo.
      now = Math.max(now, pending.t);
      idx++;
      hits++;
      streak++;
      failed = false;
      flash(key, 'hit');
      if (idx >= notes.length) finish();
    } else {
      misses++;
      streak = 0;
      failed = true;
      flash(key, 'miss');
    }

    if (reduceMotion) syncStatic();
    refresh();
    render();
  }

  function reset() {
    idx = 0;
    hits = 0;
    misses = 0;
    streak = 0;
    failed = false;
    waiting = false;
    done = false;
    now = START_AT;
    lastTs = null;
    doneEl.hidden = true;
    if (reduceMotion) syncStatic();
    refresh();
    render();
  }

  /** Sin animación: la nota pendiente se queda plantada en la línea. */
  function syncStatic() {
    if (done) return;
    now = notes[idx].t;
    waiting = true;
  }

  function frame(ts) {
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;

    if (!done && !reduceMotion) {
      const limit = notes[idx].t;
      now = Math.min(now + dt, limit);
      const wasWaiting = waiting;
      waiting = now >= limit - 1e-6;
      if (waiting !== wasWaiting) refresh();
      render();
    }

    requestAnimationFrame(frame);
  }

  // --- Entrada ------------------------------------------------------------

  keysEl.addEventListener('pointerdown', (event) => {
    const key = event.target.closest('.k');
    if (!key) return;
    event.preventDefault();
    press(Number(key.dataset.midi));
  });

  // Activación con Enter o Espacio sobre una tecla enfocada (el clic de ratón
  // ya lo gestiona pointerdown).
  keysEl.addEventListener('click', (event) => {
    const key = event.target.closest('.k');
    if (key && event.detail === 0) press(Number(key.dataset.midi));
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    const midi = byCode.get(event.code) ?? byLetter.get(event.key.toLowerCase());
    if (midi === undefined) return;
    const rect = root.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) return;
    event.preventDefault();
    press(midi);
  });

  root.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'restart') {
      reset();
    } else if (action === 'sound') {
      soundOn = !soundOn;
      const button = event.target.closest('[data-action="sound"]');
      button.setAttribute('aria-pressed', String(soundOn));
      button.textContent = `Sonido: ${soundOn ? 'sí' : 'no'}`;
    }
  });

  if ('ResizeObserver' in window) new ResizeObserver(layout).observe(keysEl);
  window.addEventListener('resize', layout);

  layout();
  if (reduceMotion) syncStatic();
  refresh();
  render();
  requestAnimationFrame(frame);
})();
