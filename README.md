# Gira Zeitschaltuhr für Home Assistant

Zeitschaltuhren im Stil der Gira Smart Home App (Gira X1) für Home Assistant.
Die Zeitpläne werden in der [Scheduler-Integration](https://github.com/nielsfaber/scheduler-component) gespeichert.

## Inhalt

| Pfad | Beschreibung |
|---|---|
| `www/gira-zeitschaltuhr/gira-zeitschaltuhr-card.js` | Lovelace-Karte (v1.4.0): `custom:gira-zeitschaltuhr-tile` und `custom:gira-zeitschaltuhr-card` |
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
   `/local/gira-zeitschaltuhr/gira-zeitschaltuhr-card.js?v=1.4.0` (Typ: JavaScript-Modul).
3. Skript aus `scripts/gira_zeitschaltuhr_zufall.yaml` anlegen (Skript-ID `gira_zeitschaltuhr_zufall`).
4. Helfer aus `helpers/daemmerung.yaml` in der Oberfläche anlegen.

## Verwendung

Kachel mit Uhr-Symbol pro Gerät (öffnet die Zeitschaltuhren als Popup):

```yaml
type: custom:gira-zeitschaltuhr-tile
entity: cover.rollade_wohnzimmer
card:                      # optional, beliebige Karte; Standard: tile
  type: tile
  entity: cover.rollade_wohnzimmer
  features: [{type: cover-open-close}]
```

Geräteliste:

```yaml
type: custom:gira-zeitschaltuhr-card
title: Zeitschaltuhren
entities:
  - cover.a
  - entity: light.b
    name: Esstisch
```
