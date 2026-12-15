# piano-cs

App web para aprender a tocar el piano: las notas de la pieza caen hacia la línea de
golpeo y **el juego no avanza hasta que tocas la tecla correcta**.

- ✅ Nota correcta → se pinta en **verde** y el juego **avanza**.
- ❌ Nota incorrecta → se pinta en **rojo** y el juego **sigue esperando** (no avanza).
- 🎹 Detecta el piano por **MIDI** (Web MIDI en Chrome/Edge o puente local para
  Safari/Firefox/iPad).
- 🎼 Primera pieza: **Für Elise** (Beethoven, WoO 59), dominio público.

## Puesta en marcha

```bash
pnpm install
pnpm dev          # http://localhost:5173
```

Para jugar con un piano real por MIDI en **Safari o Firefox** (o en un iPad), levanta
además el puente local en otra terminal:

```bash
pnpm bridge       # servidor WebSocket en ws://localhost:8080/midi
```

En la app, panel **MIDI → Fuente**, elige:

| Fuente | Cuándo usarla |
|---|---|
| Web MIDI (Chrome/Edge) | Chrome, Edge u Opera: el navegador habla directamente con el piano. |
| Puente local | Safari, Firefox o iPad: el proceso Node lee el puerto MIDI del sistema. |
| Simulado | Sin piano: reproduce la partitura con un jitter humano para probar el motor. |

## Comandos

| Comando | Qué hace |
|---|---|
| `pnpm dev` | Servidor de desarrollo de Vite. |
| `pnpm build` | Compila a `dist/`. |
| `pnpm preview` | Sirve la compilación. |
| `pnpm typecheck` | `vue-tsc` (app) + `tsc` (puente y scripts). |
| `pnpm test` | Vitest. |
| `pnpm bridge` | Puente MIDI local (WebSocket). |
| `pnpm chart:fetch` | Descarga el MIDI original y verifica su sha256. |
| `pnpm chart:build` | Regenera `src/songs/data/fur-elise.json` desde el MIDI. |
| `pnpm chart:verify` | Revalida el chart contra el MIDI. |

## Cómo se juega

1. Conecta el piano por USB y elige la fuente MIDI en el panel.
2. Pulsa **Empezar**: suenan cuatro pulsos de metrónomo y empieza la pieza.
3. Toca la tecla que indica el HUD (**TOCA**) y la teclado en pantalla.
   - Si aciertas, la nota se pone verde y el juego continúa.
   - Si fallas, la nota se pone roja y el juego **espera**: vuelve a intentarlo.
4. El juego va marcando precisión, racha y estrellas; el progreso se guarda en el
   navegador.

El reproductor **se congela** en la nota pendiente hasta que la tocas, así que puedes
ir a tu ritmo sin que la nota se salga de la pantalla.

### Ajustes útiles

- **Ajuste de latencia**: si tocas antes o después de tiempo, ajústalo hasta que la
  nota llegue justo a la línea de golpeo.
- **Calibración**: mide el desfase real golpeando al ritmo del metrónomo.
- **Adelanto de la nota siguiente**: permite tocar la siguiente antes de tiempo (0 = no).
- **Tolerancia de octava**: acepta el mismo tono en otra octava.
- **Avanza tras**: por defecto **nunca** (espera indefinida); puedes poner un límite
  para practicar en modo "no bloqueante".

## Estructura

```
src/
├── engine/    reloj, matching, sesión de juego, chart, almacenamiento
├── midi/      Web MIDI, puente WebSocket y fuente simulada
├── audio/     motor de audio, piano FM, metrónomo, calibración
├── render/    piano roll en Canvas 2D
├── stores/    estado de Pinia (juego y ajustes)
├── components/ HUD, teclado en pantalla, paneles
└── songs/data/fur-elise.json   chart generado (versionado)
shared/protocol.ts              protocolo del puente
bridge/src/                     servidor MIDI local
scripts/                        descarga y conversión del MIDI
```

## La partitura

**Für Elise** procede del [Mutopia Project](https://www.mutopiaproject.org/) (edición
Breitkopf & Härtel, 1888), **dominio público**. El MIDI original se descarga con
`pnpm chart:fetch` (se verifica su sha256) y `pnpm chart:build` lo convierte al
formato de chart de la app. El JSON generado se versiona, así que ni la app ni el
build dependen de la red.

Datos verificados del original: 3/8, ♩ = 72, 905 notas (517 derecha, 388 izquierda),
2:10 de duración. Secciones: `A` apertura (La menor) · `B` episodio (Do mayor) ·
`A2` retorno del tema · `C` final (Fa mayor) · `A3` tema final.
# skalify-ai
