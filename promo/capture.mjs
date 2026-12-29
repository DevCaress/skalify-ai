/**
 * Genera el vídeo de demostración de piano-cs.
 *
 *   pnpm video            (desde promo/)
 *
 * Qué hace: levanta la app real (Vite), la abre en Chromium con un reloj
 * virtual, la conduce como lo haría una persona (clics + notas MIDI), captura
 * cada fotograma a 1920×1080 y los une con el audio sintetizado por la propia
 * app (OfflineAudioContext). No modifica el código de la aplicación.
 */
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const outDir = join(here, 'out')
const stillsDir = join(outDir, 'stills')
mkdirSync(stillsDir, { recursive: true })

// La app abre la landing en la raíz; el vídeo necesita la biblioteca, así que
// entra directamente por `#biblioteca`.
const APP_URL = process.env.APP_URL ?? 'http://127.0.0.1:5173/#biblioteca'
const OUTPUT = join(outDir, 'piano-cs-demo.mp4')
const WIDTH = 1280
const HEIGHT = 720
const SCALE = 1.5 // 1280×720 CSS → 1920×1080 reales

// ---- Chromium ---------------------------------------------------------------
function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  const cache = join(homedir(), 'Library/Caches/ms-playwright')
  if (existsSync(cache)) {
    for (const entry of readdirSync(cache).filter((name) => name.startsWith('chromium-')).sort().reverse()) {
      const mac = join(cache, entry, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')
      const macIntel = join(cache, entry, 'chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')
      const linux = join(cache, entry, 'chrome-linux/chrome')
      for (const candidate of [mac, macIntel, linux]) if (existsSync(candidate)) return candidate
    }
  }
  const system = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ]
  return system.find((candidate) => existsSync(candidate)) ?? null
}

const chromePath = findChrome()
if (!chromePath) throw new Error('No encuentro Chromium/Chrome. Define CHROME_PATH con la ruta del ejecutable.')

// ---- Servidor de desarrollo -------------------------------------------------
async function isUp() {
  try {
    const response = await fetch(APP_URL.split('#')[0])
    return response.ok
  } catch {
    return false
  }
}

let devServer = null
if (!(await isUp())) {
  console.log('· Levantando Vite…')
  devServer = spawn('pnpm', ['exec', 'vite', '--host', '127.0.0.1', '--port', '5173', '--strictPort'], {
    cwd: root,
    stdio: 'ignore',
  })
  for (let i = 0; i < 80 && !(await isUp()); i++) await new Promise((r) => setTimeout(r, 250))
  if (!(await isUp())) throw new Error(`La app no responde en ${APP_URL}`)
}

// ---- Navegador --------------------------------------------------------------
const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--force-color-profile=srgb', '--hide-scrollbars'],
})
const context = await browser.newContext({
  viewport: { width: WIDTH, height: HEIGHT },
  deviceScaleFactor: SCALE,
  permissions: ['midi', 'midi-sysex'],
})
const page = await context.newPage()
page.on('pageerror', (error) => console.error('[app]', error.message))
await page.addInitScript(readFileSync(join(here, 'virtual-time.js'), 'utf8'))
await page.goto(APP_URL, { waitUntil: 'load' })
await page.waitForSelector('.library')
await page.evaluate(() => window.__virtualTime.advance(16))
await page.addScriptTag({ content: readFileSync(join(here, 'stage.js'), 'utf8') })
await page.evaluate(() => window.__promo.setup())

const info = await page.evaluate(() => ({
  fps: window.__promo.info.fps,
  duration: window.__promo.info.duration,
  presses: window.__promo.info.presses().length,
  midi: (() => {
    const game = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('game')
    return { status: game.midiStatus, message: game.midiMessage }
  })(),
}))
console.log(`· ${info.duration}s a ${info.fps} fps · ${info.presses} pulsaciones · MIDI: ${info.midi.status} ${info.midi.message}`)

// ---- Audio ------------------------------------------------------------------
const audio = await page.evaluate(() => window.__promo.renderAudio())
const wavPath = join(outDir, 'audio.wav')
writeFileSync(wavPath, Buffer.from(audio.base64, 'base64'))
console.log(`· Audio: ${audio.events} notas, pico ${audio.peak.toFixed(3)}`)

// ---- Vídeo ------------------------------------------------------------------
const frames = Math.round(info.duration * info.fps)
const ffmpeg = spawn(
  'ffmpeg',
  [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(info.fps), '-c:v', 'png', '-i', 'pipe:0',
    '-i', wavPath,
    '-map', '0:v', '-map', '1:a',
    '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-profile:v', 'high',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:a', 'aac', '-b:a', '192k',
    '-t', String(info.duration),
    '-movflags', '+faststart',
    OUTPUT,
  ],
  { stdio: ['pipe', 'inherit', 'inherit'] },
)
const ffmpegDone = once(ffmpeg, 'close')

const client = await context.newCDPSession(page)
const stills = new Map([
  [0.9, '01-inicio'],
  [2.0, '02-biblioteca'],
  [3.1, '03-cuenta-atras'],
  [5.0, '04-aciertos'],
  [6.6, '05-fallo'],
  [8.2, '06-recupera'],
  [10.2, '07-cierre'],
])
const pendingStills = new Map([...stills].map(([t, name]) => [Math.round(t * info.fps), name]))

const state = () =>
  page.evaluate(() => {
    const game = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('game')
    return { view: document.querySelector('main') ? 'game' : 'library', game: game.gameState, hits: game.score.hits, misses: game.score.misses }
  })

const started = Date.now()
for (let frame = 0; frame < frames; frame++) {
  const t = frame / info.fps
  const actions = await page.evaluate((time) => window.__promo.frame(time), t)
  for (const action of actions) {
    if (action.type === 'move') await page.mouse.move(action.x, action.y)
    if (action.type === 'click') {
      await page.mouse.click(action.x, action.y)
      const now = await state()
      if (t < 2) {
        if (now.view !== 'library' || !(await page.$('.items .item'))) throw new Error('El clic en «Canciones» no abrió la lista')
      } else if (t < 2.5) {
        if (now.view !== 'game') throw new Error('El clic en la pieza no abrió el juego')
      } else if (now.game !== 'countingIn') {
        throw new Error(`El clic en «Empezar» no arrancó la partida (estado: ${now.game})`)
      }
    }
  }
  await page.evaluate((ms) => window.__virtualTime.advance(ms), (1000 / info.fps) * (await page.evaluate((time) => window.__promo.rateAt(time), t)))

  // Sin `clip`, la captura sale en píxeles CSS (1280×720); con scale se obtiene
  // la resolución real del vídeo (1920×1080).
  const { data } = await client.send('Page.captureScreenshot', {
    format: 'png',
    optimizeForSpeed: true,
    clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT, scale: SCALE },
  })
  const buffer = Buffer.from(data, 'base64')
  if (!ffmpeg.stdin.write(buffer)) await once(ffmpeg.stdin, 'drain')
  if (pendingStills.has(frame)) writeFileSync(join(stillsDir, `${pendingStills.get(frame)}.png`), buffer)

  if (frame % 120 === 0) console.log(`  fotograma ${frame}/${frames}`)
}

const end = await state()
ffmpeg.stdin.end()
const [code] = await ffmpegDone
await browser.close()
devServer?.kill()

if (code !== 0) throw new Error(`ffmpeg terminó con código ${code}`)
console.log(`· Partida: ${end.hits} aciertos, ${end.misses} fallos`)
console.log(`✓ ${OUTPUT} (${((Date.now() - started) / 1000).toFixed(1)}s)`)
