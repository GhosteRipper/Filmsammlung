# CHANGELOG_AGENT – Filmsammlung (Netlify-Umbau)

Live-Protokoll des Agent-Laufs. Wird nach jedem Schritt aktualisiert.

## Schritt 0 – Projektstruktur ✅
- `Filmsammlung.html`, `css/style.css`, `js/config.js`, `js/api.js`, `js/app.js`, `js/xlsx-handler.js` aus den Uploads in die Projektstruktur übernommen.
- `.gitignore` angelegt.

## Schritt 1 – `js/config.js` ✅
- `TMDB_DEFAULT_API_KEY` eingebettet; eigener Schlüssel in den Einstellungen bleibt optionale Überschreibung (leeres Feld = Standard-Schlüssel).
- Neue Storage-Keys: `filmsammlung_collections_v1` (Filmreihen-Cache), `filmsammlung_dtdd_key` (optionaler DoesTheDogDie-Schlüssel).
- `DTDD_PROXY_URL`, `DTDD_BASE_URL`, `loadDtddKey()` / `saveDtddKey()`.
- `DTDD_TOPIC_TRANSLATIONS_DE` (umfangreiches EN→DE-Wörterbuch) + `translateDtddTopic()` mit `(EN)`-Fallback für unbekannte Themen.
- `EXPORT_COLUMNS` / `DEFAULT_EXPORT_COLUMNS`, neue Settings `exportColumns`, `exportFormat`.

## Schritt 2 – `netlify/functions/dtdd.js` & `netlify.toml` ✅
- Netlify Function als DoesTheDogDie-Proxy (kein CORS-Problem): Suche per `dddsearch?imdb=…`, Fallback `dddsearch?q=…`, danach `media/{id}` mit `Accept: application/json` + `X-API-KEY`.
- Schlüssel aus `process.env.DTDD_API_KEY` oder optional aus dem Header `X-DTDD-KEY` (Schlüssel aus den App-Einstellungen).
- Gibt nur bestätigte Trigger zurück (`yesSum > noSum`) inkl. Stimmen und Top-Kommentar; ohne Schlüssel / ohne Treffer immer `found: false` + Suchlink (blockiert nie).
- `netlify.toml`: `publish = "."`, `functions = "netlify/functions"`, Rewrites `/` und `/*` → `/Filmsammlung.html` (Status 200).
- `package.json` (`"type": "module"`) damit die Function als ES-Modul läuft.

## Schritt 3 – `js/api.js` ✅
- `getMovieDetailsFromTmdb()` nutzt einen Request mit `append_to_response=release_dates,external_ids,credits` und speichert zusätzlich `imdbId`, `voteAverage`, `director` (aus `credits.crew`, `job === 'Director'`), `collectionId`, `collectionName`.
- `fetchTmdbCollection(collectionId)` mit Cache unter `filmsammlung_collections_v1` (7 Tage): Teile chronologisch sortiert, nummeriert (`partNumber`), mit `id`, `title`, `releaseDate`, `year`, `posterUrl`. Dazu `getCachedCollection()`.
- `fetchDtddTriggers(movie)` (über die Netlify Function, wirft nie), `applyDtddResult()` (übernimmt deutsche Übersetzung; manuell abgewählte Trigger bleiben abgewählt), `buildDtddSearchUrl()`.
- `fetchMovie()` lädt Trigger automatisch beim Hinzufügen.

## Schritt 4 – `js/xlsx-handler.js` ✅
- Export-Buttons öffnen jetzt den Export-Konfigurator (`openExportDialog`).
- Frei wählbare Spalten (15 Stück), Format `.xlsx` oder `.csv` (UTF-8-BOM, `;`-getrennt), Bereich alle/gefiltert, Sortierung Titel/Jahr/FSK/Regal-Fach.
- Auswahl wird in `settings` (`exportColumns`, `exportFormat`, `exportScope`, `exportSortBy`) gespeichert; Datei `filmsammlung_YYYY-MM-DD.xlsx|csv` wird sofort heruntergeladen.
- Export sortiert eine Kopie (die Filmliste wird nicht mehr verändert).

## Schritt 5 – `Filmsammlung.html` & `css/style.css` ✅
- Neue Tabellenspalte **Triggerwarnungen (DoesTheDogDie)**, Filterzeile **Trigger ausschließen** (Chips), Trigger-Detail-Dialog `#trigger-dialog`.
- Edit-Dialog: Trigger-Checkboxen, eigene Trigger-Hinweise, Button **🔄 Trigger von DoesTheDogDie neu laden**, Checkbox **Trigger manuell geprüft**.
- Neue Karte **🎞️ Fehlende Teile von Filmreihen** unter der Filmliste mit Button **🔄 Filmreihen prüfen / aktualisieren**.
- Export-Konfigurator `#export-dialog` (Format, Bereich, Sortierung, Spalten mit „Alle/Keine auswählen“).
- Einstellungen: optionaler DoesTheDogDie-Schlüssel, Hinweis zum eingebauten TMDB-Schlüssel, Export-Sortierung „Regal-Fach“.
- Passende Styles (Badges, Serienkarten, Dialoge) in `css/style.css`.

## Schritt 6 – `js/app.js` ✅
- Tabellenspalte mit deutschen Trigger-Badges (Stimmen im Tooltip, `(EN)`-Tag für unübersetzte Themen), Detail-Dialog mit Link zur DoesTheDogDie-Seite bzw. Suche.
- Dynamischer Filter **Trigger ausschließen** (aus allen Triggern der Sammlung, mit Anzahl).
- Edit-Dialog: Trigger an-/abwählen, eigene Hinweise (`customTriggers`), Neu-Laden-Button, `triggersChecked`, `note` – alles in localStorage und im JSON-Export gespeichert.
- Fehlende Teile von Filmreihen: Gruppierung nach `collectionId`, Abgleich per TMDB-ID oder normalisiertem Titel + Jahr, unveröffentlichte Teile separat als „Noch nicht erschienen“, **➕ Hinzufügen** pro fehlendem Teil, **🔄 Filmreihen prüfen / aktualisieren** für bestehende Filme.
- Einstellungen: **🔄 Trigger für alle Filme neu laden**.
- Fehlerbehebungen nebenbei: Tabellenzeilen verweisen nun eindeutig auf den richtigen Film (vorher Abgleich über Titel+Jahr), Notizfeld im Edit-Dialog wird jetzt gespeichert, Edit-Dialog schließt nach dem Speichern.

## Konfiguration
- `DTDD_API_KEY` ist als Umgebungsvariable in Netlify gesetzt (Production + Deploy Preview).

## Offen
- Nichts. Alle 6 Schritte abgeschlossen.

---
# Zusammenfassung aller Läufe

## Lauf 1 (Netlify-Umbau)
- `js/config.js`: TMDB-Key, DTDD-Übersetzungen, Export-Spalten, Proxy `/.netlify/functions/dtdd`.
- `netlify/functions/dtdd.js`, `netlify.toml`, `package.json`: DTDD-Proxy, Root-Rewrite.
- `js/api.js`: IMDb-ID/Regie/Reihen, `fetchTmdbCollection`, `fetchDtddTriggers`.
- `js/xlsx-handler.js`: Export-Konfigurator (xlsx/csv, Spaltenauswahl).
- `Filmsammlung.html`, `css/style.css`, `js/app.js`: Trigger-UI, Filter, Edit-Dialog, fehlende Filmreihen-Teile.

## Lauf 2
- Fehlende-Teile-Bereich ein-/ausklappbar (gemerkt in localStorage).
- Manueller DoesTheDogDie-Link im Edit-Dialog (`/media/<id>`), wird beim Neuladen genutzt.
- Sortierung nach Triggeranzahl (Dropdown, Spaltenkopf, Export); Sortier-Dropdown wirkt jetzt.

## Lauf 3
- `js/api.js`: `fetchDtddTriggers` löst per TMDB (en-US) `imdbId` + `englishTitle` auf; sendet englischen Titel, Originaltitel als `title2`.
- `netlify/functions/dtdd.js`: Reihenfolge IMDb → englischer Titel → Originaltitel (nie deutscher Titel); sicheres `itemType`-Parsing.
- Geprüft: Proxy-URL in config.js ist `/.netlify/functions/dtdd`.
- Hinweis: Es gibt keine `js/triggers.js`; Trigger-Logik liegt in `api.js`/`app.js`.

## Remaining / Next Steps
- [ ] Im Browser testen: Trigger laden (deutscher Film), manueller Link, Sortierung, Export.
- [ ] Prüfen, dass `DTDD_API_KEY` in Netlify gesetzt ist.

## Lauf 4
- `Filmsammlung.html`: „Trigger ausschließen“ ist jetzt klickbare Überschrift mit ▼/▲, Chips standardmäßig versteckt.
- `js/app.js`: `toggleTriggerFilter()`, Anzahl ausgeschlossener Trigger im Titel, z. B. `(3)`. Filterlogik unverändert.

## Lauf 5
- TMDB-Schlüssel: `js/config.js`, Variable `TMDB_DEFAULT_API_KEY` (einzige Stelle im Projekt).
- DoesTheDogDie läuft jetzt direkt aus dem Browser (`js/api.js`: `dtddGet`, `dtddUrl`, `fetchDtddTriggers`). Keine `/.netlify/functions/`-Aufrufe mehr; `DTDD_PROXY_URL` entfernt.
- Optionaler CORS-Proxy in den Einstellungen (`#dtdd-proxy-input`, localStorage `filmsammlung_dtdd_proxy`), Ziel-URL wird angehängt.
- Der DoesTheDogDie-Schlüssel muss in den Einstellungen eingetragen werden; der Server-Schlüssel entfällt.
- Request/Response-Terminal (`js/config.js`, `Filmsammlung.html`, `css/style.css`): Einstellung in localStorage `filmsammlung_terminal_enabled`, Log mit Leeren/Kopieren; Schlüssel werden geschwärzt.
- Protokolliert: „Fehlende Teile von Filmreihen prüfen“, „Trigger für alle Filme neu laden“, „Fehlende Infos neu laden“ (`js/app.js`: `*Impl` + Wrapper mit `runTerminalAction`).
- `netlify/functions/dtdd.js` wird nicht mehr aufgerufen; die Datei ist ungenutzt und kann entfernt werden.

## Lauf 6
- `Filmsammlung.html`: „Trigger ausschließen“ hat ein Suchfeld (`#trigger-search`). Die Chips sind in `#trigger-exclude-body` eingeklappt. Proxy-Feld mit Standard-Worker, Felder für Limit pro Minute und Monat, Monatsstatus und Zähler-Reset.
- `js/app.js`: `renderTriggerChips()` zeigt nur ausgeschlossene Trigger und Suchtreffers (max. 50), nie die ganze Liste. `populateTriggerFilter()` speichert die Zählung. Filterlogik unverändert. Neue Statustexte für `rate_limited` und `monthly_limit`. Die Trigger-Schleife bricht bei `monthly_limit` oder `rate_limited` ab.
- `js/config.js`: `DEFAULT_SETTINGS` mit `dtddProxyUrl` (`https://ddd-proxy.luca-mathias.workers.dev/?url=`), `dtddRequestsPerMinute` (10) und `dtddRequestsPerMonth` (1000). `getDtddProxyPrefix()` liest jetzt die Einstellung. Zusätzlich `saveDtddLimits()`.
- `js/api.js`: `dtddGet()` ist die einzige DoesTheDogDie-Anfrage. Sie setzt den Abstand zwischen Anfragen (60 s / Limit pro Minute), zählt Anfragen im Monatszähler `filmsammlung_dtdd_usage` (Monat, Zähler), wartet bei 429 nach `Retry-After` (Standard 60 s) und bricht bei erreichtem Monatslimit mit `monthly_limit` ab.
- `css/style.css`: Styles für das Suchfeld und die Gruppe ausgeschlossener Trigger.
- Der DoesTheDogDie-API-Schlüssel ist nicht im Code hinterlegt; er wird wie bisher in den Einstellungen eingetragen.

## Lauf 7
- **Keine API-Schlüssel mehr im Browser:** TMDB-Schlüssel (`TMDB_DEFAULT_API_KEY`), Eingabefelder für TMDB und DoesTheDogDie sowie alle `api_key`-/`X-API-KEY`-Header entfernt. Alte gespeicherte Schlüssel in localStorage werden beim Start gelöscht.
  - `js/config.js`: `TMDB_WORKER_URL` (`https://tmdb.luca-mathias.workers.dev/?path=`), `DTDD_WORKER_URL` (`https://ddd-proxy.luca-mathias.workers.dev/?url=`), `tmdbUrl()`. Proxy-Einstellung und Proxy-Feld entfernt, `hasTmdbKey()` entfernt.
  - `js/api.js`: alle TMDB-Aufrufe über `tmdbUrl()`, DoesTheDogDie über `dtddUrl()` (nur Worker). `resolveEnglishIds()` ermittelt IMDb-ID und englischen Titel über TMDB.
  - `Filmsammlung.html`: TMDB- und DoesTheDogDie-Schlüsselfelder sowie das Proxy-Feld entfernt. Button „🔍 Restliche Filme prüfen“ ergänzt.
- **Deutsche Trigger:** `DTDD_TOPIC_TRANSLATIONS_DE` um 34 häufige Themen ergänzt (`js/config.js`). `js/triggers.js` gibt es nicht; das Wörterbuch liegt in `js/config.js`. `getTriggerDisplay()` liefert für Anzeige, Filter, Badges und Tooltips immer das deutsche Label, auch für bereits gespeicherte gemischte Einträge (`js/app.js`).
- **Suche „Trigger ausschließen“:** Die Suche findet deutsche Labels und englische Bezeichnungen (`triggerAliases`). Chips zeigen deutsche Labels.
- **🔍 DTDD:** Der frühere Suchlink ist jetzt ein Button (`lookupDtdd`). Er ermittelt IMDb-ID und englischen Titel über TMDB neu, fragt DoesTheDogDie über den Worker ab (`?imdb=`, dann englischer Titel, dann Originaltitel), öffnet den Trigger-Dialog und protokolliert im Terminal.
- **Kontingent:** Die Anzeige zeigt verbleibende Anfragen (`Limit − verbraucht`) und zuletzt gesehene Rate-Limit-Header. „Restliche Filme prüfen“ (`checkRemainingMovies`) prüft noch nicht geprüfte Filme bis zum Monatsbudget. Das Limit von 10 pro Minute gilt weiter.
- **Offline-Bildcache:** neue Datei `sw.js` im Projektstamm. Sie speichert Filmbilder (image.tmdb.org) cache-first in `filmsammlung-images-v1` (max. 600 Einträge) und App-Dateien network-first mit Offline-Fallback. `js/config.js` registriert den Service Worker und blendet nicht ladbare Bilder aus. Banner und Backdrops gibt es in der App nicht.
- Offen: Der Worker muss den DoesTheDogDie-Schlüssel selbst anhängen, da der Browser keinen mehr sendet. Die Worker-Pfadform (`?path=` mit Query-String) wurde nicht gegen den Worker getestet. Die Schlüssel stehen noch in der Git-Historie und sollten rotiert werden. `netlify/functions/dtdd.js` ist ungenutzt.

## Lauf 8 (Cloudflare Worker Hardening, Translation Worker, Trigger-Konsolidierung & de-CH)
- **Cloudflare Worker Routing & Hardening:**
  - `js/config.js`: `TRUSTED_WORKER_ORIGINS` (`tmdb.luca-mathias.workers.dev`, `ddd-proxy.luca-mathias.workers.dev`, `translate.luca-mathias.workers.dev`), `assertTrustedWorkerUrl()` (erzwingt `https://` und vertrauenswürdige Origins), `workerFetch()` mit `AbortController`-Timeout (15 s), `referrerPolicy: 'strict-origin'`, `cache: 'no-store'`, `credentials: 'omit'`, `redirect: 'error'`.
  - Pfad- und Ziel-URL-Validierung in `tmdbUrl()` (`/3/...`) und `dtddUrl()` (`https://www.doesthedogdie.com/...`).
  - `redactUrl()` & `redactSensitiveText()` schwärzen sensible Parameter/Header vor jedem Terminal-Eintrag; `window.fetch`-Interceptor protokolliert TMDB, DoesTheDogDie und den Translation Worker im Terminal (`runTerminalAction`, `isTerminalEnabled`).
  - `worker_hardening.md` ergänzt: Referenz-Implementierung für Origin-Allowlisting, strikte Pfad-/Target-URL-/Payload-Validierung, CORS-Header und serverseitige Secrets für alle drei Workers.
- **Translation Worker (`https://translate.luca-mathias.workers.dev/`) & `localStorage`-Cache:**
  - `js/api.js`: `translateBatchViaWorker()` & `translateMissingDtddTopics()` senden noch nicht übersetzte Trigger-Themen gebündelt als `POST`-Batch (`{ texts, source: 'en', target: 'de-CH' }`, max. 50 pro Anfrage) an den Translation Worker.
  - `js/config.js` & `filmsammlung.html`: Persistenter Cache unter `filmsammlung_translations_v1` in `localStorage` inkl. `.json`-Export (`exportTranslationCache`), `.json`-Import (`importTranslationCache`) und Cache-Reset in den Einstellungen.
- **DoesTheDogDie Trigger-Konsolidierung:**
  - `js/config.js`: `DTDD_PARENT_RULES` und `resolveTriggerParentLabel()` fassen granulare Trigger derselben Kategorie zu übergeordneten Eltern-Triggern zusammen (z. B. **Tierleid**, **Tod & Verlust**, **Suizid & Selbstverletzung**, **Sexuelle Gewalt**, **Häusliche Gewalt & Missbrauch**, **Körperliche Gewalt & Waffen**, **Blut, Gore & Körperhorror**, **Psychische Gesundheit**, **Sucht & Substanzen**, **Diskriminierung & Mobbing**).
  - `js/app.js`: `getConsolidatedTriggers()` bündelt aktive Trigger in Tabellen-Badges, Filter-Suche (`#trigger-search`, `renderTriggerChips()`, `excludedTriggers`), Trigger-Sortierung (`triggers-asc`/`triggers-desc`) und `.xlsx`/`.csv`-Export (`js/xlsx-handler.js`). Alle zugrundeliegenden Einzeltrigger, Stimmen (`👍`/`👎`) und Kommentare bleiben in `#trigger-dialog` und `#edit-dialog` vollständig erhalten.
- **Schweizer Hochdeutsch (`de-CH`):**
  - `toSwissGerman()` konvertiert konsequent `ß` → `ss` in allen Trigger-Labels, `DTDD_TOPIC_TRANSLATIONS_DE`, Translation-Worker-Antworten, Cache-Importen und UI-Ausgaben. `filmsammlung.html` auf `lang="de-CH"`, doppelte `<option>` im Export-Sortierfeld bereinigt, `sw.js` auf `/filmsammlung.html` aktualisiert.

## Lauf 9 (Intelligenter Excel/CSV-Re-Import & Dry-Run-Vorschau)
- `js/api.js`: `fetchMovie()` und `fetchMovies()` unterstützen nun `options.fetchDtdd` (Standard `true`), um bei Bedarf DoesTheDogDie-Anfragen beim Import gezielt zu überspringen.
- `js/xlsx-handler.js`:
  - `parseImportFile()` erkennt Export-/Tabellen-Header automatisch (`detectImportColumnMap`), parst CSV-Zeilen sauber mit Anführungszeichen (`splitDelimitedLine`) und übernimmt vorhandene Metadaten (`Jahr`, `FSK`, `Genres`, `Regie`, `Laufzeit`, `Bewertung`, `Regal-Fach`, `Notiz`, `Triggerwarnungen`, `Trigger-Prüfstatus`, `DoesTheDogDie-Link`) lokal ohne API-Aufruf.
  - Dry-Run-Vorschau (`openImportPreviewDialog`, `renderImportPreviewTable`, `runConfirmedImport`) prüft Duplikate vorab, zeigt geschätzte TMDB/FSK- und DoesTheDogDie-Aufrufe gegen das Restbudget an und erlaubt Zeilenauswahl sowie das Überspringen unnötiger API-Abfragen.
- `filmsammlung.html` & `css/style.css`: Neues `#import-preview-dialog`-Modal im bestehenden Designsystem ergänzt.

## Lauf 10 (Adaptives Phone/Tablet/Desktop-Layout & Bearbeitungs-Dialog-Fix)
- `js/config.js`: `updateDeviceLayout()` setzt `data-device` (`phone`, `tablet`, `desktop`) und `data-orientation` (`portrait`, `landscape`) am `<html>`-Element dynamisch beim Start sowie bei `resize`/`orientationchange`.
- `css/style.css`:
  - `dialog` / `dialog[open]` (`margin: auto`, `display: flex; flex-direction: column`, `max-height: calc(100dvh - 24px)`), `#edit-form` (`grid-template-columns: repeat(2, minmax(0, 1fr))` bzw. `1fr` auf Phone, `flex: 1 1 auto; min-height: 0; overflow-y: auto`) und `min-width: 0` auf Grid-/Flex-Containern behoben das Zusammenfallen des Bearbeitungs-Dialogs zu einer schmalen Linie.
  - Responsive Layout-Stufen für **Phone** (`< 640px`: gestapelte Filmkarten statt winziger Tabellenspalten, 44px Touch-Ziele, `16px` Eingabefelder, vollbildnahe Dialoge), **Tablet** (`640px–1023px` bzw. `data-device="tablet"`: kompaktere Karten/Tabellen und angepasstes Hochformat-Aktionsraster) und **Desktop**.
- `app/src/main/java/com/example/MainActivity.kt`: `loadWithOverviewMode = false` (mit `useWideViewPort = true`), damit die Android-WebView im 1:1 CSS-Viewport rendert statt durch die breite Tabelle herauszuzoomen.

