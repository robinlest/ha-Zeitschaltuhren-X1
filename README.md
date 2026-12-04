# Gira Zeitschaltuhr für Home Assistant

Zeitschaltuhren im Stil der Gira Smart Home App (Gira X1) als Integration für Home Assistant.
Im Gerätedialog von Lichtern, Rollläden, Schaltern usw. erscheint ein Uhr-Symbol. Darüber legst du
Schaltzeiten an: nach Uhrzeit, Sonnenaufgang, Sonnenuntergang oder Helligkeit, auf Wunsch mit Zufall.

Die Zeitpläne speichert die [Scheduler-Integration](https://github.com/nielsfaber/scheduler-component).
Diese Integration liefert die Oberfläche, die Einstellungen, einen Dämmerungssensor und die Zufallsschaltung.

## Voraussetzungen

- Home Assistant 2025.1 oder neuer
- [Scheduler-Integration](https://github.com/nielsfaber/scheduler-component) („Scheduler component“, im Marketplace bzw. in HACS)
- Optional: ein Sensor für die Außenhelligkeit in lx, wenn du bei Dämmerung schalten willst

## Installation

### Über den Marketplace (Home Assistant 2026.11 und neuer)

1. **Einstellungen → Marketplace** öffnen.
2. Oben rechts **⋮ → Aus Link hinzufügen** („Add from link“) wählen und
   `https://github.com/robinlest/ha-Zeitschaltuhren-X1` eintragen, Typ **Integration**.
   Dafür muss im Marketplace ein GitHub-Konto verbunden sein.
3. „Gira Zeitschaltuhr“ installieren und Home Assistant neu starten.

### Über HACS (Home Assistant 2026.10 und älter)

1. **HACS → ⋮ → Benutzerdefinierte Repositories**.
2. `https://github.com/robinlest/ha-Zeitschaltuhren-X1` eintragen, Typ **Integration**.
3. „Gira Zeitschaltuhr“ installieren und Home Assistant neu starten.

### Von Hand

Den Ordner `custom_components/gira_zeitschaltuhr` nach `<config>/custom_components/` kopieren und
Home Assistant neu starten.

## Einrichtung

**Einstellungen → Geräte & Dienste → Integration hinzufügen → „Gira Zeitschaltuhr“.**

Die Karte wird von der Integration automatisch geladen. Eine Dashboard-Ressource braucht es nicht.
Nach dem Einrichten einmal die Seite neu laden (in der App: **Einstellungen → Frontend-Cache zurücksetzen**).

### Optionen

Die Einstellungen lassen sich jederzeit unter **Geräte & Dienste → Gira Zeitschaltuhr → Konfigurieren**
ändern. Ein Neustart ist dafür nicht nötig.

<img src="docs/bilder/optionen.png" alt="Options-Dialog der Integration" width="420">

| Option | Bedeutung |
|---|---|
| Auslöser Helligkeit anbieten | Bietet in der Karte den Auslöser „Helligkeit“ an und legt den Sensor „Dämmerung“ an. Aus: nur Uhrzeit, Sonnenaufgang und Sonnenuntergang. |
| Helligkeitssensor | Sensor mit der Außenhelligkeit in lx (nur Sensoren der Geräteklasse Beleuchtungsstärke). Nur nötig, wenn Helligkeit an ist. |
| Dämmerungsschwelle | Unter diesem Wert gilt es als dunkel. Standard: 30 lx. |

### Sensor „Dämmerung“

Mit eingeschalteter Helligkeit legt die Integration `binary_sensor.dammerung` an: **an** heißt dunkel.

- Dunkel wird es unter der Schwelle, hell erst wieder 10 % darüber (Hysterese).
- Beide Wechsel werden erst nach 2 Minuten übernommen, damit kurze Schwankungen nicht schalten.
- Ist der Helligkeitssensor nicht verfügbar, behält der Sensor seinen letzten Zustand.

## Verwendung

### Uhr-Symbol im Gerätedialog

Im Gerätedialog von Home Assistant erscheint unten rechts ein Uhr-Symbol, bei Lichtern, Rollläden,
Schaltern, Ventilen, Heizungen, Lüftern und Mediaplayern. Grün heißt: Für dieses Gerät ist mindestens
eine Schaltzeit aktiv. Ein Tipp darauf öffnet die Zeitschaltuhren des Geräts.

<img src="docs/bilder/geraetedialog.png" alt="Gerätedialog mit Uhr-Symbol" width="420">

### Zeitschaltuhren eines Geräts

Alle Schaltzeiten des Geräts, sortiert nach Uhrzeit. Jede lässt sich einzeln ein- und ausschalten,
„alles aktiv“ schaltet alle auf einmal. Das Symbol zeigt die Art des Auslösers: feste Uhrzeit,
Sonnenaufgang/-untergang oder Helligkeit. Mit „+“ kommt eine neue Schaltzeit dazu, mit „bearbeiten“
lassen sich Schaltzeiten löschen.

<img src="docs/bilder/zeitschaltuhren-rollade.png" alt="Zeitschaltuhren einer Rollade" width="420"> <img src="docs/bilder/zeitschaltuhren-licht.png" alt="Zeitschaltuhren eines Lichts" width="420">

### Schaltzeit einrichten

Wochentage antippen, Auslöser wählen und die Zeit mit dem Zeitrad einstellen. Darunter wird die Aktion
gewählt, z. B. auffahren, zufahren oder eine Behanghöhe; bei Lichtern ein, aus oder eine Helligkeit.
Mit „Zufall ±15 min“ schaltet das Gerät jeden Tag zu einer leicht anderen Zeit (Anwesenheitssimulation).
Unter „Verknüpfung“ lassen sich weitere Geräte mitschalten.

| Uhrzeit | Sonnenuntergang mit Versatz | Helligkeit |
|---|---|---|
| ![Editor Uhrzeit](docs/bilder/editor-uhrzeit.png) | ![Editor Sonnenuntergang](docs/bilder/editor-sonnenuntergang.png) | ![Editor Helligkeit](docs/bilder/editor-helligkeit.png) |

- **Uhrzeit:** schaltet zur eingestellten Zeit.
- **Sonnenaufgang / Sonnenuntergang:** schaltet vor oder nach dem Sonnenstand; die heutige Schaltzeit wird angezeigt.
- **Helligkeit:** schaltet, sobald es dunkel bzw. hell wird, frühestens ab der eingestellten Uhrzeit.
  Das Zeitfenster dauert bis zu 12 Stunden, höchstens bis 23:59 Uhr. Nur sichtbar, wenn Helligkeit in
  den Optionen eingeschaltet ist.

### Zufallsschaltung

„Zufall ±15 min“ nutzt den Dienst `gira_zeitschaltuhr.zufall`. Der Zeitplan startet 15 Minuten früher,
der Dienst wartet dann zufällig 0 bis 30 Minuten und führt die Aktion aus. Den Dienst kannst du auch in
eigenen Automationen verwenden:

```yaml
action: gira_zeitschaltuhr.zufall
data:
  ziel: light.flur
  aktion: light.turn_on
  fenster: 30   # Zufallsfenster in Minuten
```

### Karten fürs Dashboard (optional)

Für den Gerätedialog braucht es keine Karte. Wer die Zeitschaltuhren zusätzlich auf einem Dashboard
haben will, findet zwei Karten in der Kartenauswahl:

```yaml
# Liste ausgewählter Geräte
type: custom:gira-zeitschaltuhr-card
title: Zeitschaltuhren
entities:
  - cover.rollade_wohnzimmer
  - entity: light.esstisch
    name: Esstisch
```

```yaml
# Beliebige Kachel mit Uhr-Symbol
type: custom:gira-zeitschaltuhr-tile
entity: cover.rollade_wohnzimmer
```

## Umstieg von der manuellen Installation (bis v1.5.0)

Bisher bestand die Zeitschaltuhr aus einer Datei unter `www/`, einer Dashboard-Ressource, dem Skript
`script.gira_zeitschaltuhr_zufall` und, mit Helligkeit, den Helfern `input_number.dammerungsschwelle`
und `binary_sensor.dammerung`. Deine Zeitpläne bleiben beim Umstieg erhalten.

1. Integration wie oben installieren und einrichten.
   Die Schwelle aus `input_number.dammerungsschwelle` wird dabei als Startwert übernommen.
2. Unter **Einstellungen → Dashboards → ⋮ → Ressourcen** den Eintrag
   `/local/gira-zeitschaltuhr/gira-zeitschaltuhr-card.js…` löschen, dann die Datei
   `<config>/www/gira-zeitschaltuhr/gira-zeitschaltuhr-card.js`. Sonst wird die Karte doppelt geladen.
3. **Nur mit Helligkeit:** zuerst den alten Template-Helfer „Dämmerung“ (`binary_sensor.dammerung`) und
   `input_number.dammerungsschwelle` löschen, **danach** in den Optionen „Auslöser Helligkeit anbieten“
   einschalten. Der neue Sensor heißt dann wieder `binary_sensor.dammerung`, und bestehende Zeitpläne
   mit Helligkeit laufen weiter.
   Wurde Helligkeit eingeschaltet, solange der alte Helfer noch da war, heißt der neue Sensor
   `binary_sensor.dammerung_2`. Dann den alten Helfer löschen und den neuen Sensor in seinen
   Einstellungen in `binary_sensor.dammerung` umbenennen.
4. **Zufallsschaltung:** Schaltzeiten mit „Zufall ±15 min“ nutzen noch das alte Skript. Jede davon in der
   Karte öffnen und mit „ok“ speichern, dann läuft sie über den neuen Dienst. Erst wenn keine Schaltzeit
   mehr das Skript verwendet, `script.gira_zeitschaltuhr_zufall` löschen.

Ohne eingerichtete Integration verhält sich die Karte wie v1.5.0.
