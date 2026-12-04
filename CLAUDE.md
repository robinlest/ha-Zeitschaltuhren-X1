# Arbeitsweise

## Reihenfolge bei Änderungen: erst Home Assistant, dann GitHub

Jede Änderung an der Integration (Karte, Skript, Helfer) wird **zuerst im Home Assistant
des Nutzers eingespielt und dort getestet**. Erst wenn sie dort funktioniert, wird sie
ins Repo committet und auf GitHub gepusht.

1. Änderung lokal vorbereiten (Syntax prüfen, z. B. `node --check`).
2. In Home Assistant einspielen:
   - Karte nach `www/gira-zeitschaltuhr/gira-zeitschaltuhr-card.js` schreiben,
     `GZ_VERSION` erhöhen und die Dashboard-Ressource auf `?v=<neue Version>` umstellen.
   - Skript bzw. Helfer über die HA-API anlegen/ändern, nicht per Datei.
3. In Home Assistant prüfen, dass die Änderung wirkt (Datei/Konfiguration zurücklesen,
   Funktion testen, Logs auf Fehler prüfen).
4. Erst danach committen und pushen.

Ist Home Assistant nicht erreichbar, wird nichts auf GitHub veröffentlicht: Änderung
lokal vorbereiten, dem Nutzer Bescheid geben und warten.

## Versionen: erst Beta, dann stabil

Neue Versionen erscheinen zuerst als Beta. Der Workflow `.github/workflows/release.yml`
legt aus der Version in `manifest.json` automatisch ein Release an: Versionen mit `b`
(z. B. `2.2.0b1`) als Pre-Release (Beta), alle anderen als aktuelle Version.

1. Änderung vorbereiten, Version als Beta setzen (`manifest.json`, `const.py`,
   `GZ_VERSION` in der Karte, alle drei gleich), z. B. `2.2.0b1`.
2. Die Integrationssymbole (`icon*.png`, `dark_icon*.png` im Integrationsordner und in
   `brand/`) in der Beta **orange** (`#ff9800`) einfärben, damit der Nutzer die Beta erkennt.
3. Pushen. Der Nutzer installiert die Beta über den Marketplace und testet sie; das ist
   der Test in Home Assistant. Danach prüfe ich dort Logs und Funktion.
4. Erst nach seiner Freigabe die stabile Version setzen (z. B. `2.2.0`), Symbole wieder
   **grün** (`#a8c614`) einfärben und pushen.

## Keine persönlichen Daten im Repo

Die Zeitpläne des Nutzers bleiben ausschließlich in Home Assistant (Scheduler-Integration)
und kommen nicht ins Repo. Beispielbilder werden mit erfundenen Beispielgeräten erstellt,
nicht mit Screenshots des echten Systems.
