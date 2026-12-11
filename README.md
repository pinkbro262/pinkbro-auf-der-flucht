# PinkBro: Auf der Flucht

Ein 3D-Koop-Plattformspiel für zwei Personen im Browser. Die PinkBros sind ausgebüxt – jagt sie gemeinsam durch **20 Level in fünf Welten** mit Fangnetz, Scanner, Köder und Greifhaken.

- **Spielen:** https://GITHUB_USER.github.io/pinkbro-auf-der-flucht/
- **Koop-Server:** läuft separat (Render, WebSocket über WSS)

## So spielt ihr zu zweit

1. Eine Person öffnet das Spiel und klickt **Raum erstellen**.
2. In der Lobby **Einladungslink kopieren** und verschicken – oder den 5-stelligen **Raumcode** durchgeben.
3. Die zweite Person öffnet den Link im eigenen Browser (anderes Gerät) und klickt **Jetzt beitreten**.
4. Level wählen, **Los geht's!** – beide spielen gleichzeitig in derselben Welt, jede Person mit eigener Kamera.

Bricht die Verbindung ab, versucht das Spiel automatisch neu zu verbinden. Der Platz bleibt 10 Minuten reserviert; nach einem Neuladen der Seite erscheint im Titelbild **Wieder einsteigen**. Levelabschlüsse und Freischaltungen werden für beide Spieler gespeichert (im Raum und im Browser jeder Person).

**Allein üben** startet das Spiel ohne Server direkt im Browser.

## Steuerung

| Taste | Aktion |
|---|---|
| WASD | laufen (Shift: sprinten) |
| Maus / Pfeiltasten | Kamera · Mausrad: Zoom |
| Leertaste | springen (halten = höher) |
| Linksklick | Gadget einsetzen · Rechtsklick: immer Netz |
| 1 2 3 4 | Fangnetz · Scanner · Köder · Greifhaken |
| E | Hebel, Doppelschalter, Versteck durchsuchen |
| F | Scheuchen (nur Treiber) |
| Q / Mausrad-Klick | Ping für das Team |
| T | Rollen tauschen |
| Tab | Hilfe · Esc: Menü |

## Koop-Mechaniken

- **Rollen:** Der **Treiber** scheucht PinkBros mit F aus Verstecken und treibt sie vor sich her, der **Fänger** hat mehr Netzreichweite und lädt schneller nach. Mit **T** tauscht ihr jederzeit.
- **Doppelschalter** müssen fast gleichzeitig gedrückt werden, **Druckplatten** halten Tore nur offen, solange jemand darauf steht, **Hebel** öffnen Wege auf Zeit.
- **Ping (Q)** markiert Orte oder PinkBros für beide – mit Entfernung und Randpfeil.
- Greifen beide gleichzeitig nach demselben PinkBro, entscheidet der Server: **der Fang zählt genau einmal**.

## PinkBro-Varianten

| Variante | Verhalten | So klappt's |
|---|---|---|
| PinkBro – Flitzer | flieht geradeaus vom Nächsten weg | zu zweit einkreisen |
| GoldBro – Naschkatze | sehr schnell | Köder werfen, beim Naschen zugreifen |
| BlueBro – Versteckspieler | wechselt Verstecke | Scanner, Treiber scheucht, Fänger wartet |
| VoltyBro – Blitz | kurze Sprints | zugreifen, wenn er auflädt |
| ShroomyBro – Trickser | erschafft Sporen-Kopien | Scanner zeigt den echten |
| FrostyBro – Eisschild | blockt von vorn | einer lenkt ab, einer greift von hinten |
| AstroBro – Höhenflieger | springt auf hohe Posten | Greifhaken oder Köder |
| HopBro – Hüpfer | springt über Lücken | Landeplatz abschneiden |

## Welten

1. **Rooftops** – Dächer über der Pinkstadt (Tutorial, Scanner, Köder, Greifhaken)
2. **Strandpromenade** – Stege, Flöße, Leuchtturm
3. **Geisterjahrmarkt** – Zelte, Riesenrad, Spiegelkabinett, Achterbahn
4. **Neonfabrik** – Fließbänder, Pressen, Kühlhalle, Reaktorkern
5. **Wolkenstation** – Ballonfähren, Wetterturm, Windkanal, Gipfel-Finale

## Technik

- **three.js** (WebGL) + **Vite** für den Client, **Node.js + ws** für den Koop-Server.
- `shared/` enthält Level, Physik, PinkBro-KI und Raumlogik – derselbe Code läuft auf dem Server und im Übungsmodus im Browser.
- Der Server ist autoritativ für PinkBros, Fänge, Schalter und Levelabschluss (20 Ticks/s); Spielerbewegung wird von den Clients gemeldet und interpoliert.
- Die Figuren werden beim Build-Schritt `npm run assets` aus den PinkBro-Pixelgrafiken in `art/` zu Voxel-Rastern umgewandelt.

```bash
npm install
npm run server   # Koop-Server auf ws://localhost:8787
npm run dev      # Spiel auf http://localhost:5173
npm run check    # alle 20 Level prüfen
node scripts/sim-test.mjs                 # Verhalten der Varianten & Gadgets
node scripts/ws-smoke.mjs [wss://server]  # Zwei-Spieler-Test gegen einen Server
```

### Veröffentlichung

- **GitHub Pages:** `.github/workflows/pages.yml` baut bei jedem Push auf `main` und veröffentlicht `dist/`. Die Server-Adresse kommt aus der Repository-Variable `SERVER_URL` (Standard: `wss://pinkbro-flucht.onrender.com`).
- **Koop-Server:** `render.yaml` (Render Blueprint, kostenloser Plan). Der kostenlose Server schläft nach 15 Minuten ohne Besuch und braucht dann bis zu einer Minute zum Aufwachen – das Spiel zeigt das an.
- Zum Testen kann jede Server-Adresse per `?server=wss://…` an die Spiel-URL gehängt werden.

## Lizenz

Code: MIT (siehe `LICENSE`). Die Figuren PinkBro, Bucko, MinTzy und alle Bro-Varianten sowie die Grafiken in `art/` gehören dem PinkBro-Projekt und sind von der MIT-Lizenz ausgenommen. Details zu allen Assets: [ASSETS.md](ASSETS.md).
