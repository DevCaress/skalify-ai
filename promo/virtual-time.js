/**
 * Reloj virtual para capturar la app fotograma a fotograma.
 *
 * Sustituye performance.now, requestAnimationFrame y setTimeout por versiones
 * controladas desde Node: así cada fotograma del vídeo avanza exactamente
 * 1/fps de tiempo de juego, sin depender de la velocidad real del navegador.
 */
;(() => {
  let now = 0
  let rafId = 0
  let timerId = 0
  const rafQueue = []
  const timers = new Map()
  const realDateNow = Date.now.bind(Date)
  const baseDate = realDateNow()

  performance.now = () => now
  Date.now = () => baseDate + now

  window.requestAnimationFrame = (cb) => {
    const id = ++rafId
    rafQueue.push({ id, cb })
    return id
  }
  window.cancelAnimationFrame = (id) => {
    const index = rafQueue.findIndex((entry) => entry.id === id)
    if (index >= 0) rafQueue.splice(index, 1)
  }

  window.setTimeout = (fn, delay = 0, ...args) => {
    const id = ++timerId
    timers.set(id, { at: now + Math.max(0, Number(delay) || 0), fn, args })
    return id
  }
  window.clearTimeout = (id) => {
    timers.delete(id)
  }
  window.setInterval = (fn, delay = 0, ...args) => {
    const id = ++timerId
    const every = Math.max(1, Number(delay) || 0)
    const tick = () => {
      timers.set(id, { at: now + every, fn: tick, args: [] })
      fn(...args)
    }
    timers.set(id, { at: now + every, fn: tick, args: [] })
    return id
  }
  window.clearInterval = (id) => {
    timers.delete(id)
  }

  window.__virtualTime = {
    get now() {
      return now
    },
    /** Avanza el reloj `ms` milisegundos: dispara los temporizadores y un fotograma. */
    advance(ms) {
      const target = now + ms
      for (;;) {
        let nextId = null
        let next = null
        for (const [id, timer] of timers) {
          if (timer.at <= target && (!next || timer.at < next.at)) {
            next = timer
            nextId = id
          }
        }
        if (!next) break
        timers.delete(nextId)
        now = Math.max(now, next.at)
        try {
          next.fn(...next.args)
        } catch (error) {
          console.error('[virtual-time] timer', error)
        }
      }
      now = target
      const callbacks = rafQueue.splice(0)
      for (const entry of callbacks) {
        try {
          entry.cb(now)
        } catch (error) {
          console.error('[virtual-time] rAF', error)
        }
      }
      return now
    },
  }
})()
