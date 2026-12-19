// Filmsammlung - Mehrsprachigkeit (de-CH / en) & First-Run Sprachauswahl
// Speichert die Sprachwahl sofort unter localStorage['filmsammlung_lang'].
// Alle DOM-Zugriffe sind abgesichert, sodass fehlende Elemente niemals Fehler auslösen.

const STORAGE_KEY_LANG = 'filmsammlung_lang';
const SUPPORTED_LANGS = Object.freeze(['de-CH', 'en']);
const DEFAULT_LANG = 'de-CH';

const I18N_DICT = {
    'de-CH': {
        page_title: 'Filmsammlung - FSK-Kategorisierer',
        header_title: '🎬 Filmsammlung',
        header_subtitle: 'Filmtitel eingeben – FSK-Freigabe, Genre, Jahr und Triggerwarnungen (DoesTheDogDie) werden automatisch online gesucht. Sortieren, filtern, fehlende Teile von Filmreihen finden und als Excel/CSV exportieren.',

        add_section_title: 'Filme hinzufügen',
        titles_label: 'Filmtitel (einer pro Zeile)',
        titles_placeholder: 'Der König der Löwen\nTitanic (1997)\nInception\nDune (2021)',
        titles_hint: 'Tipp: Jahr in Klammern hinzufügen bei gleichnamigen Filmen.',
        btn_add_movies: '🔍 Suchen & hinzufügen',
        btn_scan_barcode: '📷 Barcode & QR scannen',
        btn_scan_barcode_title: 'DVD-, Blu-ray- oder QR-Code scannen',
        btn_import_xlsx: '📁 Liste importieren (.xlsx)',
        btn_export_xlsx: '📥 Als Excel exportieren',
        btn_export_csv: '📄 Als CSV exportieren',
        btn_save_json: '💾 Sammlung speichern (.json)',
        btn_load_json: '📤 Sammlung laden (.json)',

        filter_section_title: 'Filtern & Sortieren',
        search_placeholder: 'In der Liste suchen (Titel, Regie, Genre...)',
        filter_all_genres: 'Alle Genres',
        filter_all_shelves: 'Alle Regal-Fächer',
        group_none: 'Nicht gruppieren',
        group_fsk: 'Nach FSK gruppieren',
        group_genre: 'Nach Genre gruppieren',
        group_shelf: 'Nach Sortierung (Regal) gruppieren',
        filter_fsk_label: 'FSK filtern:',
        chip_all: 'Alle',
        sort_label: 'Sortieren:',
        sort_title_asc: 'Titel (A-Z)',
        sort_title_desc: 'Titel (Z-A)',
        sort_year_desc: 'Jahr (neueste zuerst)',
        sort_year_asc: 'Jahr (älteste zuerst)',
        sort_fsk_asc: 'FSK (niedrigste zuerst)',
        sort_shelf_asc: 'Sortierung (Regal-Fach)',
        sort_triggers_asc: 'Triggerwarnungen (wenigste zuerst)',
        sort_triggers_desc: 'Triggerwarnungen (meiste zuerst)',
        btn_random_movie: '🎲 Zufallsfilm',
        btn_random_movie_title: 'Zufälligen Film aus den aktuellen Filtern wählen',
        btn_print_list: '🖨️ Drucken / PDF',
        btn_print_list_title: 'Druck- / PDF-Ansicht konfigurieren (Auswahl, Spalten, Gruppierung)',
        btn_refetch_missing: '🔄 Fehlende Infos neu suchen',
        btn_remove_duplicates: '🔍 Duplikate entfernen',
        btn_clear_all: '🗑️ Liste leeren',

        trigger_exclude_title: 'Trigger ausschliessen',
        trigger_exclude_title_attr: 'Filme mit den ausgewählten Triggerwarnungen werden ausgeblendet',
        trigger_search_placeholder: 'Trigger suchen (z. B. Tierleid, Hund, Gewalt)…',
        trigger_none_yet: 'Noch keine Triggerwarnungen in der Sammlung gefunden.',
        trigger_reset: 'Auswahl zurücksetzen',

        toggle_expand_collapse: 'Ein-/Ausklappen',
        movie_list_title: 'Filmliste',
        th_select_all_aria: 'Alle sichtbaren Filme auswählen',
        th_image: 'Bild',
        th_title: 'Titel ↕',
        th_year: 'Jahr ↕',
        th_fsk: 'FSK ↕',
        th_genres: 'Genres',
        th_director: 'Regie',
        th_rating: 'Bewertung',
        th_shelf: 'Sortierung ↕',
        th_triggers: 'Triggerwarnungen (DoesTheDogDie) ↕',
        th_triggers_title: 'Klicken zum Sortieren nach Anzahl der konsolidierten Trigger. Von der DoesTheDogDie-Community bestätigte Triggerwarnungen',
        th_actions: 'Aktionen',
        empty_movies_row: 'Noch keine Filme hinzugefügt. Gib Titel oben ein oder importiere eine Datei.',

        series_section_title: '🎞️ Fehlende Teile von Filmreihen',
        series_scan_btn: '🔄 Filmreihen prüfen / aktualisieren',
        series_hint: 'Vergleicht deine Filme mit den vollständigen Filmreihen auf TMDB und zeigt fehlende, bereits erschienene Teile.',

        terminal_title: '🖥️ Request/Response-Terminal',
        btn_copy: '📋 Kopieren',
        btn_clear: '🧹 Leeren',

        settings_title: '⚙️ Einstellungen',
        settings_appearance: 'Erscheinungsbild',
        settings_language_label: 'Sprache:',
        settings_language_hint: 'Wird sofort gespeichert (Deutsch (Schweiz) oder English).',
        settings_theme_label: 'Design:',
        theme_auto: 'Automatisch (System)',
        theme_light: 'Hell',
        theme_dark: 'Dunkel',

        settings_sorting_grouping: 'Sortierung & Gruppierung',
        settings_shelf_label: 'Regal-Fächer (Sortierkategorien)',
        settings_shelf_hint: 'Klicke auf einen Namen zum Bearbeiten, + zum Hinzufügen, × zum Entfernen.',
        btn_add_shelf: '+ Neues Fach hinzufügen',
        settings_default_sort: 'Standard-Sortierung:',
        settings_default_group: 'Standard-Gruppierung:',
        settings_group_none: 'Nicht gruppieren',
        settings_group_fsk: 'Nach FSK',
        settings_group_genre: 'Nach Genre',
        settings_group_shelf: 'Nach Sortierung (Regal)',
        settings_unknown_fsk: 'Unbekannte FSK sortieren:',
        unknown_fsk_end: 'Am Ende',
        unknown_fsk_start: 'Am Anfang',
        unknown_fsk_middle: 'In der Mitte (als 99)',
        settings_sort_locale: 'Sortiersprache:',
        locale_de_ch: 'Deutsch (de-CH)',
        locale_en: 'Englisch',

        settings_import_export: 'Import & Export',
        settings_auto_sort: 'Nach Hinzufügen automatisch sortieren',
        settings_skip_header: 'Beim Import erste Zeile als Header überspringen',
        settings_import_col: 'Import-Spalte:',
        col_1: 'Spalte 1 (A)',
        col_2: 'Spalte 2 (B)',
        col_3: 'Spalte 3 (C)',
        settings_export_scope: 'Export-Bereich:',
        scope_all_movies: 'Alle Filme',
        scope_filtered_movies: 'Nur gefilterte Filme',
        settings_export_sort: 'Export-Sortierung:',
        sort_shelf_short: 'Regal-Fach',
        sort_triggers_desc_short: 'Trigger (meiste zuerst)',
        sort_triggers_asc_short: 'Trigger (wenigste zuerst)',
        settings_duplicate_action: 'Bei Duplikaten:',
        dup_skip: 'Überspringen',
        dup_replace: 'Ersetzen',

        settings_api_perf: 'API & Leistung',
        settings_metadata_source: 'Bevorzugte Datenquelle:',
        meta_auto: 'Automatisch (TMDB → Wikidata)',
        meta_tmdb: 'Nur TMDB',
        meta_wikidata: 'Nur Wikidata',
        settings_request_delay: 'Pause zwischen Anfragen (ms):',
        delay_fast: 'Schnell (100ms)',
        delay_normal: 'Normal (300ms)',
        delay_slow: 'Langsam (500ms)',
        settings_auto_refetch: 'Fehlende FSK-Daten automatisch nachsuchen',

        settings_dev_log: 'Entwickler-Protokoll',
        settings_terminal_check: 'Request/Response-Terminal anzeigen (TMDB, DoesTheDogDie, Übersetzungen)',

        settings_dtdd_title: 'DoesTheDogDie (Triggerwarnungen)',
        settings_dtdd_per_min: 'Max. Anfragen pro Minute:',
        settings_dtdd_per_month: 'Max. Anfragen pro Monat:',
        btn_reset_month_counter: 'Monatszähler zurücksetzen',
        btn_reload_all_triggers: '🔄 Trigger für alle Filme neu laden',
        btn_check_remaining: '🔍 Restliche Filme prüfen',
        settings_trans_cache_title: 'Trigger-Übersetzungscache (de-CH)',
        btn_export_trans: '💾 Übersetzungen exportieren (.json)',
        btn_import_trans: '📤 Übersetzungen importieren (.json)',
        btn_clear_cache: '🧹 Cache leeren',

        tmdb_link_title: '🔗 Direkter TMDB-Link',
        tmdb_link_desc: 'Falls die normale Suche keinen Film findet, kannst du hier einen direkten TMDB-Film-Link eingeben:',
        btn_add_single_movie: 'Film hinzufügen',
        tmdb_link_hint: 'Kopiere den Link von themoviedb.org und füge ihn hier ein.',

        sync_section_title: '☁️ Konto & Cloud-Sync',
        footer_tmdb_disclaimer: 'Diese App nutzt die TMDB-API, wird jedoch weder von TMDB unterstützt noch zertifiziert.',
        footer_privacy: 'Datenschutzerklärung',
        footer_delete_account: 'Konto löschen',
        footer_legal_aria: 'Rechtliche Hinweise',

        edit_title_heading: 'Film bearbeiten',
        edit_label_title: 'Titel',
        edit_label_year: 'Jahr',
        edit_label_fsk: 'FSK',
        edit_fsk_unknown: 'unbekannt',
        edit_label_genres: 'Genres (kommagetrennt)',
        edit_label_director: 'Regie',
        edit_label_shelf: 'Sortierung (Regal-Fach)',
        edit_shelf_none: 'Nicht zugeordnet',
        edit_shelf_hint: 'Wähle das Fach, in das die physische Disc gehört.',
        edit_label_note: 'Notiz / eigene Kategorie',
        edit_triggers_legend: 'Triggerwarnungen (DoesTheDogDie)',
        edit_triggers_hint: 'Häkchen entfernen, um falsch-positive Trigger auszublenden.',
        edit_custom_triggers_label: 'Eigene Trigger-Hinweise (kommagetrennt)',
        edit_custom_triggers_placeholder: 'z. B. Schulkonflikt, Trennung der Eltern',
        edit_dtdd_url_label: 'DoesTheDogDie-Link manuell festlegen (optional)',
        edit_reload_triggers: '🔄 Trigger von DoesTheDogDie neu laden',
        edit_dtdd_link: 'Auf DoesTheDogDie ansehen ↗',
        edit_triggers_checked: 'Trigger manuell geprüft',

        btn_cancel: 'Abbrechen',
        btn_save: 'Speichern',
        btn_close: 'Schliessen',

        trigger_dialog_title: 'Triggerwarnungen',
        trigger_dialog_open_dtdd: 'Auf DoesTheDogDie öffnen ↗',

        export_dialog_title: '📥 Export- & Druck-Konfigurator',
        export_legend_format: 'Ausgabeformat',
        export_format_csv: 'CSV (.csv, Semikolon)',
        export_format_pdf: '🖨️ Drucken / PDF',
        export_legend_scope: 'Auswahl / Bereich',
        export_scope_filtered: 'Nur aktuell gefilterte Filme',
        export_scope_selected: 'Nur ausgewählte Filme',
        export_legend_sort: 'Sortierung',
        export_pdf_options: 'Druck- & PDF-Optionen',
        export_group_label: 'Gruppierung:',
        export_pdf_posters: 'Poster-Vorschaubilder mitdrucken',
        export_legend_columns: 'Spalten / Informationen auswählen',
        btn_select_all: 'Alle auswählen',
        btn_select_none: 'Keine auswählen',
        btn_download: '⬇️ Herunterladen',

        import_dialog_title: '📁 Import-Vorschau (Smart-Import)',
        import_legend_api: 'API-Sparoptionen',
        import_opt_fetch_missing: 'TMDB/FSK nur für unvollständige Zeilen laden (vollständige lokal übernehmen)',
        import_opt_fetch_dtdd: 'DoesTheDogDie-Trigger zusätzlich abrufen (nur wenn in Datei fehlend)',
        import_opt_skip_duplicates: 'Bereits vorhandene Duplikate überspringen',
        import_th_title: 'Titel',
        import_th_year: 'Jahr',
        import_th_fsk: 'FSK',
        import_th_shelf: 'Regal-Fach',
        import_th_triggers: 'Trigger',
        import_th_status: 'Status',
        btn_start_import: '⬇️ Import starten',

        account_dialog_title: '👤 Konto & Anmeldung',
        groups_dialog_title: '👥 Gruppen, Einladungen & Rechte',
        random_dialog_title: '🎲 Zufallsfilm',
        btn_reroll: '🎲 Neu würfeln',
        btn_edit_details: '✏️ Bearbeiten / Details',

        barcode_dialog_title: 'Barcode / QR-Code',
        barcode_btn_copy: '📋 Kopieren',
        barcode_btn_paste: '📋 Einfügen',
        barcode_title_label: 'Filmtitel für deine Sammlung:',
        barcode_title_placeholder: 'z. B. Der Herr der Ringe (2001)',
        barcode_title_hint: 'Tipp: Filmtitel prüfen oder anpassen. Jahr in Klammern hilft bei gleichnamigen Filmen.',
        barcode_btn_google: '🔍 In Google nach Code suchen',
        barcode_btn_amazon: '🛒 Auf Amazon suchen',
        barcode_btn_rescan: '📷 Erneut scannen',
        barcode_batch_label: '📦 Stapel-Scan (nach Speichern sofort nächsten scannen)',
        barcode_batch_scanned: '{count} gescannt',
        barcode_submit_single: '🎬 Film hinzufügen',
        barcode_submit_batch: '🎬 Speichern & Weiter',
        barcode_cancel_finish: 'Fertig / Beenden',

        bulk_selected_suffix: 'ausgewählt',
        bulk_clear_selection: '✕ Auswahl aufheben',
        bulk_shelf_label: 'Regal-Fach:',
        bulk_unchanged: 'Unverändert',
        bulk_new_shelf_placeholder: 'Neues Fach...',
        bulk_fsk_label: 'FSK:',
        bulk_note_label: 'Notiz:',
        bulk_note_append: 'Anhängen',
        bulk_note_replace: 'Ersetzen',
        bulk_note_placeholder: 'Notiztext...',
        bulk_btn_print: '🖨️ Auswahl drucken / PDF',
        bulk_btn_apply: '✓ Änderungen anwenden',
        bulk_btn_dtdd: '🔄 Trigger neu laden',

        toast_setting_saved: 'Einstellung gespeichert: {key}',
        toast_language_saved: 'Sprache geändert: Deutsch (Schweiz)',

        onboarding_continue: 'Weiter',
        onboarding_skip: 'Überspringen (de-CH behalten)',

        dtdd_note_prefix: 'Triggerwarnungen stammen von der Community auf ',
        dtdd_note_suffix: '. Abfragen und de-CH Übersetzungen laufen ausschliesslich über abgesicherte Cloudflare Workers.',
        dtdd_usage_status: 'Verbleibend diesen Monat: {remaining} von {limit} Anfragen (verbraucht: {used}) · max. {perMin} pro Minute',
        dtdd_monthly_limit_reached: ' – Monatslimit erreicht.',
        dtdd_rate_limit_info: 'Rate-Limit-Info: {info}',
        toast_dtdd_counter_reset: 'DoesTheDogDie-Monatszähler zurückgesetzt',
        dtdd_check_remaining_done: '{checked} Filme geprüft{stopped}. Verbleibend diesen Monat: {left} Anfragen.',
        dtdd_check_remaining_stopped: ' (abgebrochen: {reason})',
        trans_cache_status: 'Gespeicherte de-CH Übersetzungen im Browser-Cache: {count}',

        filter_shelf_none: 'Nicht zugeordnet',
        no_movies_match_filters: 'Keine Filme entsprechen den Filtern.',
        fsk_unknown_review: 'Unbekannt / Prüfung',
        group_no_genre: 'Kein Genre',
        bulk_shelf_custom_option: '+ Eigenes Fach eingeben...',
        stats_unknown: 'Unbekannt',
        stats_total_movies: 'Filme gesamt',
        history_added: 'Hinzugefügt',
        history_edited: 'Bearbeitet',
        history_title_attr: '{action} am {date}',
        row_select_aria: '{title} auswählen',
        action_edit: 'Bearbeiten',
        action_delete: 'Löschen',

        trigger_chip_show_again: 'Wieder einblenden',
        trigger_chip_hide: 'Filme mit diesem Trigger ausblenden',
        trigger_search_hint_count: 'Trigger suchen, um sie auszuschliessen ({count} verfügbar).',
        trigger_excluded_label: 'Ausgeschlossen (klicken zum Entfernen):',
        trigger_no_matches: 'Keine Treffer für „{query}“.',

        series_part_label: 'Teil {num}: {title}',
        series_all_complete_count: '✅ Alle erkannten Filmreihen in deiner Sammlung sind vollständig. ({count} {noun} geprüft)',
        series_noun_one: 'Reihe',
        series_noun_many: 'Reihen',
        series_none_detected: 'Noch keine Filmreihen erkannt. Klicke auf „🔄 Filmreihen prüfen / aktualisieren“, um bestehende Filme mit TMDB abzugleichen.',
        series_all_complete: 'Alle erkannten Filmreihen in deiner Sammlung sind vollständig.',
        series_add_part_btn: '➕ Hinzufügen',
        series_upcoming_label: 'Noch nicht erschienen:',
        series_progress_badge: '{owned} von {released} Teilen vorhanden',
        series_owned_label: 'Vorhandene Teile:',
        series_missing_label: 'Fehlende Teile:',

        sync_summary_local: '· Nur lokal',
        sync_pill_local: '💾 Nur lokal',
        sync_status_logged_out: 'Nicht angemeldet · Melde dich an für automatische Synchronisation zwischen allen Geräten (ohne Gruppe nötig)',
        sync_btn_sync_now: '🔄 Mit Cloud synchronisieren',
        sync_btn_syncing: '⏳ Synchronisiere…',
        sync_btn_register: '👤 Konto erstellen',
        sync_btn_login: '🔓 Anmelden',
        sync_pill_personal_cloud: '☁️ Persönliche Cloud',
        sync_group_fallback: 'Gruppe',
        sync_remote_changes_title: 'Ein Gruppenmitglied hat Änderungen vorgenommen – jetzt aktualisieren',
        sync_remote_changes_btn: '🔔 Neue Änderungen – Aktualisieren',
        sync_btn_groups: '👥 Gruppen & Rechte',
        sync_btn_account: '👤 Konto',
        sync_readonly_prefix: 'Nur-Lesen-Modus:',
        sync_readonly_text: 'In der Gruppe „{group}“ hast du nur Lese-Rechte. Filtern, Suchen und Exportieren bleiben verfügbar.',
        role_head: '👑 Group Head',
        role_co_head: '🛡️ Co-Head',
        role_editor: '✏️ Bearbeiten',
        role_viewer: '👁️ Nur ansehen'
    },
    'en': {
        page_title: 'Filmsammlung - Age Rating & Collection Manager',
        header_title: '🎬 Filmsammlung',
        header_subtitle: 'Enter movie titles – FSK age ratings, genres, release year and trigger warnings (DoesTheDogDie) are fetched automatically. Sort, filter, find missing series entries and export to Excel/CSV.',

        add_section_title: 'Add Movies',
        titles_label: 'Movie titles (one per line)',
        titles_placeholder: 'The Lion King\nTitanic (1997)\nInception\nDune (2021)',
        titles_hint: 'Tip: Add the release year in brackets for movies sharing the same title.',
        btn_add_movies: '🔍 Search & Add',
        btn_scan_barcode: '📷 Scan Barcode & QR',
        btn_scan_barcode_title: 'Scan DVD, Blu-ray or QR code',
        btn_import_xlsx: '📁 Import list (.xlsx)',
        btn_export_xlsx: '📥 Export as Excel',
        btn_export_csv: '📄 Export as CSV',
        btn_save_json: '💾 Save collection (.json)',
        btn_load_json: '📤 Load collection (.json)',

        filter_section_title: 'Filter & Sort',
        search_placeholder: 'Search list (title, director, genre...)',
        filter_all_genres: 'All genres',
        filter_all_shelves: 'All shelves',
        group_none: 'Do not group',
        group_fsk: 'Group by FSK',
        group_genre: 'Group by genre',
        group_shelf: 'Group by shelf',
        filter_fsk_label: 'Filter FSK:',
        chip_all: 'All',
        sort_label: 'Sort:',
        sort_title_asc: 'Title (A-Z)',
        sort_title_desc: 'Title (Z-A)',
        sort_year_desc: 'Year (newest first)',
        sort_year_asc: 'Year (oldest first)',
        sort_fsk_asc: 'FSK (lowest first)',
        sort_shelf_asc: 'Sorting (shelf)',
        sort_triggers_asc: 'Trigger warnings (fewest first)',
        sort_triggers_desc: 'Trigger warnings (most first)',
        btn_random_movie: '🎲 Random Movie',
        btn_print_list: '🖨️ Print / PDF',
        btn_random_movie_title: 'Pick a random movie from the current filters',
        btn_print_list_title: 'Configure print / PDF layout (selection, columns, grouping)',
        btn_refetch_missing: '🔄 Refetch missing info',
        btn_remove_duplicates: '🔍 Remove duplicates',
        btn_clear_all: '🗑️ Clear list',

        trigger_exclude_title: 'Exclude triggers',
        trigger_exclude_title_attr: 'Movies matching the selected trigger warnings will be hidden',
        trigger_search_placeholder: 'Search triggers (e.g. animal harm, dog, violence)…',
        trigger_none_yet: 'No trigger warnings found in your collection yet.',
        trigger_reset: 'Reset selection',

        toggle_expand_collapse: 'Expand / Collapse',
        movie_list_title: 'Movie List',
        th_select_all_aria: 'Select all visible movies',
        th_image: 'Poster',
        th_title: 'Title ↕',
        th_year: 'Year ↕',
        th_fsk: 'FSK ↕',
        th_genres: 'Genres',
        th_director: 'Director',
        th_rating: 'Rating',
        th_shelf: 'Shelf ↕',
        th_triggers: 'Trigger Warnings (DoesTheDogDie) ↕',
        th_triggers_title: 'Click to sort by number of consolidated triggers. Community-confirmed warnings from DoesTheDogDie',
        th_actions: 'Actions',
        empty_movies_row: 'No movies added yet. Enter titles above or import a file.',

        series_section_title: '🎞️ Missing Series Parts',
        series_scan_btn: '🔄 Check / Refresh series',
        series_hint: 'Compares your movies against complete collections on TMDB and highlights missing released entries.',

        terminal_title: '🖥️ Request/Response Terminal',
        btn_copy: '📋 Copy',
        btn_clear: '🧹 Clear',

        settings_title: '⚙️ Settings',
        settings_appearance: 'Appearance',
        settings_language_label: 'Language:',
        settings_language_hint: 'Saved immediately (Deutsch (Schweiz) or English).',
        settings_theme_label: 'Theme:',
        theme_auto: 'Automatic (System)',
        theme_light: 'Light',
        theme_dark: 'Dark',

        settings_sorting_grouping: 'Sorting & Grouping',
        settings_shelf_label: 'Shelves (sorting categories)',
        settings_shelf_hint: 'Click a name to edit, + to add, × to remove.',
        btn_add_shelf: '+ Add new shelf',
        settings_default_sort: 'Default sort:',
        settings_default_group: 'Default grouping:',
        settings_group_none: 'Do not group',
        settings_group_fsk: 'By FSK',
        settings_group_genre: 'By genre',
        settings_group_shelf: 'By shelf',
        settings_unknown_fsk: 'Sort unknown FSK:',
        unknown_fsk_end: 'At the end',
        unknown_fsk_start: 'At the beginning',
        unknown_fsk_middle: 'In the middle (as 99)',
        settings_sort_locale: 'Sort locale:',
        locale_de_ch: 'Deutsch (de-CH)',
        locale_en: 'English',

        settings_import_export: 'Import & Export',
        settings_auto_sort: 'Automatically sort after adding',
        settings_skip_header: 'Skip first row as header when importing',
        settings_import_col: 'Import column:',
        col_1: 'Column 1 (A)',
        col_2: 'Column 2 (B)',
        col_3: 'Column 3 (C)',
        settings_export_scope: 'Export scope:',
        scope_all_movies: 'All movies',
        scope_filtered_movies: 'Filtered movies only',
        settings_export_sort: 'Export sort:',
        sort_shelf_short: 'Shelf',
        sort_triggers_desc_short: 'Triggers (most first)',
        sort_triggers_asc_short: 'Triggers (fewest first)',
        settings_duplicate_action: 'On duplicates:',
        dup_skip: 'Skip',
        dup_replace: 'Replace',

        settings_api_perf: 'API & Performance',
        settings_metadata_source: 'Preferred data source:',
        meta_auto: 'Automatic (TMDB → Wikidata)',
        meta_tmdb: 'TMDB only',
        meta_wikidata: 'Wikidata only',
        settings_request_delay: 'Delay between requests (ms):',
        delay_fast: 'Fast (100ms)',
        delay_normal: 'Normal (300ms)',
        delay_slow: 'Slow (500ms)',
        settings_auto_refetch: 'Automatically refetch missing FSK data',

        settings_dev_log: 'Developer Log',
        settings_terminal_check: 'Show Request/Response terminal (TMDB, DoesTheDogDie, translations)',

        settings_dtdd_title: 'DoesTheDogDie (Trigger Warnings)',
        settings_dtdd_per_min: 'Max requests per minute:',
        settings_dtdd_per_month: 'Max requests per month:',
        btn_reset_month_counter: 'Reset monthly counter',
        btn_reload_all_triggers: '🔄 Reload triggers for all movies',
        btn_check_remaining: '🔍 Check remaining movies',
        settings_trans_cache_title: 'Trigger translation cache (de-CH)',
        btn_export_trans: '💾 Export translations (.json)',
        btn_import_trans: '📤 Import translations (.json)',
        btn_clear_cache: '🧹 Clear cache',

        tmdb_link_title: '🔗 Direct TMDB Link',
        tmdb_link_desc: 'If the regular search cannot find a movie, paste a direct TMDB movie link here:',
        btn_add_single_movie: 'Add Movie',
        tmdb_link_hint: 'Copy the URL from themoviedb.org and paste it here.',

        sync_section_title: '☁️ Account & Cloud Sync',
        footer_tmdb_disclaimer: 'This app uses the TMDB API but is not endorsed or certified by TMDB.',
        footer_privacy: 'Privacy Policy',
        footer_delete_account: 'Delete Account',
        footer_legal_aria: 'Legal information',

        edit_title_heading: 'Edit Movie',
        edit_label_title: 'Title',
        edit_label_year: 'Year',
        edit_label_fsk: 'FSK',
        edit_fsk_unknown: 'unknown',
        edit_label_genres: 'Genres (comma-separated)',
        edit_label_director: 'Director',
        edit_label_shelf: 'Shelf',
        edit_shelf_none: 'Unassigned',
        edit_shelf_hint: 'Choose the shelf where the physical disc belongs.',
        edit_label_note: 'Note / custom category',
        edit_triggers_legend: 'Trigger Warnings (DoesTheDogDie)',
        edit_triggers_hint: 'Uncheck to hide false-positive triggers.',
        edit_custom_triggers_label: 'Custom trigger notes (comma-separated)',
        edit_custom_triggers_placeholder: 'e.g. school conflict, divorce',
        edit_dtdd_url_label: 'Set DoesTheDogDie link manually (optional)',
        edit_reload_triggers: '🔄 Reload triggers from DoesTheDogDie',
        edit_dtdd_link: 'View on DoesTheDogDie ↗',
        edit_triggers_checked: 'Triggers manually verified',

        btn_cancel: 'Cancel',
        btn_save: 'Save',
        btn_close: 'Close',

        trigger_dialog_title: 'Trigger Warnings',
        trigger_dialog_open_dtdd: 'Open on DoesTheDogDie ↗',

        export_dialog_title: '📥 Export & Print Configurator',
        export_legend_format: 'Output format',
        export_format_csv: 'CSV (.csv, semicolon)',
        export_format_pdf: '🖨️ Print / PDF',
        export_legend_scope: 'Selection / Scope',
        export_scope_filtered: 'Filtered movies only',
        export_scope_selected: 'Selected movies only',
        export_legend_sort: 'Sorting',
        export_pdf_options: 'Print & PDF Options',
        export_group_label: 'Grouping:',
        export_pdf_posters: 'Include poster thumbnails',
        export_legend_columns: 'Choose columns / information',
        btn_select_all: 'Select all',
        btn_select_none: 'Select none',
        btn_download: '⬇️ Download',

        import_dialog_title: '📁 Import Preview (Smart Import)',
        import_legend_api: 'API saving options',
        import_opt_fetch_missing: 'Only fetch TMDB/FSK for incomplete rows (keep complete rows local)',
        import_opt_fetch_dtdd: 'Also fetch DoesTheDogDie triggers (only if missing in file)',
        import_opt_skip_duplicates: 'Skip existing duplicates',
        import_th_title: 'Title',
        import_th_year: 'Year',
        import_th_fsk: 'FSK',
        import_th_shelf: 'Shelf',
        import_th_triggers: 'Triggers',
        import_th_status: 'Status',
        btn_start_import: '⬇️ Start import',

        account_dialog_title: '👤 Account & Sign In',
        groups_dialog_title: '👥 Groups, Invites & Permissions',
        random_dialog_title: '🎲 Random Movie',
        btn_reroll: '🎲 Reroll',
        btn_edit_details: '✏️ Edit / Details',

        barcode_dialog_title: 'Barcode / QR Code',
        barcode_btn_copy: '📋 Copy',
        barcode_btn_paste: '📋 Paste',
        barcode_title_label: 'Movie title for your collection:',
        barcode_title_placeholder: 'e.g. The Lord of the Rings (2001)',
        barcode_title_hint: 'Tip: Review or edit the title. Adding the year in brackets helps match remakes.',
        barcode_btn_google: '🔍 Search code on Google',
        barcode_btn_amazon: '🛒 Search on Amazon',
        barcode_btn_rescan: '📷 Scan again',
        barcode_batch_label: '📦 Batch scan (scan next immediately after saving)',
        barcode_batch_scanned: '{count} scanned',
        barcode_submit_single: '🎬 Add Movie',
        barcode_submit_batch: '🎬 Save & Next',
        barcode_cancel_finish: 'Done / Finish',

        bulk_selected_suffix: 'selected',
        bulk_clear_selection: '✕ Clear selection',
        bulk_shelf_label: 'Shelf:',
        bulk_unchanged: 'Unchanged',
        bulk_new_shelf_placeholder: 'New shelf...',
        bulk_fsk_label: 'FSK:',
        bulk_note_label: 'Note:',
        bulk_note_append: 'Append',
        bulk_note_replace: 'Replace',
        bulk_note_placeholder: 'Note text...',
        bulk_btn_print: '🖨️ Print / PDF selection',
        bulk_btn_apply: '✓ Apply changes',
        bulk_btn_dtdd: '🔄 Reload triggers',

        toast_setting_saved: 'Setting saved: {key}',
        toast_language_saved: 'Language changed: English',

        onboarding_continue: 'Continue',
        onboarding_skip: 'Skip (keep de-CH)',

        dtdd_note_prefix: 'Trigger warnings come from the community on ',
        dtdd_note_suffix: '. Queries and de-CH translations run exclusively through secured Cloudflare Workers.',
        dtdd_usage_status: 'Remaining this month: {remaining} of {limit} requests (used: {used}) · max. {perMin} per minute',
        dtdd_monthly_limit_reached: ' – Monthly limit reached.',
        dtdd_rate_limit_info: 'Rate limit info: {info}',
        toast_dtdd_counter_reset: 'DoesTheDogDie monthly counter reset',
        dtdd_check_remaining_done: '{checked} movies checked{stopped}. Remaining this month: {left} requests.',
        dtdd_check_remaining_stopped: ' (stopped: {reason})',
        trans_cache_status: 'Saved de-CH translations in browser cache: {count}',

        filter_shelf_none: 'Unassigned',
        no_movies_match_filters: 'No movies match the current filters.',
        fsk_unknown_review: 'Unknown / Review',
        group_no_genre: 'No genre',
        bulk_shelf_custom_option: '+ Enter custom shelf...',
        stats_unknown: 'Unknown',
        stats_total_movies: 'total movies',
        history_added: 'Added',
        history_edited: 'Edited',
        history_title_attr: '{action} on {date}',
        row_select_aria: 'Select {title}',
        action_edit: 'Edit',
        action_delete: 'Delete',

        trigger_chip_show_again: 'Show again',
        trigger_chip_hide: 'Hide movies with this trigger',
        trigger_search_hint_count: 'Search triggers to exclude them ({count} available).',
        trigger_excluded_label: 'Excluded (click to remove):',
        trigger_no_matches: 'No matches for "{query}".',

        series_part_label: 'Part {num}: {title}',
        series_all_complete_count: '✅ All detected movie series in your collection are complete. ({count} {noun} checked)',
        series_noun_one: 'series',
        series_noun_many: 'series',
        series_none_detected: 'No movie series detected yet. Click "🔄 Check / Refresh series" to match existing movies with TMDB.',
        series_all_complete: 'All detected movie series in your collection are complete.',
        series_add_part_btn: '➕ Add',
        series_upcoming_label: 'Not released yet:',
        series_progress_badge: '{owned} of {released} parts owned',
        series_owned_label: 'Owned parts:',
        series_missing_label: 'Missing parts:',

        sync_summary_local: '· Local only',
        sync_pill_local: '💾 Local only',
        sync_status_logged_out: 'Not signed in · Sign in for automatic sync across all devices (no group required)',
        sync_btn_sync_now: '🔄 Sync with cloud',
        sync_btn_syncing: '⏳ Syncing…',
        sync_btn_register: '👤 Create account',
        sync_btn_login: '🔓 Sign in',
        sync_pill_personal_cloud: '☁️ Personal cloud',
        sync_group_fallback: 'Group',
        sync_remote_changes_title: 'A group member made changes – refresh now',
        sync_remote_changes_btn: '🔔 New changes – Refresh',
        sync_btn_groups: '👥 Groups & Permissions',
        sync_btn_account: '👤 Account',
        sync_readonly_prefix: 'Read-only mode:',
        sync_readonly_text: 'In group "{group}", you have read-only access. Filtering, searching and exporting remain available.',
        role_head: '👑 Group Head',
        role_co_head: '🛡️ Co-Head',
        role_editor: '✏️ Editor',
        role_viewer: '👁️ Viewer'
    }
};

function normalizeAppLang(raw) {
    const val = String(raw || '').trim().toLowerCase();
    if (val === 'en' || val.startsWith('en-')) return 'en';
    if (val === 'de-ch' || val === 'de' || val.startsWith('de-')) return 'de-CH';
    return DEFAULT_LANG;
}

function getSavedAppLanguage() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY_LANG);
        if (stored && SUPPORTED_LANGS.includes(stored)) return stored;
        if (stored) return normalizeAppLang(stored);
    } catch (e) {}
    return null;
}

function getAppLanguage() {
    return getSavedAppLanguage() || DEFAULT_LANG;
}

function t(key, fallback, vars) {
    const lang = getAppLanguage();
    const table = I18N_DICT[lang] || I18N_DICT[DEFAULT_LANG];
    let text = (table && Object.prototype.hasOwnProperty.call(table, key))
        ? table[key]
        : (I18N_DICT[DEFAULT_LANG] && Object.prototype.hasOwnProperty.call(I18N_DICT[DEFAULT_LANG], key)
            ? I18N_DICT[DEFAULT_LANG][key]
            : (fallback !== undefined ? fallback : key));

    if (vars && typeof vars === 'object') {
        for (const [k, v] of Object.entries(vars)) {
            text = String(text).replaceAll(`{${k}}`, String(v));
        }
    }

    if (lang === 'de-CH' && typeof toSwissGerman === 'function') {
        text = toSwissGerman(text);
    }
    return text;
}

function applyTranslations(langOverride) {
    const lang = langOverride ? normalizeAppLang(langOverride) : getAppLanguage();
    const table = I18N_DICT[lang] || I18N_DICT[DEFAULT_LANG];

    try {
        document.documentElement.lang = lang;
    } catch (e) {}

    try {
        const pageTitle = table.page_title || I18N_DICT[DEFAULT_LANG].page_title;
        if (pageTitle) document.title = pageTitle;
    } catch (e) {}

    try {
        document.querySelectorAll('[data-i18n]').forEach(el => {
            if (!el) return;
            const key = el.getAttribute('data-i18n');
            if (!key) return;
            const val = table[key] ?? I18N_DICT[DEFAULT_LANG][key];
            if (val !== undefined) el.textContent = val;
        });

        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            if (!el) return;
            const key = el.getAttribute('data-i18n-placeholder');
            if (!key) return;
            const val = table[key] ?? I18N_DICT[DEFAULT_LANG][key];
            if (val !== undefined) el.setAttribute('placeholder', val);
        });

        document.querySelectorAll('[data-i18n-title]').forEach(el => {
            if (!el) return;
            const key = el.getAttribute('data-i18n-title');
            if (!key) return;
            const val = table[key] ?? I18N_DICT[DEFAULT_LANG][key];
            if (val !== undefined) el.setAttribute('title', val);
        });

        document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
            if (!el) return;
            const key = el.getAttribute('data-i18n-aria-label');
            if (!key) return;
            const val = table[key] ?? I18N_DICT[DEFAULT_LANG][key];
            if (val !== undefined) el.setAttribute('aria-label', val);
        });
    } catch (e) {
        console.warn('i18n apply error:', e);
    }

    try {
        const langSelect = document.getElementById('language-select');
        if (langSelect && langSelect.value !== lang) {
            langSelect.value = lang;
        }
    } catch (e) {}

    const dynamicRefreshers = [
        () => { if (typeof updateDtddUsageStatus === 'function') updateDtddUsageStatus(); },
        () => { if (typeof updateTranslationCacheStatus === 'function') updateTranslationCacheStatus(); },
        () => { if (typeof populateBulkShelfSelect === 'function') populateBulkShelfSelect(); },
        () => {
            if (typeof applyFilters === 'function'
                && document.getElementById('search-input')
                && document.getElementById('genre-filter')
                && document.getElementById('group-by')) {
                applyFilters();
            } else {
                if (typeof populateShelfFilter === 'function') populateShelfFilter();
                if (typeof renderTable === 'function') renderTable();
                if (typeof updateStats === 'function') updateStats();
                if (typeof renderTriggerChips === 'function') renderTriggerChips();
                if (typeof renderSeriesSection === 'function') renderSeriesSection();
            }
        },
        () => { if (typeof renderSyncBar === 'function') renderSyncBar(); },
        () => { if (typeof updateBatchModeUI === 'function') updateBatchModeUI(); }
    ];
    for (const run of dynamicRefreshers) {
        try { run(); } catch (e) {}
    }
}

function setAppLanguage(lang, options = {}) {
    const normalized = normalizeAppLang(lang);
    const shouldPersist = options.persist !== false;

    if (shouldPersist) {
        try {
            localStorage.setItem(STORAGE_KEY_LANG, normalized);
        } catch (e) {
            console.warn('Could not persist language preference:', e);
        }
    }

    applyTranslations(normalized);

    if (options.showToast !== false && typeof showToast === 'function') {
        const msg = (I18N_DICT[normalized] && I18N_DICT[normalized].toast_language_saved)
            || 'Sprache geändert';
        showToast(msg);
    }
}

let pendingOnboardingLang = DEFAULT_LANG;

function updateOnboardingLanguageButtons(selectedLang) {
    const clean = normalizeAppLang(selectedLang);
    pendingOnboardingLang = clean;

    const btnDe = document.getElementById('onboarding-lang-de-ch');
    const btnEn = document.getElementById('onboarding-lang-en');
    const confirmBtn = document.getElementById('onboarding-lang-confirm');
    const skipBtn = document.getElementById('onboarding-lang-skip');

    if (btnDe) {
        btnDe.classList.toggle('active', clean === 'de-CH');
        btnDe.setAttribute('aria-pressed', clean === 'de-CH' ? 'true' : 'false');
    }
    if (btnEn) {
        btnEn.classList.toggle('active', clean === 'en');
        btnEn.setAttribute('aria-pressed', clean === 'en' ? 'true' : 'false');
    }
    if (confirmBtn) {
        confirmBtn.textContent = clean === 'en' ? 'Continue' : 'Weiter';
    }
    if (skipBtn) {
        skipBtn.textContent = clean === 'en' ? 'Skip (keep de-CH)' : 'Überspringen';
    }
}

function selectOnboardingLanguage(lang) {
    const clean = normalizeAppLang(lang);
    updateOnboardingLanguageButtons(clean);
    applyTranslations(clean);
}

function completeLanguageOnboarding(chosenLang) {
    const finalLang = normalizeAppLang(chosenLang || pendingOnboardingLang || DEFAULT_LANG);
    const dialog = document.getElementById('language-onboarding-dialog');

    setAppLanguage(finalLang, { persist: true, showToast: true });

    if (dialog) {
        dialog.__onboardingCompleted = true;
        if (typeof dialog.close === 'function') {
            dialog.close();
        } else {
            dialog.classList.remove('open');
            dialog.setAttribute('aria-hidden', 'true');
        }
    }
}

function skipLanguageOnboarding() {
    const dialog = document.getElementById('language-onboarding-dialog');

    setAppLanguage(DEFAULT_LANG, { persist: true, showToast: false });

    if (dialog) {
        dialog.__onboardingCompleted = true;
        if (typeof dialog.close === 'function') {
            dialog.close();
        } else {
            dialog.classList.remove('open');
            dialog.setAttribute('aria-hidden', 'true');
        }
    }
}

function maybeShowLanguageOnboarding() {
    const saved = getSavedAppLanguage();
    if (saved) return;

    const dialog = document.getElementById('language-onboarding-dialog');
    if (!dialog) return;

    // Falls der Dialog über Escape oder Klick auf den Hintergrund geschlossen wird,
    // Standardwert 'de-CH' speichern, damit er spätere Starts nicht blockiert.
    if (!dialog.__onboardingCloseWrapped && typeof dialog.close === 'function') {
        const originalClose = dialog.close.bind(dialog);
        dialog.close = function () {
            if (!dialog.__onboardingCompleted && !getSavedAppLanguage()) {
                try {
                    localStorage.setItem(STORAGE_KEY_LANG, DEFAULT_LANG);
                } catch (e) {}
                applyTranslations(DEFAULT_LANG);
            }
            originalClose();
        };
        dialog.__onboardingCloseWrapped = true;
    }

    updateOnboardingLanguageButtons(DEFAULT_LANG);

    if (typeof dialog.showModal === 'function') {
        dialog.showModal();
    } else {
        dialog.classList.add('open');
        dialog.setAttribute('aria-hidden', 'false');
    }
}

function initLanguage() {
    const initial = getAppLanguage();
    applyTranslations(initial);
    maybeShowLanguageOnboarding();
}

window.STORAGE_KEY_LANG = STORAGE_KEY_LANG;
window.getAppLanguage = getAppLanguage;
window.getSavedAppLanguage = getSavedAppLanguage;
window.setAppLanguage = setAppLanguage;
window.applyTranslations = applyTranslations;
window.t = t;
window.selectOnboardingLanguage = selectOnboardingLanguage;
window.completeLanguageOnboarding = completeLanguageOnboarding;
window.skipLanguageOnboarding = skipLanguageOnboarding;
window.maybeShowLanguageOnboarding = maybeShowLanguageOnboarding;

document.addEventListener('DOMContentLoaded', () => {
    // Nach initModalOverlays() starten, damit showModal()/close() garantiert vorhanden sind
    setTimeout(initLanguage, 0);
});
