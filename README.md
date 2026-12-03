# Gira Zeitschaltuhr für Home Assistant – Variante OHNE Helligkeit

> **Variante: ohne Helligkeitssensor** (Branch `ohne-helligkeit`)
> Diese Variante schaltet nach Uhrzeit, Sonnenaufgang und Sonnenuntergang.
> Einen Helligkeitssensor braucht es nicht, den Auslöser „Helligkeit“ gibt es hier nicht.
> Mit Außenhelligkeitssensor lässt sich zusätzlich bei Dämmerung schalten: dafür ist die Variante im Branch
> [`mit-helligkeit`](../../tree/mit-helligkeit) gedacht.

| Branch | Auslöser | Helligkeitssensor |
|---|---|---|
| [`mit-helligkeit`](../../tree/mit-helligkeit) | Uhrzeit, Sonnenaufgang, Sonnenuntergang, Helligkeit | erforderlich |
| **`ohne-helligkeit`** (dieser) | Uhrzeit, Sonnenaufgang, Sonnenuntergang | **nicht nötig** |

Zeitschaltuhren im Stil der Gira Smart Home App (Gira X1) für Home Assistant.
Die Zeitpläne werden in der [Scheduler-Integration](https://github.com/nielsfaber/scheduler-component) gespeichert.

## Inhalt

| Pfad | Beschreibung |
|---|---|
| `www/gira-zeitschaltuhr/gira-zeitschaltuhr-card.js` | Frontend-Erweiterung (v1.5.0): Uhr-Symbol im Gerätedialog und Zeitschaltuhr-Popup |
| `scripts/gira_zeitschaltuhr_zufall.yaml` | Skript `script.gira_zeitschaltuhr_zufall` für Zufallsschaltung (±15 min) |

Die Zeitpläne selbst sind nicht Teil dieses Repos: Sie werden ausschließlich in Home Assistant
(Scheduler-Integration) gespeichert.

## Voraussetzungen

- Scheduler-Integration (HACS: *Scheduler component*)
- Kein Helligkeitssensor nötig

## Installation

1. `gira-zeitschaltuhr-card.js` nach `<config>/www/gira-zeitschaltuhr/` kopieren.
2. Als Dashboard-Ressource eintragen (Einstellungen → Dashboards → ⋮ → Ressourcen):
   `/local/gira-zeitschaltuhr/gira-zeitschaltuhr-card.js?v=1.5.0` (Typ: JavaScript-Modul).
3. Skript aus `scripts/gira_zeitschaltuhr_zufall.yaml` anlegen (Skript-ID `gira_zeitschaltuhr_zufall`).

### Ohne Helligkeitssensor

Die Karte bietet den Auslöser „Helligkeit“ nur an, wenn der Helfer `binary_sensor.dammerung`
existiert. In dieser Variante wird er nicht angelegt, daher stehen Uhrzeit, Sonnenaufgang und
Sonnenuntergang zur Auswahl.

Gibt es den Helfer aus einer früheren Installation noch, blendet `&helligkeit=aus` an der
Ressourcen-URL den Auslöser trotzdem aus:
`/local/gira-zeitschaltuhr/gira-zeitschaltuhr-card.js?v=1.5.0&helligkeit=aus`

## Verwendung

Die Bilder zeigen die Variante **ohne Helligkeit** mit Beispielgeräten: Der Auslöser hat drei Optionen
(Uhrzeit, Sonnenaufgang, Sonnenuntergang).

### Uhr-Symbol im Gerätedialog

Im Gerätedialog von Home Assistant erscheint unten rechts ein Uhr-Symbol, bei Lichtern, Rolladen, Schaltern, Ventilen, Heizungen, Lüftern und Mediaplayern. Grün heißt: Für dieses Gerät ist mindestens eine Schaltzeit aktiv. Ein Tipp darauf öffnet die Zeitschaltuhren des Geräts.

<img src="docs/bilder/geraetedialog.png" alt="Gerätedialog mit Uhr-Symbol" width="420">

### Zeitschaltuhren eines Geräts

Alle Schaltzeiten des Geräts, sortiert nach Uhrzeit. Jede lässt sich einzeln ein- und ausschalten, „alles aktiv“ schaltet alle auf einmal. Das Symbol zeigt die Art des Auslösers: feste Uhrzeit oder Sonnenaufgang/-untergang. Mit „+“ kommt eine neue Schaltzeit dazu, mit „bearbeiten“ lassen sich Schaltzeiten löschen.

<img src="docs/bilder/zeitschaltuhren-rollade.png" alt="Zeitschaltuhren einer Rollade" width="420"> <img src="docs/bilder/zeitschaltuhren-licht.png" alt="Zeitschaltuhren eines Lichts" width="420">

### Schaltzeit einrichten

Wochentage antippen, Auslöser wählen und die Zeit mit dem Zeitrad einstellen. Darunter wird die Aktion gewählt, z. B. auffahren, zufahren oder eine Behanghöhe; bei Lichtern ein, aus oder eine Helligkeit. Mit „Zufall ±15 min“ schaltet das Gerät jeden Tag zu einer leicht anderen Zeit (Anwesenheitssimulation). Unter „Verknüpfung“ lassen sich weitere Geräte mitschalten.

| Uhrzeit | Sonnenuntergang mit Versatz |
|---|---|
| ![Editor Uhrzeit](docs/bilder/editor-uhrzeit.png) | ![Editor Sonnenuntergang](docs/bilder/editor-sonnenuntergang.png) |

- **Uhrzeit:** schaltet zur eingestellten Zeit.
- **Sonnenaufgang / Sonnenuntergang:** schaltet vor oder nach dem Sonnenstand; die heutige Schaltzeit wird angezeigt.
