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

Am schnellsten mit dem Knopf. Er öffnet dein Home Assistant und zeigt das Repository im Marketplace:

[![Repository im Marketplace deines Home Assistant öffnen](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=robinlest&repository=ha-Zeitschaltuhren-X1&category=integration)

1. Auf den Knopf tippen, beim ersten Mal die Adresse deines Home Assistant eintragen.
2. „Gira Zeitschaltuhr“ herunterladen und Home Assistant neu starten.
3. Die Integration einrichten, ebenfalls per Knopf:

   [![Gira Zeitschaltuhr in deinem Home Assistant einrichten](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=gira_zeitschaltuhr)

Ohne Knopf: **Einstellungen → Marketplace → ⋮ → Aus Link hinzufügen** („Add from link“),
`https://github.com/robinlest/ha-Zeitschaltuhren-X1` eintragen, Typ **Integration**.
Dafür muss im Marketplace ein GitHub-Konto verbunden sein.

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

### Wichtig: Nach Installation und jedem Update neu laden

Browser und App merken sich die alte Oberfläche. Damit die Zeitschaltuhren (Uhr-Symbol, Karten,
neue Funktionen) richtig angezeigt werden, nach dem Einrichten **und nach jedem Update** einmal
neu laden bzw. den Cache leeren, **auf jedem Gerät**, mit dem du Home Assistant öffnest:

- **Browser am PC:** Seite hart neu laden mit **Strg + Umschalt + R** (Windows/Linux) bzw.
  **Cmd + Umschalt + R** (Mac). Hilft das nicht: Browser-Cache für die Home-Assistant-Adresse leeren.
- **Companion App (iPhone/iPad und Android):** In der App **Einstellungen → Companion App →
  Fehlerbehebung** (bzw. **Debugging**) → **Frontend-Cache zurücksetzen**. Danach die App ganz
  schließen und neu öffnen.
- **Home Assistant selbst:** Nach dem Herunterladen eines Updates einmal **Home Assistant neu starten**,
  erst dann neu laden.

Ob die neue Version läuft, siehst du in der Browser-Konsole (F12): Dort steht `GIRA-ZEITSCHALTUHR`
mit der Versionsnummer. Fehlt das Uhr-Symbol im Gerätedialog oder zeigt die Karte „Konfigurationsfehler“,
ist fast immer noch die alte Version im Cache.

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
Mit „Zufall“ schaltet das Gerät jeden Tag zu einer leicht anderen Zeit (Anwesenheitssimulation).
Wie stark, stellst du pro Schaltzeit ein: ±5, 10, 15, 20, 30, 45 oder 60 Minuten, oder über „eigene“
eine eigene Zeit in Stunden und Minuten (bis ±6 Stunden). Neue Schaltzeiten übernehmen den Wert, den
das Gerät zuletzt hatte.

<img src="docs/bilder/editor-zufall.png" alt="Zufall mit eigener Zeit in Stunden und Minuten" width="420">

Unter „Verknüpfung“ lassen sich weitere Geräte mitschalten.

| Uhrzeit | Sonnenuntergang mit Versatz | Helligkeit |
|---|---|---|
| ![Editor Uhrzeit](docs/bilder/editor-uhrzeit.png) | ![Editor Sonnenuntergang](docs/bilder/editor-sonnenuntergang.png) | ![Editor Helligkeit](docs/bilder/editor-helligkeit.png) |

- **Uhrzeit:** schaltet zur eingestellten Zeit.
- **Sonnenaufgang / Sonnenuntergang:** Zuerst wählen, ob **vor** oder **nach** dem Sonnenaufgang bzw.
  -untergang geschaltet wird, dann mit dem Zeitrad den **Zeitabstand** in Stunden und Minuten.
  Beispiel: „vor Sonnenuntergang“ und 00 : 30 heißt 30 Minuten, bevor die Sonne untergeht. 00 : 00
  schaltet genau zum Sonnenstand. Darunter steht, wann das heute ungefähr ist; die Uhrzeit wandert
  übers Jahr mit dem Sonnenstand mit.
- **Helligkeit:** schaltet, sobald es dunkel bzw. hell wird, frühestens ab der eingestellten Uhrzeit.
  Das Zeitfenster dauert bis zu 12 Stunden, höchstens bis 23:59 Uhr. Nur sichtbar, wenn Helligkeit in
  den Optionen eingeschaltet ist.

### Zufallsschaltung

Die Zufallsschaltung nutzt den Dienst `gira_zeitschaltuhr.zufall`. Bei z. B. ±15 Minuten startet der
Zeitplan 15 Minuten früher, der Dienst wartet dann zufällig 0 bis 30 Minuten und führt die Aktion aus. Den Dienst kannst du auch in
eigenen Automationen verwenden:

```yaml
action: gira_zeitschaltuhr.zufall
data:
  ziel: light.flur
  aktion: light.turn_on
  fenster: 30   # Zufallsfenster in Minuten (0 bis 720)
```

### Karten fürs Dashboard (optional)

Für den Gerätedialog braucht es keine Karte. Wer die Zeitschaltuhren zusätzlich auf einem Dashboard
haben will, findet zwei Karten in der Kartenauswahl („Karte hinzufügen“, Suche nach „Gira“).
Beide lassen sich im visuellen Editor einrichten: bei der Liste Titel und Geräte, bei der Kachel Gerät
und Name.

Die Liste zeigt ohne ausgewählte Geräte (oder mit „Alle Geräte mit Zeitschaltuhren automatisch anzeigen“)
**alle Geräte, für die es Zeitschaltuhren gibt**. Legst du irgendwo eine neue Zeitschaltuhr an, erscheint
das Gerät sofort in der Liste, ohne die Seite neu zu laden.

<img src="docs/bilder/liste.png" alt="Liste aller Geräte mit Zeitschaltuhren" width="420"> Eigene Namen in der Liste oder eine eigene innere Karte (`card:`) gehen nur im YAML-Editor.

```yaml
# Alle Geräte mit Zeitschaltuhren, aktualisiert sich selbst
type: custom:gira-zeitschaltuhr-card
title: Zeitschaltuhren
auto: true
```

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
