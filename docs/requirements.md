# Requirements: Persönliche Organisations- und Tracking-App

Stand: 02.12.2026 · Code: `app/items.html`, `app/js/`, `app/styles.css` · Tests: 83 Funktionstests, 69 Oberflächen-Ausschnitte (Golden Master) und Modul-Smoke-Test

Grundlage sind die ursprünglichen Requirements (Kapitelnummern bleiben erhalten), ergänzt um alle im Projekt entschiedenen Änderungen. Neue Punkte sind mit **[neu]** markiert, Abweichungen vom Original mit **[geändert]**.

**Status:** umgesetzt · teilweise · offen · verworfen

Architektur, Datenformat und Arbeitsweise stehen im Übergabe-Dokument. Diese Datei beschreibt nur das **Was**.

## 1. Ziel

| ID | Anforderung | Status |
|---|---|---|
| 1.1.1 | Unterstützung persönlicher Organisation und Selbsttracking | umgesetzt |
| 1.1.2 | Aufgabenverwaltung, Habit-Tracking und Datenerfassung in einer App | umgesetzt |
| 1.1.3 | Private Nutzung, einfache Bedienung, Übersichtlichkeit | umgesetzt |
| 1.2.1 | Alle Daten sind Items | umgesetzt |
| 1.2.2 | Alle Items liegen in einer Baumstruktur | umgesetzt |
| 1.2.3 | Jedes Item hat genau einen Parent (außer Root-Items) | umgesetzt |
| 1.2.4 | Die Position im Baum definiert Struktur und Gruppierung | umgesetzt |
| 1.2.5 | Die Reihenfolge innerhalb eines Parents ist frei definierbar | umgesetzt |
| 1.2.6 | Die Baumstruktur ersetzt klassische Kategorien und Filter | **[geändert]** Zusätzlich gibt es Items der Art Kategorie (2.1.7) und Filterschalter (8.2) |

## 2. Item-Modell

| ID | Anforderung | Status |
|---|---|---|
| 2.1.1 | Eindeutige ID | umgesetzt |
| 2.1.2 | Titel | umgesetzt |
| 2.1.3 | Genau ein Parent | umgesetzt |
| 2.1.4 | Items sind im Baum verschiebbar: Elternauswahl im Bearbeiten-Fenster, ↑↓, Sortier-Modus per Ziehen innerhalb einer Ebene | umgesetzt |
| 2.1.5 | Notiz als Freitext | umgesetzt |
| 2.1.6 | Erstellungs- und Änderungsdatum (Titel und Notiz ändern das Änderungsdatum nicht) | umgesetzt |
| 2.1.7 | **[neu]** Art des Items: Aufgabe oder Kategorie. Eine Kategorie dient nur der Ordnung: kein Häkchen, keine Fälligkeit, Wiederholung oder Tracking, aber Notiz, Postpone, Verschieben | umgesetzt |
| 2.2.1 | Due Date | umgesetzt |
| 2.2.2 | Wiederholungsintervall (Tage); **[neu]** alternativ Wochenziel (3.2.7) | umgesetzt |
| 2.2.3 | Zielwert (Zahl-Tracking) | teilweise: wird gespeichert, aber nicht ausgewertet |
| 2.2.4 | Erinnerungsoptionen | offen |
| 2.2.5 | Postpone-Status | **[geändert]** immer mit Datum (6.2.1) |
| 2.2.6 | **[neu]** ☀ „für heute" markieren, gilt nur für den Tag | umgesetzt |

## 3. Aufgaben

### 3.1 Einmalige Aufgaben

| ID | Anforderung | Status |
|---|---|---|
| 3.1.1 | Offen oder erledigt | **[geändert]** drei Zustände, siehe 3.1.5 |
| 3.1.2 | Optional ein Due Date | umgesetzt |
| 3.1.3 | Postpone unabhängig vom Due Date | umgesetzt |
| 3.1.4 | Postponed Aufgaben erscheinen nicht in den aktuellen Aufgaben | umgesetzt |
| 3.1.5 | **[neu]** Zustände offen → erledigt → übersprungen → offen (Tippen auf das Kästchen). Übersprungen ist „nicht erledigt, aber weg": bei einmaligen Aufgaben dauerhaft, bei Wiederholungen nur für den heutigen Tag; der Tracking-Typ ändert die Dauer nicht | umgesetzt |
| 3.1.6 | **[neu]** Ein erledigter Parent erledigt alle einmaligen Ja/Nein-Kinder; Kategorien, Wiederholungen und Zahl-, Text- oder Auswahl-Tracker sind ausgenommen. Ein übersprungener Parent überspringt noch offene Kinder. Das Zurücknehmen wirkt nur auf das Item selbst | umgesetzt |

### 3.2 Regelmäßige Aufgaben

| ID | Anforderung | Status |
|---|---|---|
| 3.2.1 | Ein Item mit Intervall oder Wochenziel ist eine regelmäßige Aufgabe; ohne diese Wiederholung ist es einmalig, unabhängig vom Tracking-Typ | umgesetzt |
| 3.2.2 | Für jede Erledigung wird ein Eintrag (Datum) gespeichert | umgesetzt |
| 3.2.3 | Erledigungen dürfen nicht in der Zukunft liegen | umgesetzt |
| 3.2.4 | Die letzte Erledigung bestimmt den Zustand | umgesetzt |
| 3.2.5 | Score = (heute − letzte Erledigung) / Intervall; ohne Erledigung zählt das Erstelldatum | umgesetzt |
| 3.2.6 | Höherer Score bedeutet höhere Priorität (Score-Ansicht) | umgesetzt |
| 3.2.7 | **[neu]** Wochenziel: n-mal pro Kalenderwoche (Montag bis Sonntag, n = 1 bis 7), pro Tag ein Häkchen. Druck = noch nötige Erledigungen / verbleibende Tage inkl. heute. Anzeige als Punkte ●●○, Wochenleiste und Ergebnisse der letzten 8 Wochen | umgesetzt |
| 3.2.8 | **[neu]** Erledigungen sind ein eigener Abschnitt im Bearbeiten-Fenster: nachtragen durch Datumswahl (bestätigtes Datum wird sofort eingetragen), entfernen, keine Zukunft, keine Duplikate | umgesetzt |
| 3.2.9 | **[neu]** Pause durch Score: Intervall-Aufgaben (über 1 Tag, ohne Wochenziel) mit Score unter 1 gelten nach mindestens einer Erledigung als postponed. Ausgenommen: noch nie erledigte, Dailys, Wochenziele, heute erledigte oder übersprungene | umgesetzt |

### 3.3 Daily Todos

| ID | Anforderung | Status |
|---|---|---|
| 3.3.1 | Regelmäßige Aufgaben mit Intervall 1 Tag | umgesetzt |
| 3.3.2 | Werden jeden Tag erneut erwartet | umgesetzt |
| 3.3.3 | Die tägliche Erledigung wird separat gespeichert | umgesetzt |

## 4. Tracking

| ID | Anforderung | Status |
|---|---|---|
| 4.1.1 | Jedes Aufgaben-Item hat einen Tracking-Typ; Standard ist Ja/Nein. Tracking-Typ und Wiederholung sind unabhängig voneinander | umgesetzt |
| 4.1.2 | Der Container definiert den Datentyp | umgesetzt |
| 4.1.3 | Typen: Zahl, Text, Auswahl, Ja/Nein | umgesetzt |
| 4.1.4 | Optionaler Zielwert | teilweise, siehe 2.2.3 |
| 4.2.1 | Einträge werden zeitlich gespeichert | umgesetzt |
| 4.2.2 | Einträge jederzeit möglich | umgesetzt |
| 4.2.3 | Jeder Eintrag hat einen Zeitstempel | umgesetzt |
| 4.2.4 | Numerische Werte werden vollständig historisiert; vergangene Werte sind im Bearbeiten-Fenster unter Erledigungen nachtrag-, bearbeit- und löschbar, beim Löschen des letzten Werts eines Tages entfällt auch dessen Tracking-Erledigung | umgesetzt |
| 4.2.5 | Tracking-Daten sind exportierbar (CSV als kopierbarer Text) | umgesetzt |
| 4.2.6 | **[neu]** Zahlenwerte können mit frei gewähltem vergangenem Datum nachgetragen werden; Zukunfts- und ungültige Datumswerte sind ausgeschlossen | umgesetzt |
| 4.3 | **[neu]** Direkteingabe ohne Bearbeiten-Fenster: Zahl, Text und Auswahl über „+" in der Zeile und in der ⚑-Liste. Bei einmaligen Items schließt der erste Eintrag die Aufgabe ab; bei Wiederholungen zählt er für den aktuellen Zeitraum. Löschen des letzten Eintrags nimmt die zugehörige Erledigung zurück | umgesetzt |
| 4.4 | **[neu]** Ja/Nein speichert Antworten im Verlauf. Bei wiederkehrenden Items gilt täglich leer → Ja → Nein → leer; bei einmaligen Items bleibt der Status offen → Ja/erledigt → Nein/übersprungen → offen bestehen. Die Wiederholung, nicht der Tracking-Typ, steuert das Wiedererscheinen | umgesetzt |
| 4.5 | **[neu]** Überspringen bei Zahl, Text und Auswahl: Button in der Eingabezeile (nur ohne Eintrag von heute), Anzeige ✗, ein Tipp darauf hebt es auf, ein Eintrag hebt es ebenfalls auf. Bei einmaligen Items bleibt das Überspringen bestehen, bei Wiederholungen nur heute. Es wird nichts in den Verlauf geschrieben | umgesetzt |

## 5. Gefühle und Themen

| ID | Anforderung | Status |
|---|---|---|
| 5.1.1 | Gefühle über auswählbare Werte | offen |
| 5.1.2 | Mehrfachauswahl | offen |
| 5.1.3 | Optional Freitext | offen |
| 5.1.4 | Statistische Auswertung der Häufigkeit | offen |
| 5.2.1 | Themen als Freitext | offen |
| 5.2.2 | Zuletzt verwendete Themen werden vorgeschlagen | offen |
| 5.2.3 | Themen nach letzter Verwendung sortiert | offen |
| 5.2.4 | Statistische Auswertung der Häufigkeit | offen |

## 6. Zustände

| ID | Anforderung | Status |
|---|---|---|
| 6.1.1 | Einmalige Aufgaben können erledigt werden | umgesetzt |
| 6.1.2 | Regelmäßige Aufgaben erzeugen beim Erledigen einen Eintrag | umgesetzt |
| 6.2.1 | Jedes Item kann postponed werden | **[geändert]** Postpone hat immer ein Datum, danach erscheint das Item automatisch wieder. Schnellwahl +1 Tag, +1 Woche, +1 Monat, die Schnellwahl addiert sich |
| 6.2.2 | Postponed Items erscheinen nicht in den aktuellen Aufgaben | umgesetzt |
| 6.2.3 | Postpone kann aufgehoben werden | umgesetzt |
| 6.2.4 | Wird ein Knoten postponed, gilt das rekursiv für alle Nachfahren | umgesetzt (gilt auch für wartende Intervall-Aufgaben, 3.2.9) |
| 6.2.5 | **[neu]** Postponed gewinnt gegen Fälligkeit und ☀: pausierte Items fehlen in der Heute-Ansicht und in der ⚑-Liste. In der Heute-Ansicht sind sie mit „Pausierte" einblendbar | umgesetzt |

## 7. Erinnerungen

| ID | Anforderung | Status |
|---|---|---|
| 7.1.1 | Globale Erinnerung | **[geändert]** als In-App-Anzeige ⚑ mit Zähler (7.3); echte Benachrichtigung braucht PWA oder APK |
| 7.1.2 | Erinnerung aktivierbar und deaktivierbar | offen |
| 7.1.3 | Freie Uhrzeit | offen |
| 7.2.1 | Item-spezifisches Überschreiben | offen |
| 7.2.2 | Pro Item deaktivierbar | offen |
| 7.3 | **[neu]** ⚑-Liste „Heute": Symbol mit Zähler in der Reiterzeile. Inhalt: überfällige und heute fällige Items, ☀, Wochenziele solange das Ziel offen und heute nicht erledigt ist, offene Dailys. Intervall-Aufgaben kommen nur über Fälligkeit oder ☀ hinein. Nicht enthalten: pausierte, erledigte, übersprungene Items. Reihenfolge: überfällig, fällig, ☀, Wochenziele nach Druck, Dailys. Darunter der Abschnitt Erledigt mit Fortschritt; Direkteingabe und Abhaken in der Liste | umgesetzt |

## 8. Benutzeroberfläche

### 8.1 Baumstruktur

| ID | Anforderung | Status |
|---|---|---|
| 8.1.1 | Alle Items werden als Baum dargestellt | umgesetzt |
| 8.1.2 | Knoten sind ein- und ausklappbar (großer Pfeil, 40 × 44 px) | umgesetzt |
| 8.1.3 | Die Reihenfolge der Kinder ist frei sortierbar | umgesetzt (↑↓ und Sortier-Modus) |
| 8.1.4 | **[neu]** „Alle auf" und „Alle zu" wirken auf den sichtbaren Bereich (bei Fokus auf den Teilbaum) | umgesetzt |
| 8.1.5 | **[neu]** Sortier-Modus: Schalter „Sortieren" zeigt Ziehgriffe; Ziehen innerhalb einer Ebene, Markierungslinie, Auto-Scroll; außerhalb des Modus keine Störung | umgesetzt, auf dem Gerät ungeprüft |

### 8.2 Hauptansicht

| ID | Anforderung | Status |
|---|---|---|
| 8.2.1 | Zeigt alle aktuell relevanten Aufgaben | umgesetzt |
| 8.2.2 | Postponed Items sind ausgeblendet | umgesetzt, Schalter „Pausierte" |
| 8.2.3 | Erledigte sind standardmäßig ausgeblendet | umgesetzt, Schalter „Erledigte" (schließt übersprungene ein) |
| 8.2.4 | Darstellung innerhalb der Baumstruktur | umgesetzt |
| 8.2.5 | Items und Teilbäume direkt postponen | umgesetzt (Bearbeiten-Fenster) |

### 8.3 Bedienung

| ID | Anforderung | Status |
|---|---|---|
| 8.3.1 | **[neu]** Ein Eingabefeld oben legt oberste Items oder, bei Fokus, Unterelemente des Knotens an; Schalter ▤ legt eine Kategorie an | umgesetzt |
| 8.3.2 | **[neu]** Tippen auf die Zeile: Kategorie → hineingehen, Aufgabe → Bearbeiten-Fenster. Kästchen links: erledigen. Langes Drücken (1 s): die jeweils andere Aktion (Aufgabe → hineingehen, Kategorie → bearbeiten). In Score, Heute und ⚑ öffnet Tippen das Bearbeiten | umgesetzt, auf dem Gerät ungeprüft |
| 8.3.3 | **[neu]** Fokus auf einen Knoten: nur er und seine Kinder sind sichtbar, Pfad und Zurück-Button, Zurück-Taste geht eine Ebene hoch | umgesetzt |
| 8.3.4 | **[neu]** Bearbeiten-Fenster als Akkordeon (Typ, Notiz, Fällig, Wiederholung, Erledigungen, Tracking, Postpone, Verschieben, Unterelement, Mehr) mit Zusammenfassung je Abschnitt; Abschnitte bleiben beim Speichern offen | umgesetzt |
| 8.3.5 | **[neu]** Zurück-Taste und „Fertig" schließen das Fenster und behalten die Änderungen; „Abbrechen" stellt den Stand beim Öffnen wieder her, auch bei hinzugefügten oder gelöschten Unterelementen | umgesetzt |
| 8.3.6 | **[neu]** Layout bleibt bei geöffneter Tastatur stabil, Scrollen mit offener Tastatur funktioniert | teilweise: Scrollen mit Tastatur zurückgestellt |
| 8.3.7 | **[neu]** Horizontal nach links wischen öffnet direkt unter dem Item die Pause-Datumswahl, nach rechts die Fälligkeits-Datumswahl; Schnellwahl, OK und Abbrechen funktionieren ohne Bearbeiten-Fenster | umgesetzt |

### 8.4 Ansichten

| ID | Anforderung | Status |
|---|---|---|
| 8.4.1 | **[neu]** Baum: alle Items nach Filtern | umgesetzt |
| 8.4.2 | **[neu]** Score: flache Liste der Intervall-Aufgaben (über 1 Tag) und Wochenziele, nach Score oder Druck sortiert | umgesetzt |
| 8.4.3 | **[neu]** ☀ Heute: ☀ markierte, heute fällige und überfällige offene Items in Baumreihenfolge, mit Fortschritt „x von y erledigt"; Pausierte nur mit Schalter | umgesetzt |
| 8.4.4 | **[neu]** ⚑-Liste siehe 7.3 | umgesetzt |
| 8.4.5 | Statistik: zwischen Tasks und Tracking umschalten; Filter und Hinzufügen-Leiste sind ausgeblendet; Tracker-Verläufe zeigen Zahlen-Graphen oder Ja/Nein-, Text- und Auswahlwerte; Wochenziel-Punkte sind als sechs Kalenderwochen nebeneinander sichtbar | umgesetzt |

### 8.5 Anzeige-Reihenfolge

| ID | Anforderung | Status |
|---|---|---|
| 8.5.1 | **[neu]** Erledigte und übersprungene Items stehen, wenn sichtbar, hinter den offenen (im Baum je Ebene) | umgesetzt |
| 8.5.2 | **[neu]** Ein gerade erledigtes oder übersprungenes Item bleibt durchgestrichen am Platz, auch bei ausgeblendeten Erledigten, bis man die Ansicht wechselt, hinein- oder herauszoomt oder die ⚑-Liste schließt. Die ⚑-Liste behält ihre Reihenfolge vom Öffnen | umgesetzt |

## 9. Statistik

| ID | Anforderung | Status |
|---|---|---|
| 9.1.1 | Zeitverläufe numerischer Werte | umgesetzt |
| 9.1.2 | Durchschnitt, Minimum, Maximum und letzter Messwert für den gewählten Zeitraum | umgesetzt |
| 9.1.3 | Häufigkeiten bei Auswahl | offen |
| 9.2.1 | Erledigungshistorie regelmäßiger Aufgaben | teilweise: letzte Erledigungen und Wochenergebnisse im Bearbeiten-Fenster |
| 9.2.2 | Aktueller Prioritäts-Score | umgesetzt |
| 9.2.3 | **[neu]** Erledigungsdaten einmaliger Aufgaben speichern und Erledigungen tageweise anzeigen | umgesetzt |
| 9.2.4 | **[neu]** Gesamten Verlauf erfüllter Items chronologisch anzeigen, inklusive eingetragener Werte aller Tracker-Typen; Zahlen-Tracker über wählbare Zeiträume vergleichen, Interpolation nur in der Darstellung | umgesetzt |
| 9.2.5 | **[neu]** Wochenziel-Statistik: erreichte Punkte der letzten sechs Kalenderwochen vertikal je Woche darstellen; die aktuelle Woche steht rechts | umgesetzt |

## 10. Datenexport

| ID | Anforderung | Status |
|---|---|---|
| 10.1 | Tracking-Daten sind exportierbar | umgesetzt |
| 10.2 | Maschinenlesbares Format (CSV) | umgesetzt als kopierbarer Text (Spalten: Pfad, Titel, Typ, Zeitstempel, Wert) |
| 10.3 | **[neu]** Vollbackup als JSON mit Versionsnummer, Import versteht auch ältere Formate | umgesetzt |

## 11. Nicht-Ziele (MVP)

Eingehalten: keine automatische Datenerfassung, keine externen Dienste, kein Mehrbenutzerbetrieb, kein Geräte-Sync, keine Cloud, keine komplexe Suche, Fokus auf Funktion vor Design.

## 12. Betrieb **[neu]**

| ID | Anforderung | Status |
|---|---|---|
| 12.1 | Web-App für Android (Chrome), Daten bleiben lokal im Browser, Verknüpfung auf dem Startbildschirm | umgesetzt |
| 12.2 | Datenformat mit Versionsnummer, Migrationskette, ältere Speicherstände bleiben als Sicherheitskopie, unlesbare Daten werden aufgehoben | umgesetzt |
| 12.3 | Zurück-Taste schließt Fenster und Zoom-Ebenen | umgesetzt, auf dem Gerät ungeprüft |
| 12.4 | Unabhängigkeit von Claude-Konto und Nutzungslimit (eigenes Hosting als PWA, optional APK) | offen |
| 12.5 | Echte Benachrichtigungen und Dateiexport | offen, erst mit APK sinnvoll |

## Entscheidungsprotokoll (Auszug)

- Daily-Reiter verworfen, ein Reiter „Heute" mit ⚑-Liste ersetzt den orangen Banner.
- Postpone braucht immer ein Datum; die Schnellwahl addiert sich.
- Pause durch Score nur für Intervall-Aufgaben nach mindestens einer Erledigung; Wochenziele folgen eigenen Regeln.
- Ja/Nein und Überspringen gelten für alle Items, nicht nur für einen eigenen Typ.
- Das Markieren eines Items als Eingabeziel entfiel, weil Tippen jetzt das Bearbeiten öffnet.
- Datenfelder sind flach und ausgeschrieben benannt, keine verschachtelten Objekte für Zeitplan und Tracker.
- Die Aktionsnamen im HTML bleiben vorerst unverändert.

## Backlog

Gefühle und Themen (5), Häufigkeiten bei Auswahl (9.1.3), Erinnerungen (7.1.2 bis 7.2.2), Auswertung des Zielwerts, Import aus Microsoft To Do, Scrollen mit offener Tastatur, eigenes Hosting als PWA und APK (12.4, 12.5), Konzept für Wochenziele bei Score unter 1.
