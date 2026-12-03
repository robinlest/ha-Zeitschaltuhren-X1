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

## Keine persönlichen Daten im Repo

Die Zeitpläne des Nutzers bleiben ausschließlich in Home Assistant (Scheduler-Integration)
und kommen nicht ins Repo. Beispielbilder werden mit erfundenen Beispielgeräten erstellt,
nicht mit Screenshots des echten Systems.
