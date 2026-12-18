// Filmsammlung - XLSX & CSV Import/Export (SheetJS, de-CH, Re-Import & Dry-Run-Vorschau)

let pendingImportPreview = null;

// CSV-Zeile sauber parsen (unterstuetzt Anfuehrungszeichen und Semikolon/Komma/Tab)
function splitDelimitedLine(line, delimiter) {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === delimiter && !inQuotes) {
            cells.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    cells.push(current.trim());
    return cells;
}

function detectTextDelimiter(lines) {
    const sample = lines.slice(0, 5).join('\n');
    const counts = {
        ';': (sample.match(/;/g) || []).length,
        '\t': (sample.match(/\t/g) || []).length,
        ',': (sample.match(/,/g) || []).length
    };
    if (counts['\t'] > counts[';'] && counts['\t'] > counts[',']) return '\t';
    if (counts[';'] >= counts[','] && counts[';'] > 0) return ';';
    if (counts[','] > 0) return ',';
    return ';';
}

function normalizeHeaderCell(cell) {
    return toSwissGerman(String(cell || '').trim().toLowerCase())
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ');
}

function detectImportColumnMap(headerRow) {
    if (!Array.isArray(headerRow)) return null;
    const map = {};
    let recognized = 0;

    headerRow.forEach((raw, idx) => {
        const h = normalizeHeaderCell(raw);
        if (!h) return;
        if (map.title == null && (h === 'titel' || h === 'title' || h === 'filmtitel' || h === 'film' || h === 'name' || h === 'movie')) {
            map.title = idx; recognized++;
        } else if (map.originalTitle == null && (h === 'originaltitel' || h === 'original title')) {
            map.originalTitle = idx; recognized++;
        } else if (map.year == null && (h === 'jahr' || h === 'year' || h === 'erscheinungsjahr')) {
            map.year = idx; recognized++;
        } else if (map.fsk == null && (h === 'fsk' || h === 'altersfreigabe' || h === 'freigabe')) {
            map.fsk = idx; recognized++;
        } else if (map.genres == null && (h === 'genres' || h === 'genre')) {
            map.genres = idx; recognized++;
        } else if (map.director == null && (h === 'regie' || h === 'director' || h === 'regisseur')) {
            map.director = idx; recognized++;
        } else if (map.runtime == null && (h.startsWith('laufzeit') || h === 'runtime' || h === 'dauer')) {
            map.runtime = idx; recognized++;
        } else if (map.rating == null && (h === 'bewertung' || h === 'rating' || h === 'score')) {
            map.rating = idx; recognized++;
        } else if (map.shelf == null && (h.includes('regal') || h === 'sortierung' || h === 'sortierung (regal fach)' || h === 'shelf' || h === 'kategorie')) {
            map.shelf = idx; recognized++;
        } else if (map.series == null && (h.includes('filmreihe') || h === 'serie' || h === 'collection')) {
            map.series = idx; recognized++;
        } else if (map.note == null && (h === 'notiz' || h === 'note' || h === 'kommentar')) {
            map.note = idx; recognized++;
        } else if (map.triggers == null && (h.includes('triggerwarnung') || h === 'trigger' || h === 'triggers')) {
            map.triggers = idx; recognized++;
        } else if (map.triggersChecked == null && (h.includes('prüfstatus') || h === 'trigger status' || h === 'geprüft')) {
            map.triggersChecked = idx; recognized++;
        } else if (map.dtddLink == null && (h.includes('doesthedogdie') || h === 'dtdd link' || h === 'dtdd')) {
            map.dtddLink = idx; recognized++;
        } else if (map.source == null && (h === 'datenquelle' || h === 'source' || h === 'quelle')) {
            map.source = idx; recognized++;
        }
    });

    if (map.title != null && (recognized >= 2 || headerRow.length === 1 || normalizeHeaderCell(headerRow[map.title]) === 'titel' || normalizeHeaderCell(headerRow[map.title]) === 'title')) {
        return map;
    }
    return null;
}

function parseImportedRating(val) {
    const str = String(val || '').trim();
    if (!str) return 0;
    const hundred = str.match(/^(\d+(?:[.,]\d+)?)\s*\/\s*100$/);
    if (hundred) {
        const num = parseFloat(hundred[1].replace(',', '.'));
        return Number.isFinite(num) ? Math.max(0, Math.min(10, num / 10)) : 0;
    }
    const raw = parseFloat(str.replace(',', '.'));
    if (!Number.isFinite(raw)) return 0;
    return raw > 10 ? Math.min(10, raw / 10) : Math.max(0, raw);
}

function parseImportedTriggers(rawText) {
    const str = String(rawText || '').trim();
    if (!str) return [];
    const parts = str.split(/[,;]+/).map(s => s.trim()).filter(Boolean);
    const triggers = [];
    for (const part of parts) {
        const hasEn = /\(EN\)$/i.test(part);
        const cleaned = toSwissGerman(
            part.replace(/\s*\(EN\)$/i, '')
                .replace(/\s*\(\d+\)\s*$/, '')
                .trim()
        );
        if (!cleaned) continue;
        const parent = resolveTriggerParentLabel({ deName: cleaned }, cleaned);
        triggers.push({
            topicId: null,
            enName: hasEn ? cleaned : '',
            deName: cleaned,
            parentCategory: parent,
            translated: !hasEn,
            yesVotes: 1,
            noVotes: 0,
            comment: '',
            enabled: true
        });
    }
    return triggers;
}

function buildImportedMovieRecord(row, colMap) {
    const get = key => (colMap && colMap[key] != null && row[colMap[key]] != null)
        ? String(row[colMap[key]]).trim()
        : '';

    const title = colMap
        ? get('title')
        : String(row[parseInt(settings.importColumnIndex, 10) || 0] || '').trim();
    if (!title) return null;

    const shelfRaw = colMap
        ? get('shelf')
        : ((parseInt(settings.importColumnIndex, 10) || 0) === 0 && row[1] ? String(row[1]).trim() : '');
    const shelfCategory = shelfRaw ? toSwissGerman(shelfRaw) : null;

    const originalTitle = get('originalTitle');
    const yearMatch = get('year').match(/\d{4}/);
    const year = yearMatch ? parseInt(yearMatch[0], 10) : null;

    const fskRaw = get('fsk');
    const parsedFsk = fskRaw ? parseFsk(fskRaw) : null;
    const fsk = parsedFsk !== null ? parsedFsk : 'unknown';

    const genresRaw = get('genres');
    const genres = genresRaw
        ? [...new Set(genresRaw.split(',').map(g => normalizeGenre(g)).filter(Boolean))]
        : [];

    const director = get('director');
    const runtimeMatch = get('runtime').match(/\d+/);
    const runtime = runtimeMatch ? parseInt(runtimeMatch[0], 10) : null;
    const voteAverage = parseImportedRating(get('rating'));
    const note = get('note');

    const triggersRaw = get('triggers');
    const dtddTriggers = parseImportedTriggers(triggersRaw);
    const hasImportedTriggers = dtddTriggers.length > 0;

    const checkedRaw = get('triggersChecked').toLowerCase();
    const triggersChecked = checkedRaw === 'geprüft' || checkedRaw === 'true' || checkedRaw === 'ja' || checkedRaw === '1';

    const dtddLink = get('dtddLink');
    const mediaMatch = dtddLink.match(/doesthedogdie\.com\/media\/(\d+)/i);
    const dtddMediaId = mediaMatch ? Number(mediaMatch[1]) : null;
    const dtddUrl = mediaMatch ? `https://www.doesthedogdie.com/media/${mediaMatch[1]}` : null;
    const dtddSearchUrl = (!dtddUrl && dtddLink.startsWith('https://www.doesthedogdie.com/'))
        ? dtddLink
        : buildDtddSearchUrl(originalTitle || title);

    const sourceRaw = get('source');
    const seriesRaw = get('series');
    const collectionName = seriesRaw ? seriesRaw.split(/[–;]/)[0].trim() : null;

    const hasMetadata = year !== null && fsk !== 'unknown' && genres.length > 0;
    const hasAnyInfo = year !== null || fsk !== 'unknown' || genres.length > 0 || !!director || runtime !== null || hasImportedTriggers;
    const completeness = hasMetadata ? 'complete' : (hasAnyInfo ? 'partial' : 'title_only');

    return {
        movie: {
            id: null,
            title,
            originalTitle: originalTitle || '',
            year,
            fsk,
            genres,
            director,
            runtime,
            voteAverage,
            shelfCategory,
            collectionName,
            note,
            posterUrl: null,
            dtddTriggers,
            customTriggers: [],
            triggersChecked,
            dtddMediaId,
            dtddUrl,
            dtddSearchUrl,
            dtddStatus: hasImportedTriggers ? 'ok' : undefined,
            dtddFetchedAt: hasImportedTriggers ? new Date().toISOString() : undefined,
            source: sourceRaw || (hasMetadata ? 'import' : 'manual')
        },
        completeness,
        hasImportedTriggers
    };
}

// XLSX / CSV / TXT einlesen und Spalten intelligent erkennen
async function parseImportFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = function(e) {
            try {
                let rows = [];

                if (file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
                    const text = String(e.target.result || '').replace(/^\uFEFF/, '');
                    const lines = text.split(/\r?\n/).filter(l => l.trim());
                    const delimiter = detectTextDelimiter(lines);
                    rows = lines.map(line => splitDelimitedLine(line, delimiter));
                } else {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const sheetName = workbook.SheetNames[0];
                    const sheet = workbook.Sheets[sheetName];
                    rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
                }

                if (!rows.length) {
                    resolve({ items: [], hasRichHeaders: false, fileName: file.name });
                    return;
                }

                const colMap = detectImportColumnMap(rows[0]);
                const hasRichHeaders = !!colMap;
                let startRow = 0;

                if (hasRichHeaders || settings.skipHeaderRow) {
                    startRow = 1;
                } else {
                    const firstCell = String(rows[0][0] || '').toLowerCase();
                    if (firstCell.includes('titel') || firstCell.includes('film') ||
                        firstCell.includes('name') || firstCell.includes('movie')) {
                        startRow = 1;
                    }
                }

                const items = [];
                for (let i = startRow; i < rows.length; i++) {
                    if (!rows[i] || !rows[i].length) continue;
                    const record = buildImportedMovieRecord(rows[i], colMap);
                    if (record) items.push(record);
                }

                resolve({ items, hasRichHeaders, fileName: file.name });
            } catch (error) {
                reject(new Error(`Fehler beim Lesen der Datei: ${error.message}`));
            }
        };

        reader.onerror = function() {
            reject(new Error('Fehler beim Laden der Datei.'));
        };

        if (file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
            reader.readAsText(file);
        } else {
            reader.readAsArrayBuffer(file);
        }
    });
}

function findExistingDuplicateIndex(candidateMovie) {
    if (!candidateMovie) return -1;
    const normTitle = typeof normalizeTitleKey === 'function'
        ? normalizeTitleKey(candidateMovie.title)
        : String(candidateMovie.title || '').toLowerCase().trim();
    const normOrig = typeof normalizeTitleKey === 'function' && candidateMovie.originalTitle
        ? normalizeTitleKey(candidateMovie.originalTitle)
        : '';

    return movies.findIndex(existing => {
        if (candidateMovie.id != null && existing.id != null && String(existing.id) === String(candidateMovie.id)) {
            return true;
        }
        const exTitle = typeof normalizeTitleKey === 'function'
            ? normalizeTitleKey(existing.title)
            : String(existing.title || '').toLowerCase().trim();
        const exOrig = typeof normalizeTitleKey === 'function' && existing.originalTitle
            ? normalizeTitleKey(existing.originalTitle)
            : '';

        const titleMatch = (normTitle && (exTitle === normTitle || exOrig === normTitle))
            || (normOrig && (exTitle === normOrig || exOrig === normOrig));
        if (!titleMatch) return false;
        return !candidateMovie.year || !existing.year || candidateMovie.year === existing.year;
    });
}

// ===== Schnell-Import mit Dry-Run-Vorschau (#import-preview-dialog) =====
function openImportPreviewDialog(parsedResult) {
    const dialog = document.getElementById('import-preview-dialog');
    if (!dialog) return;

    const rows = parsedResult.items.map((entry, idx) => {
        const dupIdx = findExistingDuplicateIndex(entry.movie);
        const isDuplicate = dupIdx >= 0;
        const defaultSelected = !(isDuplicate && settings.duplicateAction === 'skip');
        return {
            idx,
            movie: entry.movie,
            completeness: entry.completeness,
            hasImportedTriggers: entry.hasImportedTriggers,
            isDuplicate,
            duplicateIndex: dupIdx,
            selected: defaultSelected
        };
    });

    pendingImportPreview = {
        fileName: parsedResult.fileName || '',
        hasRichHeaders: parsedResult.hasRichHeaders,
        rows
    };

    const fetchMissingEl = document.getElementById('import-opt-fetch-missing');
    const fetchDtddEl = document.getElementById('import-opt-fetch-dtdd');
    const skipDupEl = document.getElementById('import-opt-skip-duplicates');

    const hasIncomplete = rows.some(r => r.completeness !== 'complete');
    if (fetchMissingEl) fetchMissingEl.checked = hasIncomplete;
    // Standardmaessig aus beim Re-Import, um DoesTheDogDie-Monatsbudget zu schonen
    if (fetchDtddEl) fetchDtddEl.checked = false;
    if (skipDupEl) skipDupEl.checked = settings.duplicateAction !== 'replace';

    renderImportPreviewTable();
    updateImportPreviewSummary();
    dialog.showModal();
}

function renderImportPreviewTable() {
    const tbody = document.getElementById('import-preview-tbody');
    if (!tbody || !pendingImportPreview) return;

    const skipDups = document.getElementById('import-opt-skip-duplicates')?.checked !== false;
    const fetchMissing = document.getElementById('import-opt-fetch-missing')?.checked !== false;

    tbody.innerHTML = pendingImportPreview.rows.map(row => {
        const m = row.movie;
        let statusLabel, statusClass;
        if (row.isDuplicate) {
            statusLabel = skipDups ? 'Duplikat (übersprungen)' : 'Duplikat (ersetzen)';
            statusClass = 'dup';
        } else if (row.completeness === 'complete' || !fetchMissing) {
            statusLabel = row.completeness === 'complete' ? 'Vollständig (0 API)' : 'Nur lokal (0 API)';
            statusClass = 'ok';
        } else if (row.completeness === 'partial') {
            statusLabel = 'Teilweise (Nachladen)';
            statusClass = 'partial';
        } else {
            statusLabel = 'Nur Titel (TMDB)';
            statusClass = 'fetch';
        }

        const fskText = m.fsk === 'unknown' ? '–' : `FSK ${m.fsk}`;
        const triggerText = (m.dtddTriggers || []).length
            ? `${m.dtddTriggers.length} Trigger`
            : '–';

        return `
            <tr class="${row.selected ? '' : 'import-row-dim'}">
                <td><input type="checkbox" data-import-idx="${row.idx}" ${row.selected ? 'checked' : ''} onchange="toggleImportRow(${row.idx}, this.checked)"></td>
                <td><b>${escapeHtml(m.title)}</b></td>
                <td>${m.year || '–'}</td>
                <td>${escapeHtml(fskText)}</td>
                <td>${m.shelfCategory ? escapeHtml(m.shelfCategory) : '–'}</td>
                <td>${escapeHtml(triggerText)}</td>
                <td><span class="import-status-badge ${statusClass}">${escapeHtml(statusLabel)}</span></td>
            </tr>`;
    }).join('');
}

function toggleImportRow(idx, checked) {
    if (!pendingImportPreview) return;
    const row = pendingImportPreview.rows.find(r => r.idx === idx);
    if (row) row.selected = checked;
    updateImportPreviewSummary();
}

function toggleAllImportRows(checked) {
    if (!pendingImportPreview) return;
    const skipDups = document.getElementById('import-opt-skip-duplicates')?.checked !== false;
    pendingImportPreview.rows.forEach(r => {
        r.selected = checked ? !(r.isDuplicate && skipDups) : false;
    });
    renderImportPreviewTable();
    updateImportPreviewSummary();
}

function onImportPreviewOptionsChange() {
    if (!pendingImportPreview) return;
    const skipDups = document.getElementById('import-opt-skip-duplicates')?.checked !== false;
    pendingImportPreview.rows.forEach(r => {
        if (r.isDuplicate) r.selected = !skipDups;
    });
    renderImportPreviewTable();
    updateImportPreviewSummary();
}

function updateImportPreviewSummary() {
    const el = document.getElementById('import-preview-summary');
    const quotaEl = document.getElementById('import-preview-quota');
    if (!el || !pendingImportPreview) return;

    const fetchMissing = document.getElementById('import-opt-fetch-missing')?.checked !== false;
    const fetchDtdd = document.getElementById('import-opt-fetch-dtdd')?.checked === true;
    const skipDups = document.getElementById('import-opt-skip-duplicates')?.checked !== false;

    const rows = pendingImportPreview.rows;
    const selectedRows = rows.filter(r => r.selected && !(r.isDuplicate && skipDups));
    const localOnlyCount = selectedRows.filter(r => !fetchMissing || r.completeness === 'complete').length;
    const tmdbFetchCount = selectedRows.length - localOnlyCount;
    const dtddFetchCount = fetchDtdd ? selectedRows.filter(r => !r.hasImportedTriggers).length : 0;
    const dupCount = rows.filter(r => r.isDuplicate).length;

    el.textContent = `${rows.length} Zeilen erkannt · ${selectedRows.length} zum Import ausgewählt · ${dupCount} Duplikat(e)`;

    if (quotaEl && typeof getDtddLimits === 'function' && typeof getDtddUsage === 'function') {
        const L = getDtddLimits();
        const remaining = Math.max(0, L.perMonth - getDtddUsage().count);
        quotaEl.textContent = `Geschätzte API-Aufrufe: ${localOnlyCount} lokal (0 API) · ${tmdbFetchCount} TMDB/FSK · ${dtddFetchCount} DoesTheDogDie (Restbudget: ${remaining}/${L.perMonth})`;
    }
}

function mergeImportedAndFetchedMovie(imported, fetched) {
    if (!fetched) return imported;
    const merged = { ...fetched };

    if (imported.shelfCategory) merged.shelfCategory = imported.shelfCategory;
    if (imported.note) merged.note = imported.note;
    if (imported.originalTitle && !merged.originalTitle) merged.originalTitle = imported.originalTitle;
    if (imported.year && !merged.year) merged.year = imported.year;
    if (imported.fsk !== 'unknown' && merged.fsk === 'unknown') merged.fsk = imported.fsk;
    if (imported.genres && imported.genres.length && (!merged.genres || !merged.genres.length)) merged.genres = imported.genres;
    if (imported.director && !merged.director) merged.director = imported.director;
    if (imported.runtime && !merged.runtime) merged.runtime = imported.runtime;
    if (imported.voteAverage > 0 && !merged.voteAverage) merged.voteAverage = imported.voteAverage;
    if (imported.triggersChecked) merged.triggersChecked = true;
    if (imported.dtddUrl && !merged.dtddUrl) {
        merged.dtddUrl = imported.dtddUrl;
        merged.dtddMediaId = imported.dtddMediaId;
    }
    if (imported.dtddTriggers && imported.dtddTriggers.length && (!merged.dtddTriggers || !merged.dtddTriggers.length)) {
        merged.dtddTriggers = imported.dtddTriggers;
        merged.dtddStatus = 'ok';
        merged.dtddFetchedAt = imported.dtddFetchedAt;
    }
    if (imported.customTriggers && imported.customTriggers.length) {
        merged.customTriggers = imported.customTriggers;
    }
    return merged;
}

async function runConfirmedImport() {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    if (!pendingImportPreview) return;
    const dialog = document.getElementById('import-preview-dialog');
    const fetchMissing = document.getElementById('import-opt-fetch-missing')?.checked !== false;
    const fetchDtdd = document.getElementById('import-opt-fetch-dtdd')?.checked === true;
    const skipDups = document.getElementById('import-opt-skip-duplicates')?.checked !== false;

    const toImport = pendingImportPreview.rows.filter(r => r.selected && !(r.isDuplicate && skipDups));
    if (dialog) dialog.close();

    if (toImport.length === 0) {
        pendingImportPreview = null;
        showToast('Keine Filme zum Importieren ausgewählt.');
        return;
    }

    await runTerminalAction('Smart-Import', async () => {
        let added = 0;
        let replaced = 0;
        let savedApiCalls = 0;
        const delay = parseInt(settings.requestDelayMs, 10) || 300;
        const syncedBatch = [];

        try {
            for (let i = 0; i < toImport.length; i++) {
                const row = toImport[i];
                const imported = row.movie;
                updateProgress((i + 1) / toImport.length);

                let finalMovie = imported;
                const needsMetadata = fetchMissing && row.completeness !== 'complete';
                const needsDtdd = fetchDtdd && !row.hasImportedTriggers;

                if (needsMetadata) {
                    const query = imported.year ? `${imported.title} (${imported.year})` : imported.title;
                    showToast(`Import ${i + 1}/${toImport.length}: Lade ${imported.title}…`);
                    const fetched = await fetchMovie(query, { fetchDtdd: needsDtdd });
                    finalMovie = mergeImportedAndFetchedMovie(imported, fetched);
                    if (i < toImport.length - 1) await new Promise(r => setTimeout(r, delay));
                } else {
                    savedApiCalls++;
                    if (needsDtdd) {
                        showToast(`Import ${i + 1}/${toImport.length}: Trigger für ${imported.title}…`);
                        applyDtddResult(finalMovie, await fetchDtddTriggers(finalMovie));
                    }
                }

                const dupIdx = findExistingDuplicateIndex(finalMovie);
                if (dupIdx >= 0) {
                    if (!skipDups) {
                        movies[dupIdx] = finalMovie;
                        syncedBatch.push(finalMovie);
                        replaced++;
                    }
                } else {
                    movies.push(finalMovie);
                    syncedBatch.push(finalMovie);
                    added++;
                }
            }

            hideProgress();
            saveMovies(movies);
            if (typeof syncOnMoviesUpserted === 'function' && syncedBatch.length) syncOnMoviesUpserted(syncedBatch);
            applyFilters();
            ensureCollectionsLoaded();

            showToast(`Import fertig: ${added} neu, ${replaced} ersetzt (${savedApiCalls} ohne TMDB-Aufruf übernommen).`);
        } catch (error) {
            hideProgress();
            showToast(`Import-Fehler: ${error.message}`);
            console.error('Smart-Import Fehler:', error);
        } finally {
            pendingImportPreview = null;
        }
    });
}

// ===== Export: Spaltenwerte, Sortierung, Download =====

function getExportCellValue(movie, key, seriesStatus) {
    switch (key) {
        case 'title': return movie.title || '';
        case 'originalTitle': return movie.originalTitle || '';
        case 'year': return movie.year || '';
        case 'fsk': return movie.fsk === 'unknown' || movie.fsk == null ? 'Unbekannt / Prüfung' : `FSK ${movie.fsk}`;
        case 'genres': return (movie.genres || []).map(g => toSwissGerman(g)).join(', ');
        case 'director': return movie.director || '';
        case 'runtime': return movie.runtime || '';
        case 'rating': return movie.voteAverage > 0 ? `${(movie.voteAverage * 10).toFixed(0)}/100` : '';
        case 'shelf': return movie.shelfCategory ? toSwissGerman(movie.shelfCategory) : '';
        case 'series': return typeof getSeriesExportText === 'function' ? getSeriesExportText(movie, seriesStatus) : (movie.collectionName || '');
        case 'note': return movie.note || '';
        case 'triggers': {
            const consolidated = typeof getConsolidatedTriggers === 'function'
                ? getConsolidatedTriggers(movie).map(g => `${g.parent}${g.count > 1 ? ` (${g.count})` : ''}${!g.allTranslated ? ' (EN)' : ''}`)
                : (movie.dtddTriggers || []).filter(t => t.enabled !== false).map(t => {
                    const disp = getTriggerDisplay(t);
                    return disp.parent + (disp.translated === false ? ' (EN)' : '');
                });
            const custom = (movie.customTriggers || []).map(c => toSwissGerman(c));
            return [...new Set([...consolidated, ...custom])].join(', ');
        }
        case 'triggersChecked': return movie.triggersChecked ? 'Geprüft' : 'Ungeprüft';
        case 'dtddLink': return movie.dtddUrl || movie.dtddSearchUrl || buildDtddSearchUrl(movie.originalTitle || movie.title);
        case 'source': return movie.source || '';
        default: return '';
    }
}

function sortMoviesForExport(list, sortValue) {
    const locale = settings.sortLocale === 'en' ? 'en-US' : 'de-CH';
    const categories = getShelfCategories();
    const fskVal = m => (m.fsk === 'unknown' || m.fsk == null ? 99 : m.fsk);
    const triggerCount = m => (typeof getConsolidatedTriggers === 'function'
        ? getConsolidatedTriggers(m).length
        : (m.dtddTriggers || []).filter(t => t.enabled !== false).length) + (m.customTriggers || []).length;

    return list.slice().sort((a, b) => {
        switch (sortValue) {
            case 'triggers-desc':
            case 'triggers-asc':
                return (sortValue === 'triggers-desc' ? -1 : 1) * (triggerCount(a) - triggerCount(b));
            case 'year-desc': return (b.year || 0) - (a.year || 0);
            case 'fsk-asc': return fskVal(a) - fskVal(b) || (a.title || '').localeCompare(b.title || '', locale);
            case 'shelf-asc': {
                const ia = categories.indexOf(a.shelfCategory), ib = categories.indexOf(b.shelfCategory);
                const va = ia === -1 ? 9999 : ia, vb = ib === -1 ? 9999 : ib;
                return va - vb || (a.title || '').localeCompare(b.title || '', locale);
            }
            default: return (a.title || '').localeCompare(b.title || '', locale);
        }
    });
}

function getExportSourceMovies(scope) {
    if (scope === 'selected') {
        return typeof selectedMovies !== 'undefined'
            ? movies.filter(m => selectedMovies.has(m))
            : [];
    }
    if (scope === 'filtered') {
        return filteredMovies;
    }
    return movies;
}

function getPrintGroupLabel(movie, groupBy) {
    if (groupBy === 'fsk') {
        return movie.fsk === 'unknown' || movie.fsk == null ? 'Unbekannt / Prüfung' : `FSK ${movie.fsk}`;
    }
    if (groupBy === 'genre') {
        return (movie.genres && movie.genres.length > 0) ? toSwissGerman(movie.genres[0]) : 'Kein Genre';
    }
    if (groupBy === 'shelf') {
        return movie.shelfCategory ? toSwissGerman(movie.shelfCategory) : 'Nicht zugeordnet';
    }
    return '';
}

function buildPrintSheetHtml(list, columns, groupBy, includePosters, scope) {
    const seriesStatus = columns.some(c => c.key === 'series') && typeof computeSeriesStatus === 'function'
        ? computeSeriesStatus()
        : null;
    const scopeLabel = scope === 'selected'
        ? 'Ausgewählte Filme'
        : (scope === 'filtered' ? 'Aktuell gefilterte Filme' : 'Alle Filme');
    const dateStr = new Date().toLocaleDateString('de-CH');
    const totalCols = columns.length + (includePosters ? 1 : 0);

    const headerCells = [
        ...(includePosters ? ['<th style="width:36px;">Bild</th>'] : []),
        ...columns.map(c => `<th>${escapeHtml(c.label)}</th>`)
    ].join('');

    const renderPrintRow = (movie) => {
        const posterCell = includePosters
            ? `<td class="print-poster-cell">${movie.posterUrl
                ? `<img src="${escapeHtml(movie.posterUrl)}" alt="${escapeHtml(movie.title)}">`
                : '<div class="print-poster-empty">🎬</div>'}</td>`
            : '';

        const cells = columns.map(col => {
            if (col.key === 'fsk') {
                const fskCls = movie.fsk === 'unknown' || movie.fsk == null ? '' : `fsk-${movie.fsk}`;
                const fskTxt = movie.fsk === 'unknown' || movie.fsk == null ? 'Unbekannt / Prüfung' : `FSK ${movie.fsk}`;
                return `<td><span class="fsk-badge ${fskCls}">${escapeHtml(fskTxt)}</span></td>`;
            }
            if (col.key === 'shelf') {
                return movie.shelfCategory
                    ? `<td><span class="shelf-badge">${escapeHtml(toSwissGerman(movie.shelfCategory))}</span></td>`
                    : '<td>–</td>';
            }
            if (col.key === 'title') {
                return `<td><b>${escapeHtml(movie.title || '')}</b></td>`;
            }
            const val = getExportCellValue(movie, col.key, seriesStatus);
            return `<td>${val !== '' && val != null ? escapeHtml(String(val)) : '–'}</td>`;
        }).join('');

        return `<tr>${posterCell}${cells}</tr>`;
    };

    let bodyHtml = '';
    if (groupBy) {
        const groups = new Map();
        for (const movie of list) {
            const label = getPrintGroupLabel(movie, groupBy);
            if (!groups.has(label)) groups.set(label, []);
            groups.get(label).push(movie);
        }
        for (const [groupLabel, groupMovies] of groups.entries()) {
            bodyHtml += `<tr class="print-group-row"><td colspan="${totalCols}">${escapeHtml(groupLabel)} (${groupMovies.length})</td></tr>`;
            bodyHtml += groupMovies.map(renderPrintRow).join('');
        }
    } else {
        bodyHtml = list.map(renderPrintRow).join('');
    }

    return `
        <div class="print-sheet-header">
            <h1>🎬 Filmsammlung – Druckübersicht</h1>
            <div class="print-sheet-meta">${escapeHtml(scopeLabel)} · ${list.length} ${list.length === 1 ? 'Film' : 'Filme'} · Stand: ${escapeHtml(dateStr)}</div>
        </div>
        <table class="print-sheet-table">
            <thead><tr>${headerCells}</tr></thead>
            <tbody>${bodyHtml}</tbody>
        </table>
    `;
}

function cleanupCustomPrint() {
    document.body.classList.remove('custom-print-active');
    const sheet = document.getElementById('print-sheet');
    if (sheet) {
        sheet.innerHTML = '';
        sheet.setAttribute('aria-hidden', 'true');
    }
}

window.onNativePrintFinished = cleanupCustomPrint;
window.addEventListener('afterprint', cleanupCustomPrint);

function printMovies(scope, sortValue, columnKeys, groupBy, includePosters) {
    const source = getExportSourceMovies(scope);
    if (source.length === 0) {
        throw new Error('Keine Filme für die ausgewählte Option vorhanden.');
    }
    const list = sortMoviesForExport(source, sortValue);
    const columns = EXPORT_COLUMNS.filter(c => columnKeys.includes(c.key));
    if (columns.length === 0) throw new Error('Bitte mindestens eine Spalte auswählen.');

    const sheet = document.getElementById('print-sheet');
    if (!sheet) {
        throw new Error('Druckbereich konnte nicht initialisiert werden.');
    }

    sheet.innerHTML = buildPrintSheetHtml(list, columns, groupBy, includePosters, scope);
    sheet.setAttribute('aria-hidden', 'false');
    document.body.classList.add('custom-print-active');

    const jobTitle = `Filmsammlung_${new Date().toISOString().slice(0, 10)}`;
    const launch = () => {
        if (window.AndroidPrintBridge && typeof window.AndroidPrintBridge.printPage === 'function') {
            window.AndroidPrintBridge.printPage(jobTitle);
        } else {
            window.print();
        }
    };

    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => setTimeout(launch, 60));
    } else {
        setTimeout(launch, 60);
    }
    return list.length;
}

function exportMovies(format, scope, sortValue, columnKeys) {
    const source = getExportSourceMovies(scope);
    const list = sortMoviesForExport(source, sortValue);
    const columns = EXPORT_COLUMNS.filter(c => columnKeys.includes(c.key));
    if (columns.length === 0) throw new Error('Bitte mindestens eine Spalte auswählen.');

    const header = columns.map(c => c.label);
    const seriesStatus = columnKeys.includes('series') && typeof computeSeriesStatus === 'function' ? computeSeriesStatus() : null;
    const rows = list.map(m => columns.map(c => getExportCellValue(m, c.key, seriesStatus)));
    const timestamp = new Date().toISOString().slice(0, 10);

    if (format === 'csv') {
        const esc = v => {
            const str = String(v ?? '');
            return /[";\n\r]/.test(str) || str !== str.trim() ? `"${str.replace(/"/g, '""')}"` : str;
        };
        const csv = '\uFEFF' + [header, ...rows].map(r => r.map(esc).join(';')).join('\r\n') + '\r\n';
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `filmsammlung_${timestamp}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else {
        const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
        ws['!cols'] = columns.map(c => ({ wch: c.width || 15 }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Filme');
        XLSX.writeFile(wb, `filmsammlung_${timestamp}.xlsx`);
    }
    return list.length;
}

function openExportDialog(format, forcedScope) {
    if (movies.length === 0) {
        showToast('Keine Filme zum Exportieren oder Drucken vorhanden.');
        return;
    }
    const dialog = document.getElementById('export-dialog');
    if (!dialog) return;

    const selectedCount = typeof selectedMovies !== 'undefined' ? selectedMovies.size : 0;
    const selectedCountEl = document.getElementById('export-selected-count');
    if (selectedCountEl) selectedCountEl.textContent = selectedCount;
    const selectedRadio = document.getElementById('export-scope-selected');
    const selectedLabel = document.getElementById('export-scope-selected-label');
    if (selectedRadio) selectedRadio.disabled = selectedCount === 0;
    if (selectedLabel) selectedLabel.classList.toggle('disabled', selectedCount === 0);

    const fmt = format || settings.exportFormat || 'xlsx';
    const fmtInput = dialog.querySelector(`input[name="export-format"][value="${fmt}"]`);
    if (fmtInput) fmtInput.checked = true;

    let targetScope = forcedScope || settings.exportScope || 'all';
    if (!forcedScope && fmt === 'pdf') {
        targetScope = selectedCount > 0 ? 'selected' : 'filtered';
    }
    if (targetScope === 'selected' && selectedCount === 0) {
        targetScope = 'filtered';
    }
    const scopeInput = dialog.querySelector(`input[name="export-scope"][value="${targetScope}"]`);
    if (scopeInput) scopeInput.checked = true;

    const sortSelect = document.getElementById('export-dialog-sort');
    const validSorts = ['title-asc', 'year-desc', 'fsk-asc', 'shelf-asc', 'triggers-desc', 'triggers-asc'];
    sortSelect.value = validSorts.includes(settings.exportSortBy) ? settings.exportSortBy : 'title-asc';

    const groupSelect = document.getElementById('export-dialog-group');
    if (groupSelect) {
        const uiGroup = document.getElementById('group-by')?.value || '';
        const savedGroup = settings.exportGroupBy !== undefined ? settings.exportGroupBy : uiGroup;
        groupSelect.value = ['shelf', 'fsk', 'genre'].includes(savedGroup) ? savedGroup : '';
    }

    const posterCheck = document.getElementById('export-pdf-posters');
    if (posterCheck) {
        posterCheck.checked = settings.exportIncludePosters !== false;
    }

    const selectedCols = Array.isArray(settings.exportColumns) && settings.exportColumns.length ? settings.exportColumns : DEFAULT_EXPORT_COLUMNS;
    const container = document.getElementById('export-columns');
    container.innerHTML = EXPORT_COLUMNS.map(c => `
        <label class="export-col">
            <input type="checkbox" value="${c.key}" ${selectedCols.includes(c.key) ? 'checked' : ''}>
            <span>${escapeHtml(c.label)}</span>
        </label>`).join('');

    updateExportSummary();
    dialog.showModal();
}

function setAllExportColumns(checked) {
    document.querySelectorAll('#export-columns input[type="checkbox"]').forEach(cb => { cb.checked = checked; });
    updateExportSummary();
}

function updateExportSummary() {
    const dialog = document.getElementById('export-dialog');
    const el = document.getElementById('export-summary');
    if (!dialog || !el) return;

    const selectedCount = typeof selectedMovies !== 'undefined' ? selectedMovies.size : 0;
    let scope = (dialog.querySelector('input[name="export-scope"]:checked') || {}).value || 'all';
    if (scope === 'selected' && selectedCount === 0) {
        scope = 'filtered';
        const filteredRadio = dialog.querySelector('input[name="export-scope"][value="filtered"]');
        if (filteredRadio) filteredRadio.checked = true;
    }

    const count = scope === 'selected'
        ? selectedCount
        : (scope === 'filtered' ? filteredMovies.length : movies.length);
    const cols = document.querySelectorAll('#export-columns input:checked').length;
    const fmt = (dialog.querySelector('input[name="export-format"]:checked') || {}).value || 'xlsx';

    const pdfOpts = document.getElementById('export-pdf-options');
    if (pdfOpts) pdfOpts.style.display = fmt === 'pdf' ? '' : 'none';

    const submitBtn = document.getElementById('export-submit-btn');
    if (submitBtn) {
        submitBtn.textContent = fmt === 'pdf' ? '🖨️ Drucken / Als PDF speichern' : '⬇️ Herunterladen';
    }

    const fmtLabel = fmt === 'pdf' ? 'Druck / PDF' : `.${fmt}`;
    el.textContent = `${count} Filme · ${cols} Spalten · ${fmtLabel}`;
}

function runExport() {
    const dialog = document.getElementById('export-dialog');
    const format = (dialog.querySelector('input[name="export-format"]:checked') || {}).value || 'xlsx';
    const scope = (dialog.querySelector('input[name="export-scope"]:checked') || {}).value || 'all';
    const sortValue = document.getElementById('export-dialog-sort').value;
    const groupBy = document.getElementById('export-dialog-group')?.value || '';
    const includePosters = document.getElementById('export-pdf-posters')?.checked !== false;
    const columnKeys = [...document.querySelectorAll('#export-columns input:checked')].map(cb => cb.value);

    if (columnKeys.length === 0) {
        showToast('Bitte mindestens eine Spalte auswählen.');
        return;
    }

    settings.exportFormat = format;
    if (scope !== 'selected') settings.exportScope = scope;
    settings.exportSortBy = sortValue;
    settings.exportColumns = columnKeys;
    if (format === 'pdf') {
        settings.exportGroupBy = groupBy;
        settings.exportIncludePosters = includePosters;
    }
    saveSettings();

    try {
        if (format === 'pdf') {
            const count = printMovies(scope, sortValue, columnKeys, groupBy, includePosters);
            dialog.close();
            showToast(`Druck- / PDF-Ansicht für ${count} Film(e) wird geöffnet…`);
        } else {
            const count = exportMovies(format, scope, sortValue, columnKeys);
            dialog.close();
            showToast(`${count} Filme als ${format === 'csv' ? 'CSV' : 'Excel'}-Datei exportiert.`);
        }
    } catch (error) {
        showToast(`Export-Fehler: ${error.message}`);
        console.error('Export-Fehler:', error);
    }
}

async function importFile(event) {
    const fileInput = event.target;
    if (!fileInput.files || fileInput.files.length === 0) return;
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) {
        fileInput.value = '';
        return;
    }

    const file = fileInput.files[0];

    try {
        showToast('Lese Datei für Vorschau…');
        const parsedResult = await parseImportFile(file);

        if (!parsedResult.items.length) {
            showToast('Keine Filmtitel in der Datei gefunden.');
            return;
        }

        openImportPreviewDialog(parsedResult);
    } catch (error) {
        showToast(`Fehler: ${error.message}`);
        console.error('Import-Fehler:', error);
    } finally {
        fileInput.value = '';
    }
}

function exportToXlsx() {
    openExportDialog('xlsx');
}

function exportToCsv() {
    openExportDialog('csv');
}

function updateProgress(fraction) {
    const bar = document.getElementById('progress-bar');
    const fill = document.getElementById('progress-fill');

    if (bar && fill) {
        bar.style.display = 'block';
        fill.style.width = `${Math.round(fraction * 100)}%`;
    }
}

function hideProgress() {
    const bar = document.getElementById('progress-bar');
    if (bar) {
        setTimeout(() => {
            bar.style.display = 'none';
        }, 500);
    }
}
