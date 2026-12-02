# Organisations-App

Persönliche Organisations- und Tracking-App als statische Web-App für Android.

```
app/items.html                HTML-Einstieg und App-Grundgerüst
app/styles.css                App-Styles
app/js/core/                  Flüchtiger Anwendungszustand und gemeinsame Helfer
app/js/domain/                Datum, Baum, Zeitpläne und Tagesagenda
app/js/infrastructure/        Lokale Speicherung, Migration und Backups
app/js/application/           Befehle, Aktionen, Navigation, Gesten und Ereignisse
app/js/presentation/          Zeilen, Listen, Bearbeiten-Fenster und Seitenaufbau
index.html                    GitHub-Pages-Einstieg mit Weiterleitung zur App
docs/requirements.md          Requirements mit Status (Quelle der Wahrheit für das Was)
tests/                        Tests in Node, laufen ohne Browser
```

Die App bleibt dependency-frei und nutzt native ES-Module mit expliziten
Importen und Exporten.

## Tests

Aus diesem Ordner:

```
node tests/characterization.test.js app/items.html
node tests/golden.test.js app/items.html
node --experimental-vm-modules tests/module-smoke.test.js app/items.html
```

`golden.test.js app/items.html --update` schreibt `tests/golden.json` neu, nur nach bewusster Änderung der Oberfläche.

## Regeln

- Vor jeder Änderung und vor jeder Veröffentlichung beide Tests ausführen.
- Eine Anforderung ändert sich zuerst in `docs/requirements.md`, dann im Code, dann in den Tests.
