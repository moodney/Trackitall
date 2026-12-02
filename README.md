# Organisations-App

Persönliche Organisations- und Tracking-App als einzelne HTML-Datei (Web-App für Android).

```
app/items.html                Die App (eine Datei, keine Abhängigkeiten)
index.html                    GitHub-Pages-Einstieg mit Weiterleitung zur App
docs/requirements.md          Requirements mit Status (Quelle der Wahrheit für das Was)
tests/                        Tests in Node, laufen ohne Browser
```

## Tests

Aus diesem Ordner:

```
node tests/characterization.test.js app/items.html
node tests/golden.test.js app/items.html
```

`golden.test.js app/items.html --update` schreibt `tests/golden.json` neu, nur nach bewusster Änderung der Oberfläche.

## Regeln

- Vor jeder Änderung und vor jeder Veröffentlichung beide Tests ausführen.
- Eine Anforderung ändert sich zuerst in `docs/requirements.md`, dann im Code, dann in den Tests.
