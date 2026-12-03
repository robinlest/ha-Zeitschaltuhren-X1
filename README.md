# Gira Zeitschaltuhr für Home Assistant

Zeitschaltuhren im Stil der Gira Smart Home App (Gira X1) für Home Assistant.
Die Zeitpläne werden in der [Scheduler-Integration](https://github.com/nielsfaber/scheduler-component) gespeichert.

## Inhalt

| Pfad | Beschreibung |
|---|---|
| `www/gira-zeitschaltuhr/gira-zeitschaltuhr-card.js` | Frontend-Erweiterung (v1.5.0): Uhr-Symbol im Gerätedialog und Zeitschaltuhr-Popup |
| `scripts/gira_zeitschaltuhr_zufall.yaml` | Skript `script.gira_zeitschaltuhr_zufall` für Zufallsschaltung (±15 min) |
| `helpers/daemmerung.yaml` | Helfer für den Helligkeits-Auslöser (`input_number.dammerungsschwelle`, `binary_sensor.dammerung`), optional |

Die Zeitpläne selbst sind nicht Teil dieses Repos: Sie werden ausschließlich in Home Assistant
(Scheduler-Integration) gespeichert.

## Voraussetzungen

- Scheduler-Integration (HACS: *Scheduler component*)
- Optional: Helligkeitssensor `sensor.wetterstation_aussenhelligkeit` (für den Auslöser „Helligkeit“, siehe [Ohne Helligkeitssensor](#ohne-helligkeitssensor))

## Installation

1. `gira-zeitschaltuhr-card.js` nach `<config>/www/gira-zeitschaltuhr/` kopieren.
2. Als Dashboard-Ressource eintragen (Einstellungen → Dashboards → ⋮ → Ressourcen):
   `/local/gira-zeitschaltuhr/gira-zeitschaltuhr-card.js?v=1.5.0` (Typ: JavaScript-Modul).
3. Skript aus `scripts/gira_zeitschaltuhr_zufall.yaml` anlegen (Skript-ID `gira_zeitschaltuhr_zufall`).
4. Optional: Helfer aus `helpers/daemmerung.yaml` in der Oberfläche anlegen (nur für den Auslöser „Helligkeit“).

### Ohne Helligkeitssensor

Die Zeitschaltuhr funktioniert auch ohne Helligkeitssensor. Den Auslöser „Helligkeit“ bietet sie
nur an, wenn der Helfer `binary_sensor.dammerung` existiert. Fehlt er, stehen Uhrzeit,
Sonnenaufgang und Sonnenuntergang zur Auswahl, und Schritt 4 entfällt.

Wer den Auslöser trotz vorhandenem Helfer ausblenden will, hängt `&helligkeit=aus` an die
Ressourcen-URL an:
`/local/gira-zeitschaltuhr/gira-zeitschaltuhr-card.js?v=1.5.0&helligkeit=aus`

Bestehende Schaltzeiten mit Helligkeits-Auslöser werden weiter angezeigt und lassen sich bearbeiten.

## Verwendung

Die Bilder zeigen die Funktion mit Beispielgeräten.

### Uhr-Symbol im Gerätedialog

Im Gerätedialog von Home Assistant erscheint unten rechts ein Uhr-Symbol, bei Lichtern, Rolladen, Schaltern, Ventilen, Heizungen, Lüftern und Mediaplayern. Grün heißt: Für dieses Gerät ist mindestens eine Schaltzeit aktiv. Ein Tipp darauf öffnet die Zeitschaltuhren des Geräts.

<img src="docs/bilder/geraetedialog.png" alt="Gerätedialog mit Uhr-Symbol" width="420">

### Zeitschaltuhren eines Geräts

Alle Schaltzeiten des Geräts, sortiert nach Uhrzeit. Jede lässt sich einzeln ein- und ausschalten, „alles aktiv“ schaltet alle auf einmal. Das Symbol zeigt die Art des Auslösers: feste Uhrzeit, Sonnenaufgang/-untergang oder Helligkeit. Mit „+“ kommt eine neue Schaltzeit dazu, mit „bearbeiten“ lassen sich Schaltzeiten löschen.

<img src="docs/bilder/zeitschaltuhren-rollade.png" alt="Zeitschaltuhren einer Rollade" width="420"> <img src="docs/bilder/zeitschaltuhren-licht.png" alt="Zeitschaltuhren eines Lichts" width="420">

### Schaltzeit einrichten

Wochentage antippen, Auslöser wählen und die Zeit mit dem Zeitrad einstellen. Darunter wird die Aktion gewählt, z. B. auffahren, zufahren oder eine Behanghöhe; bei Lichtern ein, aus oder eine Helligkeit. Mit „Zufall ±15 min“ schaltet das Gerät jeden Tag zu einer leicht anderen Zeit (Anwesenheitssimulation). Unter „Verknüpfung“ lassen sich weitere Geräte mitschalten.

| Uhrzeit | Sonnenuntergang mit Versatz | Helligkeit |
|---|---|---|
| ![Editor Uhrzeit](docs/bilder/editor-uhrzeit.png) | ![Editor Sonnenuntergang](docs/bilder/editor-sonnenuntergang.png) | ![Editor Helligkeit](docs/bilder/editor-helligkeit.png) |

- **Uhrzeit:** schaltet zur eingestellten Zeit.
- **Sonnenaufgang / Sonnenuntergang:** schaltet vor oder nach dem Sonnenstand; die heutige Schaltzeit wird angezeigt.
- **Helligkeit** (nur mit Helligkeitssensor): schaltet, sobald es dunkel bzw. hell wird (Dämmerungsschwelle), frühestens ab der eingestellten Uhrzeit.
