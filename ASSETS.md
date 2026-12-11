# Assets, Quellen und Lizenzen

## Aus dem PinkBro-Fundus (`E:\PinkBro - Alle Daten`)

Nur diese Dateien wurden als Kopie übernommen (Originale unverändert). Sie liegen in `art/` und werden mit `npm run assets` zu Voxel-Rastern (`src/sprites.json`) und dem Favicon umgewandelt.

| Datei im Spiel | Original | Verwendung |
|---|---|---|
| `art/pinkbro.png` | `PinkBro - 600px.png` | PinkBro (Flitzer), Logo, Favicon |
| `art/bucko.png` | `Bucko - 600px.png` | Spielfigur 1 (Bucko) |
| `art/mintzy.png` | `MinTzy - 600px.png` | Spielfigur 2 (MinTzy) |
| `art/blau.png` | `Pinkanimation/Pinkbro_blau.png` | BlueBro (Versteckspieler) |
| `art/gelb.png` | `Pinkanimation/Pinkbro_gelb.png` | GoldBro (Naschkatze) |
| `art/gruen.png` | `Pinkanimation/Pinkbro_gruen.png` | HopBro (Hüpfer) |
| `art/volty.png` | `Bros/VoltyBro_bg.png` | VoltyBro (Blitz) |
| `art/shroomy.png` | `Bros/ShroomyBro_bg.png` | ShroomyBro (Trickser) |
| `art/astro.png` | `Bros/AstroBro_bg.png` | AstroBro (Höhenflieger) |
| `art/frosty.png` | `Bros/FrostyBro_bg.png` | FrostyBro (Eisschild) |

Aussehen und Persönlichkeit orientieren sich außerdem an `echte figuren.png` (PinkBro mit Zylinder, Bucko mit Cowboyhut und Halstuch, MinTzy mit Kappe und Tasche) und am Voxel-Modell in `pinkbro-voxel-dateipaket/` (nicht übernommen).

Nicht übernommen wurden Musik und Sounds aus dem Fundus (z. B. `pb tower defense/*.wav`, `PB the game RPG/PinkBro/music/*.ogg`), weil ihre Herkunft und Lizenz nicht dokumentiert ist. Falls sie frei verwendbar sind, können sie in `src/audio.js` die erzeugten Klänge ersetzen.

## Selbst erzeugt (keine Fremdrechte)

- **Texturen:** prozedural per Canvas in `src/world.js` (Kies, Ziegel, Planken, Fassaden, Streifen, Gitter, Eis, Wolken, Gold).
- **Musik & Soundeffekte:** live per WebAudio in `src/audio.js` (eigene Melodien pro Welt).
- **Level, Deko-Objekte, Effekte:** im Code aus Grundformen gebaut.
- **Schrift:** Systemschriften (Trebuchet MS / Segoe UI / system-ui), keine Webfonts.

## Bibliotheken

| Paket | Lizenz | Quelle |
|---|---|---|
| three.js | MIT | https://github.com/mrdoob/three.js |
| ws | MIT | https://github.com/websockets/ws |
| Vite (nur Build) | MIT | https://github.com/vitejs/vite |
| pngjs (nur Build) | MIT | https://github.com/pngjs/pngjs |

Es wurden keine Assets aus dem Internet eingebunden; daher ist keine zusätzliche Namensnennung nötig.
