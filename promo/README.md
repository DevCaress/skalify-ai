# Vídeo de demostración

`out/piano-cs-demo.mp4` — 10,4 s · 1920×1080 · 60 fps · H.264 + AAC.

## Cómo se genera

```bash
cd promo
pnpm install
pnpm video        # out/piano-cs-demo.mp4 + out/stills/*.png
```

Necesita `ffmpeg` en el PATH y Chromium o Chrome (si no encuentra uno, define
`CHROME_PATH`). Si la app no está levantada en `http://127.0.0.1:5173`, el
script arranca Vite por su cuenta.

El script **no modifica la app**: la abre en Chromium con un reloj virtual
(`virtual-time.js`), la maneja como una persona —clics en la biblioteca y notas
MIDI inyectadas en el store— y captura cada fotograma. La banda sonora se
sintetiza con el mismo piano de la app (`src/audio/piano.ts`) sobre un
`OfflineAudioContext`, así que cada nota suena en el instante exacto del vídeo.

## Guion

| Tiempo | Qué se ve |
|---|---|
| 0,0–1,4 s | Portada: logo, nombre y lema. |
| 1,4–2,2 s | Biblioteca: se elige «Canciones» → «Für Elise». |
| 2,2–3,5 s | Vista del juego, clic en «Empezar» y cuenta atrás (comprimida ×4). |
| 3,5–6,2 s | Las notas caen y se aciertan: verde, racha en aumento. |
| 6,2–7,8 s | Dos notas equivocadas: rojo, el juego se queda esperando. |
| 7,8–8,9 s | Se toca la correcta y la pieza continúa. |
| 8,9–10,4 s | Cierre: logo, lema y tres etiquetas. |

Los tiempos, los rótulos, la cámara y el guion de pulsaciones están en
`stage.js` (objeto `T`, `CAPTIONS`, `CAMERA` y `buildPresses`).

## Una diferencia con la app

Solo durante la captura se inyecta un CSS que tiñe la tecla pulsada de verde o
rojo según el resultado; en la app la tecla pulsada se muestra en gris.
