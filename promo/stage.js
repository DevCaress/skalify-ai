/**
 * Escenario de la demo: se inyecta en la app real (ya montada) y añade lo que
 * el vídeo necesita por encima — cámara, cursor, rótulos y tarjetas — sin
 * tocar el código de la aplicación.
 *
 * Todo se calcula a partir del tiempo de vídeo `t` (segundos), así que cada
 * fotograma es determinista. Lo que ocurre en la app (pulsaciones MIDI) se
 * dispara desde aquí en el fotograma exacto.
 */
;(() => {
  const W = 1280
  const H = 720
  const FPS = 60

  // ---- Línea de tiempo (segundos de vídeo) --------------------------------
  const T = {
    introOut: [1.1, 1.42],
    clickSongs: 1.7,
    clickItem: 2.2,
    clickStart: 2.7,
    countIn: 0.8, // la cuenta atrás real (3,33 s) se comprime a 0,8 s
    play: 3.5, // empieza la pieza
    wrong1: 6.5,
    wrong2: 7.1,
    correct: 7.75,
    outroIn: [8.9, 9.25],
    end: 10.4,
  }
  const COUNT_IN_RATE = 3333.333 / (T.countIn * 1000)
  const MISS_INDEX = 14 // A4: la nota en la que se falla

  // ---- Utilidades -----------------------------------------------------------
  const clamp01 = (v) => Math.min(1, Math.max(0, v))
  const lerp = (a, b, k) => a + (b - a) * k
  const seg = (t, a, b) => clamp01((t - a) / (b - a))
  const easeOutCubic = (x) => 1 - (1 - x) ** 3
  const easeInOutCubic = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
  const easeOutBack = (x) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2

  function mulberry32(seed) {
    let a = seed >>> 0
    return () => {
      a = (a + 0x6d2b79f5) >>> 0
      let x = a
      x = Math.imul(x ^ (x >>> 15), x | 1)
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296
    }
  }

  // ---- Cámara: centro (cx, cy) en coordenadas de la página y escala ---------
  const CAMERA = [
    { t: 0, cx: 640, cy: 350, s: 1.0 },
    { t: 2.2, cx: 640, cy: 338, s: 1.045 }, // empuje lento sobre la biblioteca
    { t: 2.62, cx: 640, cy: 360, s: 1.0 }, // vista completa del juego
    { t: 2.7, cx: 640, cy: 360, s: 1.0 },
    { t: 3.5, cx: 482, cy: 336.3, s: 1.16 }, // primer plano del escenario
    { t: T.end, cx: 482, cy: 336.3, s: 1.16 },
  ]

  function cameraAt(t) {
    const kfs = CAMERA
    if (t <= kfs[0].t) return kfs[0]
    for (let i = 0; i < kfs.length - 1; i++) {
      const a = kfs[i]
      const b = kfs[i + 1]
      if (t <= b.t) {
        const k = easeInOutCubic(seg(t, a.t, b.t))
        return { cx: lerp(a.cx, b.cx, k), cy: lerp(a.cy, b.cy, k), s: lerp(a.s, b.s, k) }
      }
    }
    return kfs[kfs.length - 1]
  }

  const project = (cam, p) => ({ x: W / 2 + (p.x - cam.cx) * cam.s, y: H / 2 + (p.y - cam.cy) * cam.s })

  // ---- Rótulos ---------------------------------------------------------------
  const CAPTIONS = [
    { a: 1.35, b: 2.62, text: 'Elige una pieza de la biblioteca', tone: 'accent' },
    { a: 2.75, b: 3.95, text: 'Conecta tu piano por MIDI', tone: 'accent' },
    { a: 4.0, b: 6.12, text: 'Acierta: verde, y el juego avanza', tone: 'hit' },
    { a: 6.2, b: 7.72, text: 'Falla: rojo, y el juego te espera', tone: 'miss' },
    { a: 7.8, b: 8.9, text: 'Toca la correcta y la música sigue', tone: 'hit' },
  ]
  const TONES = { accent: '#8b7cff', hit: '#22c55e', miss: '#ef4444' }

  // ---- Guion de pulsaciones --------------------------------------------------
  const JITTER = [0.02, 0.035, 0.015, 0.04, 0.025, 0.03, 0.02, 0.04, 0.02, 0.03, 0.025, 0.04, 0.02, 0.03]
  const WRONG_PITCHES = [66, 73] // F#4 y C#5: no aparecen después, así que cuentan como fallo
  let presses = null
  let pressIndex = 0
  const audioEvents = []
  const clicks = [T.clickSongs, T.clickItem, T.clickStart]

  function buildPresses(notes) {
    const list = []
    const add = (t, pitch, velocity, duration, kind) => list.push({ t, pitch, velocity, duration, kind })
    for (let i = 0; i < MISS_INDEX; i++) {
      const note = notes[i]
      add(T.play + note.start + JITTER[i % JITTER.length], note.pitch, note.velocity, note.duration, 'hit')
    }
    const missNote = notes[MISS_INDEX]
    add(T.wrong1, WRONG_PITCHES[0], 70, 0.2, 'miss')
    add(T.wrong2, WRONG_PITCHES[1], 70, 0.2, 'miss')
    add(T.correct, missNote.pitch, missNote.velocity, missNote.duration, 'hit')
    // Tras el fallo la música sigue desde la nota corregida.
    for (let i = MISS_INDEX + 1; i < notes.length; i++) {
      const note = notes[i]
      const t = T.correct + (note.start - missNote.start) + JITTER[i % JITTER.length]
      if (t > T.outroIn[0] + 0.5) break // la música sigue sonando bajo la tarjeta de cierre
      add(t, note.pitch, note.velocity, note.duration, 'hit')
    }
    return list
  }

  // ---- DOM -------------------------------------------------------------------
  const app = () => document.querySelector('#app')
  const game = () => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('game')

  let root = null
  let cursorEl = null
  let rippleEl = null
  let vignetteEl = null
  let cardEl = null
  let cardParts = null
  let captionEls = []
  let bars = []

  function setup() {
    const style = document.createElement('style')
    style.textContent = `
      /* Solo para la demo: la tecla pulsada se tiñe del color del resultado. */
      .keyboard[data-last="hit"] .key.held:not(.black) { background: #86efac; }
      .keyboard[data-last="hit"] .key.held.black { background: #16a34a; }
      .keyboard[data-last="miss"] .key.held:not(.black) { background: #fca5a5; }
      .keyboard[data-last="miss"] .key.held.black { background: #dc2626; }

      #promo-root { position: fixed; inset: 0; z-index: 2147483000; pointer-events: none; overflow: hidden;
        font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #fff;
        -webkit-font-smoothing: antialiased; }
      #promo-root * { box-sizing: border-box; }

      .promo-caption { position: absolute; left: 50%; top: 9px; height: 40px; padding: 0 20px 0 16px;
        display: flex; align-items: center; gap: 10px; white-space: nowrap; border-radius: 999px;
        background: rgba(8, 10, 18, 0.9); border: 1px solid rgba(255, 255, 255, 0.12);
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45); font-size: 20px; font-weight: 650; letter-spacing: -0.01em;
        opacity: 0; will-change: transform, opacity; }
      .promo-caption i { width: 10px; height: 10px; border-radius: 50%; flex: none; }

      .promo-vignette { position: absolute; inset: 0; opacity: 0;
        box-shadow: inset 0 0 130px 6px rgba(239, 68, 68, 0.55); }

      .promo-cursor { position: absolute; left: 0; top: 0; width: 28px; height: 28px; opacity: 0;
        transform-origin: 3px 2px; will-change: transform, opacity; filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.55)); }
      .promo-ripple { position: absolute; left: 0; top: 0; width: 60px; height: 60px; margin: -30px 0 0 -30px;
        border-radius: 50%; border: 2px solid rgba(255, 255, 255, 0.9); opacity: 0; }

      .promo-card { position: absolute; inset: 0; display: grid; place-items: center; opacity: 0;
        background: rgba(8, 10, 18, 0.9); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
      .promo-bars { position: absolute; inset: 0; overflow: hidden; }
      .promo-bar { position: absolute; left: 0; top: 0; border-radius: 8px; }
      .promo-card-body { position: relative; display: flex; flex-direction: column; align-items: center; text-align: center; }
      .promo-logo { width: 104px; height: 104px; border-radius: 28px; display: grid; place-items: center;
        background: linear-gradient(135deg, #8b7cff, #2dd4bf); color: #0b0d16; font-size: 54px; font-weight: 700;
        box-shadow: 0 24px 70px rgba(99, 102, 241, 0.45); }
      .promo-title { margin: 26px 0 0; font-size: 92px; line-height: 1; font-weight: 800; letter-spacing: -0.035em; }
      .promo-tagline { margin: 18px 0 0; font-size: 29px; font-weight: 500; color: #cbd5f5; letter-spacing: -0.01em; }
      .promo-chips { margin-top: 30px; display: flex; gap: 12px; }
      .promo-chip { display: flex; align-items: center; gap: 9px; height: 42px; padding: 0 18px 0 15px;
        border-radius: 999px; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12);
        font-size: 18px; font-weight: 600; color: #e6e9f5; }
      .promo-chip i { width: 9px; height: 9px; border-radius: 50%; }
    `
    document.head.appendChild(style)

    root = document.createElement('div')
    root.id = 'promo-root'
    const barsHtml = Array.from({ length: 16 }, () => '<div class="promo-bar"></div>').join('')
    const captionsHtml = CAPTIONS.map(
      (c, i) => `<div class="promo-caption" data-i="${i}"><i style="background:${TONES[c.tone]}"></i><span>${c.text}</span></div>`,
    ).join('')
    root.innerHTML = `
      <div class="promo-vignette"></div>
      ${captionsHtml}
      <div class="promo-card">
        <div class="promo-bars">${barsHtml}</div>
        <div class="promo-card-body">
          <div class="promo-logo">♪</div>
          <h1 class="promo-title">piano-cs</h1>
          <p class="promo-tagline">Aprende a tocar el piano con tu piano MIDI</p>
          <div class="promo-chips">
            <span class="promo-chip"><i style="background:#8b7cff"></i>Piano MIDI</span>
            <span class="promo-chip"><i style="background:#22c55e"></i>Espera a que aciertes</span>
            <span class="promo-chip"><i style="background:#2dd4bf"></i>Für Elise</span>
          </div>
        </div>
      </div>
      <div class="promo-ripple"></div>
      <svg class="promo-cursor" viewBox="0 0 28 28"><path d="M3 2 L3 22 L8.6 17.2 L12.2 25.4 L15.6 23.9 L12 15.9 L19.4 15.6 Z" fill="#fff" stroke="#0b0d16" stroke-width="1.6" stroke-linejoin="round"/></svg>
    `
    document.body.appendChild(root)

    cursorEl = root.querySelector('.promo-cursor')
    rippleEl = root.querySelector('.promo-ripple')
    vignetteEl = root.querySelector('.promo-vignette')
    cardEl = root.querySelector('.promo-card')
    captionEls = [...root.querySelectorAll('.promo-caption')]
    cardParts = {
      body: root.querySelector('.promo-card-body'),
      logo: root.querySelector('.promo-logo'),
      title: root.querySelector('.promo-title'),
      tagline: root.querySelector('.promo-tagline'),
      chips: root.querySelector('.promo-chips'),
    }

    // Barras de notas cayendo de fondo en las tarjetas.
    const random = mulberry32(7)
    const palette = ['#8b7cff', '#2dd4bf', '#22c55e', '#8b7cff', '#2dd4bf']
    bars = [...root.querySelectorAll('.promo-bar')].map((el) => {
      const h = 70 + random() * 110
      const bar = {
        el,
        x: 30 + random() * (W - 100),
        w: 26 + random() * 22,
        h,
        speed: 70 + random() * 130,
        phase: random() * (H + h + 200),
        alpha: 0.12 + random() * 0.16,
      }
      el.style.width = `${bar.w}px`
      el.style.height = `${h}px`
      el.style.background = palette[Math.floor(random() * palette.length)]
      return bar
    })

    const notes = game().visibleNotes
    presses = buildPresses(notes)
    // La banda sonora se sintetiza a partir del guion, así que puede generarse
    // antes de capturar: cada pulsación suena en el instante exacto del vídeo.
    for (const press of presses) {
      audioEvents.push({ pitch: press.pitch, velocity: press.velocity, on: press.t, off: press.t + press.duration, kind: press.kind })
    }
  }

  // ---- Medición de objetivos (en coordenadas de la página, sin cámara) -------
  const targets = {}

  function measure(selector, key, fx = 0.5, fy = 0.5) {
    const el = document.querySelector(selector)
    if (!el) return false
    const el2 = app()
    const previous = el2.style.transform
    el2.style.transform = 'none'
    const r = el.getBoundingClientRect()
    el2.style.transform = previous
    targets[key] = { x: r.x + r.width * fx, y: r.y + r.height * fy }
    return true
  }

  // ---- Cursor ----------------------------------------------------------------
  const CURSOR_KEYS = [
    { t: 1.18, from: { x: 820, y: 610 } },
    { t: 1.62, to: 'songs' },
    { t: 1.8, to: 'songs' },
    { t: 2.12, to: 'item' },
    { t: 2.28, to: 'item' },
    { t: 2.6, to: 'start' },
    { t: 3.1, to: 'start' },
  ]

  function cursorAt(t, cam) {
    const keys = CURSOR_KEYS
    if (t <= keys[0].t) return project(cam, keys[0].from)
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i]
      const b = keys[i + 1]
      if (t <= b.t) {
        // El tramo solo se dibuja cuando existen los dos extremos que necesita.
        if ((!a.from && !targets[a.to]) || !targets[b.to]) return null
        const pa = a.from ? project(cam, a.from) : project(cam, targets[a.to])
        const pb = project(cam, targets[b.to])
        const k = easeInOutCubic(seg(t, a.t, b.t))
        return { x: lerp(pa.x, pb.x, k), y: lerp(pa.y, pb.y, k) }
      }
    }
    return targets.start ? project(cam, targets.start) : null
  }

  // ---- Fotograma -------------------------------------------------------------
  let lastT = -1

  function frame(t) {
    const actions = []
    const el = app()
    const cam = cameraAt(t)

    // Cámara.
    el.style.transformOrigin = '0 0'
    el.style.transform = `translate(${(W / 2 - cam.cx * cam.s).toFixed(3)}px, ${(H / 2 - cam.cy * cam.s).toFixed(3)}px) scale(${cam.s.toFixed(5)})`
    // Al acercarse al escenario se desvanecen la cabecera y la barra lateral.
    const aside = document.querySelector('aside')
    if (aside) aside.style.opacity = String(1 - seg(t, 2.78, 3.25))
    const header = document.querySelector('header')
    if (header) header.style.opacity = String(1 - seg(t, 2.78, 3.25))

    // Objetivos del cursor: se miden cuando existen en la página.
    if (t >= 1.18 && !targets.songs) measure('.category:nth-child(2)', 'songs', 0.66, 0.5)
    if (t >= 1.75 && !targets.item) measure('.items .item', 'item', 0.5, 0.62)
    if (t >= 2.24 && !targets.start) measure('.overlay-card button.primary', 'start', 0.5, 0.55)

    // Cursor y clics.
    const p = t >= 1.15 && t <= 3.1 ? cursorAt(t, cam) : null
    if (p) {
      const opacity = Math.min(seg(t, 1.15, 1.35), 1 - seg(t, 2.74, 2.9))
      let press = 0
      for (const click of clicks) {
        const d = Math.abs(t - click)
        if (d < 0.09) press = Math.max(press, 1 - d / 0.09)
        if (t >= click && t < click + 0.3) {
          const k = (t - click) / 0.3
          rippleEl.style.transform = `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) scale(${(0.25 + 0.75 * easeOutCubic(k)).toFixed(4)})`
          rippleEl.style.opacity = String((1 - k) * 0.85)
        }
      }
      cursorEl.style.opacity = String(opacity)
      cursorEl.style.transform = `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) scale(${(1 - 0.18 * press).toFixed(4)})`
      actions.push({ type: 'move', x: p.x, y: p.y })
      for (const click of clicks) {
        if (lastT < click && t >= click) actions.push({ type: 'click', x: p.x, y: p.y })
      }
    } else {
      cursorEl.style.opacity = '0'
      rippleEl.style.opacity = '0'
    }

    // Rótulos.
    CAPTIONS.forEach((c, i) => {
      const node = captionEls[i]
      const enter = easeOutCubic(seg(t, c.a, c.a + 0.28))
      const exit = seg(t, c.b - 0.2, c.b)
      const opacity = enter * (1 - exit)
      node.style.opacity = String(opacity)
      node.style.transform = `translate(-50%, ${((1 - enter) * -14 + exit * -8).toFixed(2)}px)`
      node.style.borderColor = c.tone === 'miss' ? 'rgba(239, 68, 68, 0.7)' : 'rgba(255, 255, 255, 0.12)'
    })

    // Destello rojo al fallar.
    let flash = 0
    for (const wrong of [T.wrong1, T.wrong2]) {
      if (t >= wrong) flash = Math.max(flash, t < wrong + 0.07 ? (t - wrong) / 0.07 : 1 - seg(t, wrong + 0.07, wrong + 0.6))
    }
    vignetteEl.style.opacity = String(flash)

    // Tarjetas de inicio y de cierre.
    const intro = 1 - seg(t, T.introOut[0], T.introOut[1])
    const outro = seg(t, T.outroIn[0], T.outroIn[1])
    const card = Math.max(intro, outro)
    cardEl.style.opacity = String(card)
    cardEl.style.display = card > 0 ? 'grid' : 'none'
    if (card > 0) {
      // La intro arranca ya montada (primer fotograma = portada); el cierre entra desde cero.
      const start = intro >= outro ? -0.6 : T.outroIn[0] + 0.1
      const part = (delay) => easeOutCubic(seg(t, start + delay, start + delay + 0.42))
      const logoK = seg(t, start, start + 0.5)
      cardParts.body.style.transform = `scale(${(1 + 0.035 * seg(t, 0, T.introOut[1])).toFixed(5)})`
      cardParts.logo.style.opacity = String(seg(t, start, start + 0.18))
      cardParts.logo.style.transform = `scale(${(0.55 + 0.45 * easeOutBack(logoK)).toFixed(4)})`
      cardParts.title.style.opacity = String(part(0.1))
      cardParts.title.style.transform = `translateY(${((1 - part(0.1)) * 26).toFixed(2)}px)`
      cardParts.tagline.style.opacity = String(part(0.26))
      cardParts.tagline.style.transform = `translateY(${((1 - part(0.26)) * 20).toFixed(2)}px)`
      const chipsK = outro > 0 ? part(0.44) : 0
      cardParts.chips.style.opacity = String(chipsK)
      cardParts.chips.style.transform = `translateY(${((1 - chipsK) * 18).toFixed(2)}px)`
      for (const bar of bars) {
        const span = H + bar.h + 200
        const y = ((bar.phase + t * bar.speed) % span) - bar.h
        bar.el.style.transform = `translate(${bar.x.toFixed(1)}px, ${y.toFixed(2)}px)`
        bar.el.style.opacity = String(bar.alpha)
      }
    }

    // Pulsaciones MIDI.
    if (presses) {
      const g = game()
      const keyboard = document.querySelector('.keyboard')
      while (pressIndex < presses.length && presses[pressIndex].t <= t) {
        const press = presses[pressIndex++]
        const on = press.t
        const pitch = press.pitch
        g.handleMidiEvent({ type: 'noteon', note: pitch, velocity: press.velocity, time: performance.now() })
        window.setTimeout(() => {
          g.handleMidiEvent({ type: 'noteoff', note: pitch, time: performance.now() })
        }, press.duration * 1000)
        if (keyboard) keyboard.dataset.last = press.kind
      }
    }

    lastT = t
    return actions
  }

  /** Milisegundos de reloj de la app que hay que avanzar por fotograma. */
  function rateAt(t) {
    return t >= T.clickStart && t < T.play ? COUNT_IN_RATE : 1
  }

  // ---- Audio: se sintetiza fuera de línea con el mismo piano de la app -------
  async function renderAudio() {
    const { PianoVoice } = await import('/src/audio/piano.ts')
    const { Metronome } = await import('/src/audio/metronome.ts')
    const sampleRate = 48000
    const duration = T.end
    const ctx = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate)

    const master = ctx.createGain()
    master.gain.value = 0.85
    master.connect(ctx.destination)
    const music = ctx.createGain()
    music.gain.value = 0.8
    music.connect(master)
    const metronomeGain = ctx.createGain()
    metronomeGain.gain.value = 0.6
    metronomeGain.connect(master)

    // Los cuatro pulsos de la cuenta atrás, comprimidos igual que en el vídeo.
    new Metronome(ctx, metronomeGain).schedule(T.clickStart + 0.02, 72 * COUNT_IN_RATE, 4)

    for (const ev of audioEvents) {
      const voice = new PianoVoice(ctx, music)
      voice.start(ev.pitch, ev.velocity, ev.on)
      const off = Math.min(duration - 0.06, ev.off)
      ctx.suspend(off).then(() => {
        voice.release()
        ctx.resume()
      })
    }

    const buffer = await ctx.startRendering()
    const left = buffer.getChannelData(0)
    const right = buffer.getChannelData(1)
    let peak = 0
    for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
    const gain = peak > 0 ? Math.min(3, 0.89 / peak) : 1
    const fade = Math.floor(0.35 * sampleRate)

    const bytes = new Uint8Array(44 + left.length * 4)
    const view = new DataView(bytes.buffer)
    const writeText = (offset, text) => [...text].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)))
    writeText(0, 'RIFF')
    view.setUint32(4, 36 + left.length * 4, true)
    writeText(8, 'WAVEfmt ')
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, 2, true)
    view.setUint32(24, sampleRate, true)
    view.setUint32(28, sampleRate * 4, true)
    view.setUint16(32, 4, true)
    view.setUint16(34, 16, true)
    writeText(36, 'data')
    view.setUint32(40, left.length * 4, true)
    for (let i = 0; i < left.length; i++) {
      const tail = Math.min(1, (left.length - i) / fade)
      view.setInt16(44 + i * 4, Math.round(Math.max(-1, Math.min(1, left[i] * gain * tail)) * 32767), true)
      view.setInt16(46 + i * 4, Math.round(Math.max(-1, Math.min(1, right[i] * gain * tail)) * 32767), true)
    }

    let binary = ''
    const chunk = 0x8000
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk))
    }
    return { base64: btoa(binary), events: audioEvents.length, peak }
  }

  window.__promo = { setup, frame, rateAt, renderAudio, info: { fps: FPS, duration: T.end, timeline: T, presses: () => presses } }
})()
