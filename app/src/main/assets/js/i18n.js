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
        group_trigger: 'Nach Triggern gruppieren',
        group_no_triggers: 'Keine Triggerwarnungen',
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
        btn_quick_trigger_check: '📊 Trigger-Check',
        btn_quick_trigger_check_title: 'Schnell prüfen, wie viele Filme Triggerwarnungen haben oder noch nicht geprüft wurden',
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
        stats_with_triggers: 'mit Triggerwarnungen',
        stats_triggers_missing: 'Trigger fehlen',
        quick_trigger_empty: 'Keine Filme vorhanden.',
        quick_trigger_all_done: 'Trigger-Check: {withTriggers} von {total} Filmen mit Triggerwarnungen · 0 fehlen (alle geprüft).',
        quick_trigger_summary_prompt: 'Trigger-Check ({total} Filme):\n• Mit Triggerwarnungen: {withTriggers}\n• Geprüft ohne Trigger: {checkedClean}\n• Nicht auf DTDD gefunden: {notFound}\n• Noch nicht geprüft (fehlend): {missing}\n\nFehlende {missing} Filme jetzt auf DoesTheDogDie prüfen?',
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
        role_viewer: '👁️ Nur ansehen',

        sync_readonly_toast: 'Nur-Lesen-Modus: Du hast in dieser Gruppe nur Lese-Rechte.',
        sync_auth_required: 'Bitte zuerst anmelden.',
        sync_err_401: 'Sitzung abgelaufen oder Zugangsdaten ungültig.',
        sync_err_403: 'Keine Berechtigung für diese Aktion in der Gruppe.',
        sync_err_404: 'Eintrag oder Einladungscode nicht gefunden / abgelaufen.',
        sync_err_409: 'Dieser Benutzername ist bereits vergeben.',
        sync_err_410: 'Einladungscode wurde bereits maximal oft verwendet.',
        sync_err_auth_secret: 'Server-Konfiguration unvollständig (AUTH_SECRET fehlt).',
        sync_err_data_enc_key: 'Server-Konfiguration unvollständig (DATA_ENC_KEY fehlt).',
        sync_err_d1_missing: 'Cloudflare-Fehler: Das D1-Binding (DB / filmsammlung-db) fehlt beim Worker.',
        sync_err_no_such_table: 'Cloudflare-Fehler: Tabellen fehlen in D1 (Worker-Code aktualisieren oder schema.sql ausführen).',
        sync_err_server: 'Server-Fehler: {msg}',
        sync_err_db: 'Datenbank-Fehler auf dem Server (prüfe D1-Binding und schema.sql).',
        sync_err_http: 'Sync-Fehler (HTTP {status})',

        acc_recovery_warn_title: '⚠️ Recovery-Code unbedingt sichern!',
        acc_recovery_warn_hint: 'Mit diesem Code stellst du dein Konto jederzeit wieder her (ohne E-Mail/Google).',
        acc_recovery_copied: 'Recovery-Code kopiert',
        acc_pending_invite_code: 'Offene Gruppeneinladung:',
        acc_pending_invite_title: 'Offene Gruppeneinladung',
        acc_pending_invite_hint: 'Sichere zuerst deinen Recovery-Code oben und öffne dann die Gruppen-Einladung.',
        acc_open_group_invite_btn: '👥 Zur Gruppen-Einladung',
        acc_label_display_name: 'Anzeigename:',
        acc_label_username: 'Benutzername:',
        acc_username_unset: 'Nicht festgelegt',
        acc_label_user_id: 'Konto-ID:',
        acc_edit_legend: 'Kontodaten & Passwort bearbeiten',
        acc_field_display_name: 'Anzeigename',
        acc_field_username_login: 'Benutzername (für Passwort-Login)',
        acc_username_placeholder: '3–24 Zeichen (A–Z, 0–9, _ . -)',
        acc_field_new_password: 'Neues Passwort (mind. 8 Zeichen, optional)',
        acc_keep_password_placeholder: 'Leer lassen, um Passwort beizubehalten',
        acc_btn_save_creds: '💾 Kontodaten speichern',
        acc_btn_logout: '🚪 Abmelden (dieses Gerät)',
        acc_btn_delete: '🗑️ Konto dauerhaft löschen',
        acc_tab_register: '👤 Neues Konto',
        acc_tab_login: '🔓 Anmelden',
        acc_preauth_invite_code: 'Einladungscode vorgemerkt:',
        acc_preauth_invite_title: 'Gruppeneinladung vorgemerkt',
        acc_preauth_invite_hint: 'Nach der Anmeldung wird der Code automatisch in das Beitrittsfeld eingefügt.',
        acc_register_intro: 'Kein Google-Konto und keine E-Mail nötig. Du erhältst sofort ein Konto mit Recovery-Code und kannst optional direkt Benutzername & Passwort festlegen.',
        acc_reg_name_label: 'Dein Name',
        acc_reg_name_placeholder: 'z. B. Luca',
        acc_reg_username_label: 'Benutzername (optional, für Passwort-Login)',
        acc_reg_username_placeholder: 'z. B. luca_ch (3–24 Zeichen)',
        acc_reg_password_label: 'Passwort (optional, mind. 8 Zeichen)',
        acc_reg_password_placeholder: 'Mindestens 8 Zeichen',
        acc_btn_create: '🚀 Konto erstellen',
        acc_login_pw_legend: 'Mit Benutzername & Passwort anmelden',
        acc_field_username: 'Benutzername',
        acc_login_username_placeholder: 'Dein Benutzername',
        acc_field_password_or_phrase: 'Passwort oder Passphrase',
        acc_login_password_placeholder: 'Passwort eingeben',
        acc_login_rec_legend: 'Mit Recovery-Code anmelden',
        acc_field_recovery_code: 'Recovery-Code',
        acc_btn_login_recovery: '🔑 Mit Recovery-Code anmelden',
        acc_rec_update_summary: '🔧 Passwort / Benutzername / Name per Recovery-Code ändern',
        acc_rec_update_code_label: 'Recovery-Code (erforderlich)',
        acc_rec_update_name_label: 'Neuer Anzeigename (optional)',
        acc_rec_update_keep_placeholder: 'Leer lassen, um beizubehalten',
        acc_rec_update_user_label: 'Neuer Benutzername (optional)',
        acc_rec_update_pw_label: 'Neues Passwort (optional, mind. 8 Zeichen)',
        acc_btn_update_with_rec: '💾 Kontodaten mit Recovery-Code aktualisieren',
        acc_toast_need_both_creds: 'Für Passwort-Login bitte sowohl Benutzername als auch Passwort angeben.',
        acc_toast_username_invalid: 'Benutzername muss 3–24 Zeichen lang sein (A–Z, 0–9, _ . -).',
        acc_toast_password_short: 'Passwort muss mindestens 8 Zeichen lang sein.',
        acc_toast_login_data_err: ' (Login-Daten: {msg})',
        acc_toast_created_invite: 'Konto erstellt! Bitte Recovery-Code sichern und danach zur Gruppe ({code}) wechseln.{extra}',
        acc_toast_created: 'Konto erstellt! Bitte Recovery-Code sichern.{extra}',
        acc_toast_invite_prefilled: 'Einladungscode „{code}“ wurde vorausgefüllt.',
        acc_toast_need_login_fields: 'Bitte Benutzername und Passwort eingeben.',
        acc_toast_logged_in_as: 'Angemeldet als {name}',
        acc_toast_recovered: 'Konto wiederhergestellt: {name}',
        acc_toast_need_recovery_code: 'Bitte deinen Recovery-Code eingeben.',
        acc_toast_need_update_field: 'Bitte mindestens ein Feld (Name, Benutzername oder Passwort) ausfüllen.',
        acc_toast_updated_with_rec: 'Kontodaten aktualisiert! Du kannst dich jetzt oben anmelden.',
        acc_toast_creds_saved: 'Kontodaten gespeichert!',
        acc_confirm_logout: 'Auf diesem Gerät abmelden? Stelle sicher, dass du deinen Recovery-Code gesichert hast.',
        acc_toast_logged_out: 'Abgemeldet. Lokale Filme bleiben erhalten.',
        acc_confirm_delete: 'Konto und alle eigenen Gruppen (inkl. synchronisierter Filme & Einladungen) dauerhaft vom Server löschen? Dies kann nicht rückgängig gemacht werden.',
        acc_toast_deleted: 'Konto und eigene Gruppen dauerhaft vom Server gelöscht. Lokale Filme bleiben erhalten.',
        acc_toast_need_account_for_groups: 'Bitte zuerst ein Konto erstellen oder anmelden.',

        grp_loading: 'Lade Gruppen und Berechtigungen…',
        grp_btn_retry: 'Erneut versuchen',
        grp_delete_title: 'Gruppe endgültig löschen',
        grp_status_active: '✓ Aktiv',
        grp_btn_open: 'Öffnen',
        grp_empty_hint: 'Du bist noch in keiner Gruppe. Erstelle eine neue Gruppe (du wirst Group Head) oder tritt mit einem Code bei.',
        grp_btn_back_personal: '☁️ Zurück zur persönlichen Cloud (ohne Gruppe)',
        grp_change_role_aria: 'Rolle ändern',
        grp_revoke_access_title: 'Zugriff entziehen',
        grp_member_you: '(Du)',
        grp_invite_created_title: 'Einladung erstellt ({role}):',
        grp_invite_code_label: '8-stelliger Code:',
        grp_btn_copy_code: '📋 Code',
        grp_code_copied: '8-stelliger Code kopiert',
        grp_invite_link_label: 'Einladungs-Link:',
        grp_btn_copy_link: '🔗 Link',
        grp_link_copied: 'Einladungs-Link kopiert',
        grp_invite_meta: ' · Genutzt: {uses}{max} · Gültig bis {date}',
        grp_btn_revoke: 'Widerrufen',
        grp_no_open_invites: 'Keine offenen Einladungen.',
        grp_rename_placeholder: 'Gruppenname',
        grp_btn_rename: 'Umbenennen',
        grp_btn_delete: 'Gruppe löschen',
        grp_create_invite_legend: '🔗 Einladungscode erstellen',
        grp_inv_role_label: 'Standard-Rolle',
        grp_inv_hours_label: 'Gültigkeit',
        grp_inv_24h: '24 Stunden',
        grp_inv_7d: '7 Tage',
        grp_inv_30d: '30 Tage',
        grp_inv_max_label: 'Max. Nutzungen',
        grp_inv_unlimited: 'Unbegrenzt',
        grp_inv_1x: '1 Mal',
        grp_inv_5x: '5 Mal',
        grp_inv_10x: '10 Mal',
        grp_btn_generate_invite: '➕ Einladungscode generieren',
        grp_open_invites_heading: 'Offene Einladungen ({count}):',
        grp_btn_leave: '🚪 Gruppe verlassen',
        grp_active_legend: 'Aktive Gruppe: {name}',
        grp_members_heading: 'Mitglieder ({count}):',
        grp_my_groups_legend: 'Meine Gruppen',
        grp_new_group_legend: '👑 Neue Gruppe erstellen (als Group Head)',
        grp_new_group_placeholder: 'z. B. Familie Filmsammlung',
        grp_upload_local_label: 'Aktuelle {count} Filme direkt hochladen',
        grp_btn_create_group: '➕ Gruppe erstellen',
        grp_join_legend: '🎟️ Gruppe per Code oder Link beitreten',
        grp_join_placeholder: '8-stelligen Code oder Einladungs-Link einfügen',
        grp_btn_join: '✅ Beitreten',
        grp_toast_uploading: 'Lade Filme hoch: {done}/{total}…',
        grp_toast_created: 'Gruppe „{name}“ erstellt (du bist Group Head).',
        grp_toast_invalid_code: 'Bitte gültigen 8-stelligen Code oder Einladungs-Link eingeben.',
        grp_toast_already_member: 'Du bist bereits in dieser Gruppe.',
        grp_toast_joined: 'Gruppe beigetreten ({role})!',
        grp_confirm_upload_empty: 'Die Gruppe „{name}“ ist noch leer. Möchtest du deine {count} lokalen Filme jetzt in diese Gruppe hochladen?',
        grp_toast_loaded: 'Gruppe „{name}“ geladen ({count} Filme).',
        grp_toast_personal_active: 'Persönliche Cloud aktiv (Synchronisation ohne Gruppe).',
        grp_toast_invite_created: 'Einladungscode erstellt.',
        grp_toast_invite_revoked: 'Einladung widerrufen.',
        grp_toast_role_changed: 'Rolle geändert auf: {role}',
        grp_confirm_remove_member: 'Zugriff für „{name}“ wirklich entziehen?',
        grp_toast_member_removed: '{name} wurde entfernt.',
        grp_toast_renamed: 'Gruppe umbenannt in „{name}“.',
        grp_confirm_delete: 'Gruppe „{name}“ inklusive aller synchronisierten Filme und Einladungen endgültig vom Server löschen?',
        grp_toast_deleted: 'Gruppe „{name}“ dauerhaft gelöscht.',
        grp_confirm_leave: 'Gruppe „{name}“ wirklich verlassen?',
        grp_toast_left: 'Du hast „{name}“ verlassen.',
        grp_sync_failed: 'Cloud-Abgleich fehlgeschlagen: {msg}',

        share_legend: '🌐 Öffentlicher Lese-Link (ohne Konto)',
        share_not_enabled: 'Noch nicht auf dem Cloudflare Worker aktiviert. Führe zuerst <code>migration_002_features.sql</code> aus und binde <code>addons/features.js</code> in den Worker ein.',
        share_default_label: 'Freigabe-Link',
        share_expires_on: ' · Gültig bis {date}',
        share_no_expiry: ' · Ohne Ablauf',
        share_created_on: 'Erstellt {date}',
        share_btn_copy: '🔗 Kopieren',
        share_copied: 'Lese-Link kopiert',
        share_none_active: 'Keine aktiven öffentlichen Lese-Links.',
        share_intro: 'Freunde können deine Liste im Browser ansehen, ohne ein Konto zu erstellen oder deiner Gruppe beizutreten. Jederzeit widerrufbar.',
        share_label_placeholder: 'Bezeichnung (z. B. Für Familie)',
        share_btn_create: '➕ Lese-Link erstellen',
        share_new_created: 'Neuer Lese-Link erstellt:',
        share_toast_created: 'Öffentlicher Lese-Link erstellt.',
        share_toast_create_failed: 'Lese-Link konnte nicht erstellt werden.',
        share_confirm_revoke: 'Möchtest du diesen öffentlichen Lese-Link wirklich sofort widerrufen?',
        share_toast_revoked: 'Lese-Link widerrufen.',
        share_toast_revoke_failed: 'Widerrufen fehlgeschlagen.',

        invite_copied: 'Kopiert',
        invite_copy_failed: 'Kopieren fehlgeschlagen',
        invite_applied_notice: 'Einladungscode „{code}“ aus Link übernommen. Jetzt beitreten oder bei Bedarf anpassen.',
        invite_pending_login_toast: 'Einladungscode ({code}) vorgemerkt. Bitte zuerst anmelden oder Konto erstellen.',
        invite_inserted_toast: 'Einladungscode „{code}“ eingefügt.',

        dtdd_status_ok: 'Von DoesTheDogDie geladen',
        dtdd_status_not_found: 'Film nicht auf DoesTheDogDie gefunden',
        dtdd_status_no_api_key: 'Kein DoesTheDogDie API-Schlüssel konfiguriert',
        dtdd_status_invalid_api_key: 'DoesTheDogDie-Zugriff vom Worker abgelehnt',
        dtdd_status_proxy_unavailable: 'DoesTheDogDie-Worker nicht erreichbar',
        dtdd_status_rate_limited: 'DoesTheDogDie-Limit erreicht (429) – bitte später erneut versuchen',
        dtdd_status_monthly_limit: 'Monatslimit für DoesTheDogDie-Anfragen erreicht',
        dtdd_status_error: 'Fehler beim Abruf von DoesTheDogDie',

        trigger_tooltip_category: 'Kategorie: {category}',
        trigger_tooltip_votes: 'Ja: {yes} · Nein: {no} Stimmen',
        trigger_note_one: 'Hinweis',
        trigger_note_many: 'Hinweise',
        trigger_tooltip_header: '{parent} ({count} {noun} · Ja: {yes} · Nein: {no})',
        trigger_tooltip_more: '… und {count} weitere',
        trigger_checked_badge: '✓ geprüft',
        trigger_checked_title: 'Trigger manuell geprüft',
        trigger_none_confirmed: 'Keine bestätigten Trigger',
        trigger_not_fetched: 'Noch nicht abgerufen',
        trigger_not_fetched_dtdd: 'Noch nicht von DoesTheDogDie abgerufen',
        trigger_dtdd_lookup_title: 'IMDb-ID und englischen Titel über TMDB ermitteln, dann auf DoesTheDogDie suchen',
        trigger_custom_note_title: 'Eigener Hinweis',
        trigger_show_all_title: 'Alle Trigger anzeigen',
        trigger_details_btn: 'Details',
        trigger_dialog_heading_movie: 'Triggerwarnungen: {title}',
        trigger_dialog_fetched_date: 'Stand: {date}',
        trigger_dialog_checked_yes: '✓ Manuell geprüft',
        trigger_dialog_checked_no: 'Nicht manuell geprüft',
        trigger_dialog_total_votes_title: 'Gesamtstimmen dieser Kategorie',
        trigger_dialog_active_count: '({active} von {total} aktiv)',
        trigger_dialog_community_votes_title: 'Community-Stimmen',
        trigger_dialog_hidden_tag: '(ausgeblendet)',
        trigger_dialog_team_note: 'Eigener Hinweis des Teams',
        trigger_dialog_empty: 'Keine bestätigten Triggerwarnungen vorhanden. Bitte ggf. direkt auf DoesTheDogDie prüfen.',
        trigger_open_movie_page: 'Filmseite auf DoesTheDogDie öffnen ↗',
        trigger_search_on_dtdd: 'Auf DoesTheDogDie suchen ↗',
        trigger_edit_none_loaded: 'Noch keine Trigger geladen.',
        trigger_edit_comment_prefix: 'Kommentar: {comment}',

        movie_title_click_hint: 'Klicken für Filmbeschreibung',
        movie_desc_dialog_title: '🎬 Filmbeschreibung',
        movie_desc_loading: 'Filmbeschreibung wird geladen…',
        movie_desc_empty: 'Keine Filmbeschreibung in der gewählten Sprache verfügbar.',
        movie_desc_fallback_en: 'Hinweis: Auf TMDB ist aktuell keine deutsche Beschreibung hinterlegt – englische Beschreibung wird angezeigt.',
        movie_desc_fallback_de: 'Hinweis: Auf TMDB ist aktuell keine englische Beschreibung hinterlegt – deutsche Beschreibung wird angezeigt.',
        movie_desc_director_prefix: 'Regie: {director}',
        movie_desc_runtime_suffix: '{min} Min.',
        movie_desc_shelf_none: 'Kein Regal-Fach',
        movie_desc_fsk_unknown: 'FSK unbekannt',
        movie_desc_triggers_label: 'Triggerwarnungen',
        movie_desc_overview_heading: 'Beschreibung / Handlung',
        movie_desc_source_tmdb: 'Quelle: TMDB',
        movie_desc_source_wiki: 'Quelle: Wikipedia',
        movie_desc_btn_reload: '🔄 Neu laden'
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
        group_trigger: 'Group by triggers',
        group_no_triggers: 'No trigger warnings',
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
        btn_quick_trigger_check: '📊 Trigger check',
        btn_quick_trigger_check_title: 'Quickly check how many movies have trigger warnings or are still missing a lookup',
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
        stats_with_triggers: 'with trigger warnings',
        stats_triggers_missing: 'triggers missing',
        quick_trigger_empty: 'No movies in collection.',
        quick_trigger_all_done: 'Trigger check: {withTriggers} of {total} movies have trigger warnings · 0 missing (all checked).',
        quick_trigger_summary_prompt: 'Trigger check ({total} movies):\n• With trigger warnings: {withTriggers}\n• Checked with 0 triggers: {checkedClean}\n• Not found on DTDD: {notFound}\n• Not yet checked (missing): {missing}\n\nCheck the {missing} missing movies on DoesTheDogDie now?',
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
        role_viewer: '👁️ Viewer',

        sync_readonly_toast: 'Read-only mode: You only have read access in this group.',
        sync_auth_required: 'Please sign in first.',
        sync_err_401: 'Session expired or invalid credentials.',
        sync_err_403: 'You do not have permission for this action in this group.',
        sync_err_404: 'Entry or invite code not found / expired.',
        sync_err_409: 'This username is already taken.',
        sync_err_410: 'Invite code has reached its maximum number of uses.',
        sync_err_auth_secret: 'Server configuration incomplete (missing AUTH_SECRET).',
        sync_err_data_enc_key: 'Server configuration incomplete (missing DATA_ENC_KEY).',
        sync_err_d1_missing: 'Cloudflare error: The D1 binding (DB / filmsammlung-db) is missing on the Worker.',
        sync_err_no_such_table: 'Cloudflare error: Tables are missing in D1 (update Worker code or run schema.sql).',
        sync_err_server: 'Server error: {msg}',
        sync_err_db: 'Database error on server (check D1 binding and schema.sql).',
        sync_err_http: 'Sync error (HTTP {status})',

        acc_recovery_warn_title: '⚠️ Save your recovery code!',
        acc_recovery_warn_hint: 'Use this code to restore your account at any time (no email/Google needed).',
        acc_recovery_copied: 'Recovery code copied',
        acc_pending_invite_code: 'Pending group invite:',
        acc_pending_invite_title: 'Pending group invite',
        acc_pending_invite_hint: 'Save your recovery code above first, then open the group invite.',
        acc_open_group_invite_btn: '👥 Open group invite',
        acc_label_display_name: 'Display name:',
        acc_label_username: 'Username:',
        acc_username_unset: 'Not set',
        acc_label_user_id: 'Account ID:',
        acc_edit_legend: 'Edit account details & password',
        acc_field_display_name: 'Display name',
        acc_field_username_login: 'Username (for password login)',
        acc_username_placeholder: '3–24 characters (A–Z, 0–9, _ . -)',
        acc_field_new_password: 'New password (min. 8 characters, optional)',
        acc_keep_password_placeholder: 'Leave blank to keep current password',
        acc_btn_save_creds: '💾 Save account details',
        acc_btn_logout: '🚪 Sign out (this device)',
        acc_btn_delete: '🗑️ Permanently delete account',
        acc_tab_register: '👤 New account',
        acc_tab_login: '🔓 Sign in',
        acc_preauth_invite_code: 'Invite code queued:',
        acc_preauth_invite_title: 'Group invite queued',
        acc_preauth_invite_hint: 'After signing in, the code will be filled into the join field automatically.',
        acc_register_intro: 'No Google account or email needed. You get an account with a recovery code immediately, and can optionally set a username & password right away.',
        acc_reg_name_label: 'Your name',
        acc_reg_name_placeholder: 'e.g. Luca',
        acc_reg_username_label: 'Username (optional, for password login)',
        acc_reg_username_placeholder: 'e.g. luca_ch (3–24 characters)',
        acc_reg_password_label: 'Password (optional, min. 8 characters)',
        acc_reg_password_placeholder: 'At least 8 characters',
        acc_btn_create: '🚀 Create account',
        acc_login_pw_legend: 'Sign in with username & password',
        acc_field_username: 'Username',
        acc_login_username_placeholder: 'Your username',
        acc_field_password_or_phrase: 'Password or passphrase',
        acc_login_password_placeholder: 'Enter password',
        acc_login_rec_legend: 'Sign in with recovery code',
        acc_field_recovery_code: 'Recovery code',
        acc_btn_login_recovery: '🔑 Sign in with recovery code',
        acc_rec_update_summary: '🔧 Reset password / username / name with recovery code',
        acc_rec_update_code_label: 'Recovery code (required)',
        acc_rec_update_name_label: 'New display name (optional)',
        acc_rec_update_keep_placeholder: 'Leave blank to keep current',
        acc_rec_update_user_label: 'New username (optional)',
        acc_rec_update_pw_label: 'New password (optional, min. 8 characters)',
        acc_btn_update_with_rec: '💾 Update account with recovery code',
        acc_toast_need_both_creds: 'Please enter both username and password for password login.',
        acc_toast_username_invalid: 'Username must be 3–24 characters (A–Z, 0–9, _ . -).',
        acc_toast_password_short: 'Password must be at least 8 characters long.',
        acc_toast_login_data_err: ' (Credentials: {msg})',
        acc_toast_created_invite: 'Account created! Please save your recovery code, then join group ({code}).{extra}',
        acc_toast_created: 'Account created! Please save your recovery code.{extra}',
        acc_toast_invite_prefilled: 'Invite code "{code}" has been pre-filled.',
        acc_toast_need_login_fields: 'Please enter username and password.',
        acc_toast_logged_in_as: 'Signed in as {name}',
        acc_toast_recovered: 'Account restored: {name}',
        acc_toast_need_recovery_code: 'Please enter your recovery code.',
        acc_toast_need_update_field: 'Please fill in at least one field (name, username, or password).',
        acc_toast_updated_with_rec: 'Account details updated! You can now sign in above.',
        acc_toast_creds_saved: 'Account details saved!',
        acc_confirm_logout: 'Sign out on this device? Make sure you have saved your recovery code.',
        acc_toast_logged_out: 'Signed out. Local movies remain on this device.',
        acc_confirm_delete: 'Permanently delete your account and all owned groups (including synced movies & invites) from the server? This cannot be undone.',
        acc_toast_deleted: 'Account and owned groups permanently deleted from the server. Local movies remain intact.',
        acc_toast_need_account_for_groups: 'Please create an account or sign in first.',

        grp_loading: 'Loading groups and permissions…',
        grp_btn_retry: 'Try again',
        grp_delete_title: 'Permanently delete group',
        grp_status_active: '✓ Active',
        grp_btn_open: 'Open',
        grp_empty_hint: 'You are not in any group yet. Create a new group (you become Group Head) or join with a code.',
        grp_btn_back_personal: '☁️ Back to personal cloud (no group)',
        grp_change_role_aria: 'Change role',
        grp_revoke_access_title: 'Revoke access',
        grp_member_you: '(You)',
        grp_invite_created_title: 'Invite created ({role}):',
        grp_invite_code_label: '8-character code:',
        grp_btn_copy_code: '📋 Code',
        grp_code_copied: '8-character code copied',
        grp_invite_link_label: 'Invite link:',
        grp_btn_copy_link: '🔗 Link',
        grp_link_copied: 'Invite link copied',
        grp_invite_meta: ' · Used: {uses}{max} · Valid until {date}',
        grp_btn_revoke: 'Revoke',
        grp_no_open_invites: 'No open invites.',
        grp_rename_placeholder: 'Group name',
        grp_btn_rename: 'Rename',
        grp_btn_delete: 'Delete group',
        grp_create_invite_legend: '🔗 Create invite code',
        grp_inv_role_label: 'Default role',
        grp_inv_hours_label: 'Validity',
        grp_inv_24h: '24 hours',
        grp_inv_7d: '7 days',
        grp_inv_30d: '30 days',
        grp_inv_max_label: 'Max uses',
        grp_inv_unlimited: 'Unlimited',
        grp_inv_1x: '1 time',
        grp_inv_5x: '5 times',
        grp_inv_10x: '10 times',
        grp_btn_generate_invite: '➕ Generate invite code',
        grp_open_invites_heading: 'Open invites ({count}):',
        grp_btn_leave: '🚪 Leave group',
        grp_active_legend: 'Active group: {name}',
        grp_members_heading: 'Members ({count}):',
        grp_my_groups_legend: 'My Groups',
        grp_new_group_legend: '👑 Create new group (as Group Head)',
        grp_new_group_placeholder: 'e.g. Family Movie Collection',
        grp_upload_local_label: 'Upload current {count} movies right away',
        grp_btn_create_group: '➕ Create group',
        grp_join_legend: '🎟️ Join group by code or link',
        grp_join_placeholder: 'Paste 8-character code or invite link',
        grp_btn_join: '✅ Join',
        grp_toast_uploading: 'Uploading movies: {done}/{total}…',
        grp_toast_created: 'Group "{name}" created (you are Group Head).',
        grp_toast_invalid_code: 'Please enter a valid 8-character code or invite link.',
        grp_toast_already_member: 'You are already in this group.',
        grp_toast_joined: 'Joined group ({role})!',
        grp_confirm_upload_empty: 'The group "{name}" is still empty. Upload your {count} local movies to this group now?',
        grp_toast_loaded: 'Group "{name}" loaded ({count} movies).',
        grp_toast_personal_active: 'Personal cloud active (syncing without a group).',
        grp_toast_invite_created: 'Invite code created.',
        grp_toast_invite_revoked: 'Invite revoked.',
        grp_toast_role_changed: 'Role changed to: {role}',
        grp_confirm_remove_member: 'Really revoke access for "{name}"?',
        grp_toast_member_removed: '{name} was removed.',
        grp_toast_renamed: 'Group renamed to "{name}".',
        grp_confirm_delete: 'Permanently delete group "{name}" including all synced movies and invites from the server?',
        grp_toast_deleted: 'Group "{name}" permanently deleted.',
        grp_confirm_leave: 'Really leave group "{name}"?',
        grp_toast_left: 'You left "{name}".',
        grp_sync_failed: 'Cloud sync failed: {msg}',

        share_legend: '🌐 Public read-only link (no account)',
        share_not_enabled: 'Not enabled on the Cloudflare Worker yet. Run <code>migration_002_features.sql</code> first and add <code>addons/features.js</code> to the Worker.',
        share_default_label: 'Share link',
        share_expires_on: ' · Valid until {date}',
        share_no_expiry: ' · No expiration',
        share_created_on: 'Created {date}',
        share_btn_copy: '🔗 Copy',
        share_copied: 'Read-only link copied',
        share_none_active: 'No active public read-only links.',
        share_intro: 'Friends can view your list in the browser without creating an account or joining your group. Revocable anytime.',
        share_label_placeholder: 'Label (e.g. For family)',
        share_btn_create: '➕ Create read-only link',
        share_new_created: 'New read-only link created:',
        share_toast_created: 'Public read-only link created.',
        share_toast_create_failed: 'Could not create read-only link.',
        share_confirm_revoke: 'Really revoke this public read-only link immediately?',
        share_toast_revoked: 'Read-only link revoked.',
        share_toast_revoke_failed: 'Failed to revoke.',

        invite_copied: 'Copied',
        invite_copy_failed: 'Copy failed',
        invite_applied_notice: 'Invite code "{code}" loaded from link. Join now or edit if needed.',
        invite_pending_login_toast: 'Invite code ({code}) queued. Please sign in or create an account first.',
        invite_inserted_toast: 'Invite code "{code}" inserted.',

        dtdd_status_ok: 'Loaded from DoesTheDogDie',
        dtdd_status_not_found: 'Movie not found on DoesTheDogDie',
        dtdd_status_no_api_key: 'No DoesTheDogDie API key configured',
        dtdd_status_invalid_api_key: 'DoesTheDogDie access rejected by Worker',
        dtdd_status_proxy_unavailable: 'DoesTheDogDie Worker unreachable',
        dtdd_status_rate_limited: 'DoesTheDogDie limit reached (429) – please try again later',
        dtdd_status_monthly_limit: 'Monthly limit for DoesTheDogDie requests reached',
        dtdd_status_error: 'Error fetching from DoesTheDogDie',

        trigger_tooltip_category: 'Category: {category}',
        trigger_tooltip_votes: 'Yes: {yes} · No: {no} votes',
        trigger_note_one: 'entry',
        trigger_note_many: 'entries',
        trigger_tooltip_header: '{parent} ({count} {noun} · Yes: {yes} · No: {no})',
        trigger_tooltip_more: '… and {count} more',
        trigger_checked_badge: '✓ verified',
        trigger_checked_title: 'Triggers manually verified',
        trigger_none_confirmed: 'No confirmed triggers',
        trigger_not_fetched: 'Not fetched yet',
        trigger_not_fetched_dtdd: 'Not fetched from DoesTheDogDie yet',
        trigger_dtdd_lookup_title: 'Look up IMDb ID and English title via TMDB, then search DoesTheDogDie',
        trigger_custom_note_title: 'Custom note',
        trigger_show_all_title: 'Show all triggers',
        trigger_details_btn: 'Details',
        trigger_dialog_heading_movie: 'Trigger Warnings: {title}',
        trigger_dialog_fetched_date: 'Updated: {date}',
        trigger_dialog_checked_yes: '✓ Manually verified',
        trigger_dialog_checked_no: 'Not manually verified',
        trigger_dialog_total_votes_title: 'Total votes in this category',
        trigger_dialog_active_count: '({active} of {total} active)',
        trigger_dialog_community_votes_title: 'Community votes',
        trigger_dialog_hidden_tag: '(hidden)',
        trigger_dialog_team_note: 'Custom team note',
        trigger_dialog_empty: 'No confirmed trigger warnings found. Please check DoesTheDogDie directly if needed.',
        trigger_open_movie_page: 'Open movie page on DoesTheDogDie ↗',
        trigger_search_on_dtdd: 'Search on DoesTheDogDie ↗',
        trigger_edit_none_loaded: 'No triggers loaded yet.',
        trigger_edit_comment_prefix: 'Comment: {comment}',

        movie_title_click_hint: 'Click for movie description',
        movie_desc_dialog_title: '🎬 Movie Description',
        movie_desc_loading: 'Loading movie description…',
        movie_desc_empty: 'No movie description available in the selected language.',
        movie_desc_fallback_en: 'Note: No German overview is available on TMDB yet – showing the English overview.',
        movie_desc_fallback_de: 'Note: No English overview is available on TMDB yet – showing the German overview.',
        movie_desc_director_prefix: 'Director: {director}',
        movie_desc_runtime_suffix: '{min} min',
        movie_desc_shelf_none: 'Unassigned shelf',
        movie_desc_fsk_unknown: 'FSK unknown',
        movie_desc_triggers_label: 'Trigger warnings',
        movie_desc_overview_heading: 'Overview / Synopsis',
        movie_desc_source_tmdb: 'Source: TMDB',
        movie_desc_source_wiki: 'Source: Wikipedia',
        movie_desc_btn_reload: '🔄 Reload'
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
        () => {
            const accDlg = document.getElementById('account-dialog');
            if (typeof renderAccountDialogBody === 'function'
                && accDlg && (accDlg.open === true || (accDlg.classList && accDlg.classList.contains('open')))) {
                renderAccountDialogBody();
            }
        },
        () => {
            const grpDlg = document.getElementById('groups-dialog');
            if (typeof rerenderGroupsDialogIfOpen === 'function'
                && grpDlg && (grpDlg.open === true || (grpDlg.classList && grpDlg.classList.contains('open')))) {
                rerenderGroupsDialogIfOpen();
            }
        },
        () => {
            if (typeof renderEditTriggerList === 'function' && typeof editDtddDraft !== 'undefined' && editDtddDraft) {
                renderEditTriggerList();
            }
        },
        () => {
            if (typeof refreshOpenMovieDescriptionDialog === 'function') {
                refreshOpenMovieDescriptionDialog();
            }
        },
        () => { if (typeof updateBatchModeUI === 'function') updateBatchModeUI(); }
    ];
    for (const run of dynamicRefreshers) {
        try { run(); } catch (e) {}
    }
}

function translateExcludedTriggersForLang(targetLang) {
    try {
        if (typeof excludedTriggers === 'undefined' || !excludedTriggers || typeof localizeTriggerParent !== 'function') return;
        const next = new Set();
        for (const label of excludedTriggers) {
            next.add(localizeTriggerParent(label, targetLang));
        }
        excludedTriggers.clear();
        for (const item of next) excludedTriggers.add(item);
    } catch (e) {}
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

    translateExcludedTriggersForLang(normalized);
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
