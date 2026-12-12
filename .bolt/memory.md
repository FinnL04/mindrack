# Project memory

## Product intent & audience

- MindTrack: persönlicher Lern- und Selbstentwicklungs-Tracker („Track your growth. Invest in yourself."), keine To-do-App; Nutzer dokumentieren investierte Zeit in Lesen, Lernen, Skills, Hören, Praxis.
- Single-user orientiert (persönliches Konto), Anmeldung mit E-Mail/Passwort über Supabase; App nur für eingeloggte Nutzer zugänglich.
- Kernfunktionen: Dashboard (Wochenzeit vs. Vorwoche, Wochenziel-Balken, gestapeltes Wochendiagramm, Kategorie-Aufschlüsselung, letzte Aktivitäten, laufende Bücher); Session-System mit Timer (Start/Pause/Fortsetzen/Beenden) auf verlässlichen Zeitstempeln; bei „Lesen" Buchwahl + Start-/Endseite → automatische, widerspruchsfreie Berechnung gelesener Seiten und Leseposition.
- Bibliothek: eigene Büchersammlung (Cover, Titel, Autor, Lesestatus, Fortschritt %, Merkliste, Detailseite mit Sessions/Lesezeit); Büchersuche über öffentliche Kataloge (Google Books, Open Library, Apple Books) mit Vorschlägen inkl. Cover und Autor.
- Statistiken: Woche/Monat/Jahr/gesamt — Gesamtdauer, Zeit je Kategorie und Wochentag, Session-Anzahl, gelesene Seiten, Vorperioden-Vergleich, Aktivitäts-Heatmap.
- Ziele: Kennzahlen (Zeit, Seiten, Sessions, Streak, fertige Bücher), Zeiträume (täglich bis einmalig), Kategoriebezug, verbindliche Ziele, Pausierbarkeit, Fälligkeitsdaten.
- Eigene Kategorien zusätzlich zu den fünf festen; gelöschte bleiben in der Historie erhalten.
- „Personal Progress" (in Arbeit): XP-/Level-System mit unveränderlichen Belohnungs-Transaktionen; Sessions und Ziele vergeben XP/Fortschritts-%, Tageslimits verhindern Farming, Session-Änderungen erzeugen Korrektur-Einträge statt Historie umzuschreiben; Konfiguration (Aktivitätsboni, Level-Kosten, Limits, Ziel-Boni/-Abzüge) in Settings.

## Brand personality & voice

- Motivierend, wertend wie eine Investition in sich selbst; deutschsprachige UI/Begrüßung.

## Visual design & UX direction

- Dunkles, hochwertiges Premium-Layout mit Violett-Akzent; Hell/Dunkel-Umschaltung vorhanden.
- Mobil optimiert, größere Bottom-Navigation auf dem Handy.
- Interaktive Details: klickbare Aktivitäten mit Detailansicht, Fortschrittsbalken, Heatmap.

## Decisions, constraints & rationale

- Framework: Vite + React.
- Datenmodell: alle Daten eines Kontos als ein Dokument in Supabase pro Nutzer, lokal zwischengespeichert; Multi-Device mit „zuletzt gespeicherte Version gewinnt".
- Timer basiert auf Zeitstempeln statt laufender Zähler, damit keine Zeit bei Pausen/Neuladen verloren geht.
- Lesefortschritt wird zentral berechnet, um Widersprüche zwischen Buch und Sessions zu vermeiden.
- XP-System als append-only Transaktionslog (Korrektur-Einträge statt Überschreiben) für Integrität.
- Automatische Tests für Kernregeln (Zeitanzeige, Progress-Regeln) vorhanden.

## Open questions & assumptions

- Offene Checklistenpunkte: Restarbeiten am Progress-System (einmalige Übernahme alter Sessions, Verlauf, Zielquoten-Historie, Settings-Feinschliff); mobile Navigation und Progress-Funktionen auf dem Handy prüfen; Regeltests im Browser.
- Annahme: Last-write-wins-Sync ist für Einzelnutzer ausreichend; ggf. Konfliktbehandlung prüfen, falls parallele Geräte gleichzeitig speichern.
- Nächste Richtung (welcher offene Punkt zuerst) vom Nutzer zu bestätigen.