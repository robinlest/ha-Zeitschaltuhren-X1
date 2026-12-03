# Gira Zeitschaltuhr für Home Assistant

Zeitschaltuhren im Stil der Gira Smart Home App (Gira X1) für Home Assistant.
Die Zeitpläne werden in der [Scheduler-Integration](https://github.com/nielsfaber/scheduler-component) gespeichert.

## Inhalt

| Pfad | Beschreibung |
|---|---|
| `www/gira-zeitschaltuhr/gira-zeitschaltuhr-card.js` | Lovelace-Karte (v1.4.1): `custom:gira-zeitschaltuhr-tile` und `custom:gira-zeitschaltuhr-card` |
| `scripts/gira_zeitschaltuhr_zufall.yaml` | Skript `script.gira_zeitschaltuhr_zufall` für Zufallsschaltung (±15 min) |
| `helpers/daemmerung.yaml` | Helfer für den Helligkeits-Auslöser (`input_number.dammerungsschwelle`, `binary_sensor.dammerung`) |

Die Zeitpläne selbst sind nicht Teil dieses Repos: Sie werden ausschließlich in Home Assistant
(Scheduler-Integration) gespeichert.

## Voraussetzungen

- Scheduler-Integration (HACS: *Scheduler component*)
- Helligkeitssensor `sensor.wetterstation_aussenhelligkeit` (für Modus „dunkel“/„hell“)

## Installation

1. `gira-zeitschaltuhr-card.js` nach `<config>/www/gira-zeitschaltuhr/` kopieren.
2. Als Dashboard-Ressource eintragen (Einstellungen → Dashboards → ⋮ → Ressourcen):
   `/local/gira-zeitschaltuhr/gira-zeitschaltuhr-card.js?v=1.4.1` (Typ: JavaScript-Modul).
3. Skript aus `scripts/gira_zeitschaltuhr_zufall.yaml` anlegen (Skript-ID `gira_zeitschaltuhr_zufall`).
4. Helfer aus `helpers/daemmerung.yaml` in der Oberfläche anlegen.

## Verwendung

Die Bilder zeigen die Karte mit Beispielgeräten.

### Kachel mit Uhr-Symbol

Jede Gerätekachel bekommt oben rechts ein Uhr-Symbol. Grün heißt: Für dieses Gerät ist mindestens eine Schaltzeit aktiv. Ein Klick darauf öffnet die Zeitschaltuhren des Geräts als Popup.

![Kacheln mit Uhr-Symbol](docs/bilder/kacheln.png)

### Geräteliste

Übersicht aller Geräte mit Anzahl der Schaltzeiten, inaktiven Schaltzeiten und der nächsten Schaltung.

<img src="docs/bilder/geraeteliste.png" alt="Geräteliste" width="420">

### Schaltzeiten eines Geräts

Alle Schaltzeiten eines Geräts, sortiert nach Uhrzeit. Jede lässt sich einzeln ein- und ausschalten, „alles aktiv“ schaltet alle auf einmal. Das Symbol zeigt die Art des Auslösers: feste Uhrzeit, Sonnenaufgang/-untergang oder Helligkeit.

<img src="docs/bilder/schaltzeiten-rollade.png" alt="Schaltzeiten einer Rollade" width="420"> <img src="docs/bilder/schaltzeiten-licht.png" alt="Schaltzeiten eines Lichts" width="420">

### Schaltzeit einrichten

Wochentage antippen, Auslöser wählen und die Zeit mit dem Zeitrad einstellen. Darunter wird die Aktion gewählt, z. B. auffahren, zufahren oder eine Behanghöhe; bei Lichtern ein, aus oder eine Helligkeit. Mit „Zufall ±15 min“ schaltet das Gerät jeden Tag zu einer leicht anderen Zeit (Anwesenheitssimulation). Unter „Verknüpfung“ lassen sich weitere Geräte mitschalten.

| Uhrzeit | Sonnenuntergang mit Versatz | Helligkeit |
|---|---|---|
| ![Editor Uhrzeit](docs/bilder/editor-uhrzeit.png) | ![Editor Sonnenuntergang](docs/bilder/editor-sonnenuntergang.png) | ![Editor Helligkeit](docs/bilder/editor-helligkeit.png) |

- **Uhrzeit:** schaltet zur eingestellten Zeit.
- **Sonnenaufgang / Sonnenuntergang:** schaltet vor oder nach dem Sonnenstand; die Karte zeigt die heutige Schaltzeit an.
- **Helligkeit:** schaltet, sobald es dunkel bzw. hell wird (Dämmerungsschwelle), frühestens ab der eingestellten Uhrzeit.
