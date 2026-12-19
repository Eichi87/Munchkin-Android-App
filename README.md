# Munchkin Tracker

Minimalistischer Tracker für das Kartenspiel Munchkin: Charaktere und Kämpfe, für eine Spielrunde an einem Gerät.

- **Live:** https://eichi87.github.io/Munchkin-Android-App/
- OLED-first: reines Schwarz, wenige Akzente, Symbole statt Grafiken.
- PWA: offline nutzbar, auf dem Handy über „Zum Startbildschirm hinzufügen“ installierbar.
- Reines HTML/CSS/JavaScript, kein Build-Schritt.

## Lokal starten

```sh
python3 -m http.server 8000
# dann http://localhost:8000 öffnen
```

## Fahrplan

1. Grundgerüst und GitHub Pages ✓
2. Charakter-Tracker (Level, Ausrüstung, Geschlecht, Rasse/Klasse) ✓
3. Kampf-Modus (Spieler + Helfer gegen Monster, Boni/Mali)
4. Feinschliff und APK (Trusted Web Activity via Bubblewrap)

## Hinweis zum Cache

Bei Änderungen an Dateien die Konstante `CACHE` in `sw.js` und `VERSION` in `js/app.js` hochzählen, sonst sehen installierte Geräte die alte Version.
