// Filmsammlung - Hauptanwendung (de-CH, konsolidierte Triggerwarnungen, Filmreihen)

let movies = [];
let filteredMovies = [];
let activeFskFilters = new Set(['']);
let currentSort = { key: 'title', dir: 1 };
let editingMovieIndex = -1;
let excludedTriggers = new Set();
let editDtddDraft = null;
let selectedMovies = new Set();
let currentRandomMovie = null;
let currentDescriptionMovie = null;
let descriptionDialogRequestSeq = 0;

document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    movies = loadMovies();
    populateGenreFilter();
    populateShelfFilter();
    populateBulkShelfSelect();
    renderShelfCategories();
    applyFilters();

    ensureCollectionsLoaded();
    translateUntranslatedStoredTriggers();

    if (localStorage.getItem('filmsammlung_movie_list_collapsed') === '1') {
        toggleMovieList(true);
    }

    const editForm = document.getElementById('edit-form');
    if (editForm) editForm.addEventListener('submit', handleEditSubmit);
    if (typeof initSync === 'function') initSync();
});

// Vorhandene Trigger ohne de-CH Uebersetzung beim Start einmalig als Batch nachuebersetzen
async function translateUntranslatedStoredTriggers() {
    const untranslated = [];
    for (const m of movies) {
        for (const t of m.dtddTriggers || []) {
            const disp = getTriggerDisplay(t);
            t.deName = disp.de;
            t.translated = disp.translated;
            t.parentCategory = disp.parent;
            if (!disp.translated) untranslated.push(t);
        }
    }
    if (untranslated.length === 0) return;
    await translateMissingDtddTopics(untranslated);
    saveMovies(movies);
    applyFilters();
}

function populateGenreFilter() {
    const select = document.getElementById('genre-filter');
    if (!select) return;
    const genres = getAllGenres().sort((a, b) => a.localeCompare(b, 'de-CH'));

    for (const genre of genres) {
        const option = document.createElement('option');
        option.value = genre;
        option.textContent = genre;
        select.appendChild(option);
    }
}

function populateShelfFilter() {
    const select = document.getElementById('shelf-filter');
    if (!select) return;
    const currentValue = select.value;
    const categorySet = new Set(getShelfCategories());
    for (const m of movies) {
        if (m && m.shelfCategory) categorySet.add(m.shelfCategory);
    }
    const sorted = Array.from(categorySet).sort((a, b) => a.localeCompare(b, 'de-CH'));

    const allShelvesLabel = typeof t === 'function' ? t('filter_all_shelves', 'Alle Regal-Fächer') : 'Alle Regal-Fächer';
    const noneShelfLabel = typeof t === 'function' ? t('filter_shelf_none', 'Nicht zugeordnet') : 'Nicht zugeordnet';
    select.innerHTML = `<option value="">${escapeHtml(allShelvesLabel)}</option><option value="__none__">${escapeHtml(noneShelfLabel)}</option>`;
    for (const cat of sorted) {
        const option = document.createElement('option');
        option.value = cat;
        option.textContent = toSwissGerman(cat);
        select.appendChild(option);
    }
    if (Array.from(select.options).some(opt => opt.value === currentValue)) {
        select.value = currentValue;
    }
}

async function addMovies() {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    const input = document.getElementById('titles-input');
    const text = input.value.trim();

    if (!text) {
        showToast('Bitte gib mindestens einen Filmtitel ein.');
        return;
    }

    const titles = text.split(/\r?\n/).map(t => t.trim()).filter(t => t);
    if (titles.length === 0) {
        showToast('Keine gültigen Filmtitel gefunden.');
        return;
    }

    try {
        showToast(`Suche ${titles.length} Filme...`);

        const newMovies = await fetchMovies(titles, (current, total, title) => {
            updateProgress(current / total);
            showToast(`Hole Daten für Film ${current}/${total}: ${title}`);
        });

        hideProgress();

        let added = 0;
        const synced = [];
        for (const movie of newMovies) {
            if (typeof stampMovieEditor === 'function') stampMovieEditor(movie, 'added');
            const existingIndex = movies.findIndex(m => m.id === movie.id && movie.id !== null);
            if (existingIndex >= 0) {
                if (settings.duplicateAction === 'replace') {
                    movies[existingIndex] = movie;
                    synced.push(movie);
                }
            } else {
                movies.push(movie);
                synced.push(movie);
                added++;
            }
        }

        saveMovies(movies);
        if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted(synced);

        if (settings.autoSortOnAdd) {
            applyFilters();
        } else {
            renderTable();
            updateStats();
        }

        showToast(`${added} neue Filme hinzugefügt.`);
        ensureCollectionsLoaded();
    } catch (error) {
        hideProgress();
        showToast(`Fehler: ${error.message}`);
        console.error('Suchfehler:', error);
    }

    input.value = '';
}

function addMoviesToTable(newMovies) {
    let added = 0;
    const pushed = [];

    for (const movie of newMovies) {
        if (!movies.some(m => m.id === movie.id && movie.id !== null)) {
            movies.push(movie);
            pushed.push(movie);
            added++;
        }
    }

    saveMovies(movies);
    if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted(pushed);
    applyFilters();
    ensureCollectionsLoaded();
    return added;
}

function toggleFskFilter(fsk) {
    const fskStr = String(fsk);

    if (fskStr === '') {
        activeFskFilters = new Set(['']);
    } else {
        activeFskFilters.delete('');

        if (activeFskFilters.has(fskStr)) {
            activeFskFilters.delete(fskStr);
        } else {
            activeFskFilters.add(fskStr);
        }

        if (activeFskFilters.size === 0) {
            activeFskFilters = new Set(['']);
        }
    }

    updateChipUI();
    applyFilters();
}

function updateChipUI() {
    const chips = document.querySelectorAll('#fsk-chips .chip');

    for (const chip of chips) {
        const fsk = chip.dataset.fsk;
        if (activeFskFilters.has(fsk)) {
            chip.classList.add('active');
        } else {
            chip.classList.remove('active');
        }
    }
}

function setSort(sortKey) {
    if (currentSort.key === sortKey.split('-')[0]) {
        currentSort.dir *= -1;
    } else {
        currentSort = { key: sortKey.split('-')[0], dir: 1 };
    }

    applyFilters();
}

function setSortFromSelect(value) {
    const [key, dir] = value.split('-');
    currentSort = { key, dir: dir === 'desc' ? -1 : 1 };
    applyFilters();
}

function toggleSeriesSection(force) {
    const body = document.getElementById('series-body');
    const icon = document.getElementById('series-toggle-icon');
    if (!body) return;
    const collapse = typeof force === 'boolean' ? force : body.style.display !== 'none';
    body.style.display = collapse ? 'none' : '';
    if (icon) icon.textContent = collapse ? '▶' : '▼';
    try { localStorage.setItem('filmsammlung_series_collapsed', collapse ? '1' : '0'); } catch (e) {}
}

function applyManualDtddUrl() {
    if (!editDtddDraft) return;
    const input = document.getElementById('edit-dtdd-url');
    const raw = input.value.trim();
    if (!raw) {
        editDtddDraft.url = null;
        editDtddDraft.mediaId = null;
    } else {
        const m = raw.match(/^https:\/\/(?:www\.)?doesthedogdie\.com\/media\/(\d+)/i);
        if (!m) {
            alert('Bitte einen Link im Format https://www.doesthedogdie.com/media/12345 eingeben.');
            return;
        }
        editDtddDraft.mediaId = m[1];
        editDtddDraft.url = `https://www.doesthedogdie.com/media/${m[1]}`;
    }
    renderEditTriggerList();
}

function compareMovies(a, b) {
    const locale = settings.sortLocale === 'en' ? 'en-US' : 'de-CH';
    let valA, valB;

    switch (currentSort.key) {
        case 'title':
            valA = a.title || '';
            valB = b.title || '';
            return currentSort.dir * valA.localeCompare(valB, locale);
        case 'year':
            valA = a.year || 0;
            valB = b.year || 0;
            return currentSort.dir * (valA - valB);
        case 'fsk': {
            let fskA, fskB;
            if (a.fsk === 'unknown') {
                fskA = settings.unknownFskPosition === 'start' ? -1 :
                    settings.unknownFskPosition === 'middle' ? 99 : 100;
            } else {
                fskA = a.fsk;
            }
            if (b.fsk === 'unknown') {
                fskB = settings.unknownFskPosition === 'start' ? -1 :
                    settings.unknownFskPosition === 'middle' ? 99 : 100;
            } else {
                fskB = b.fsk;
            }
            return currentSort.dir * (fskA - fskB);
        }
        case 'triggers': {
            const countA = getConsolidatedTriggers(a).length + (a.customTriggers || []).length;
            const countB = getConsolidatedTriggers(b).length + (b.customTriggers || []).length;
            return currentSort.dir * (countA - countB);
        }
        case 'shelf': {
            valA = a.shelfCategory || '';
            valB = b.shelfCategory || '';
            const categories = getShelfCategories();
            const idxA = categories.indexOf(valA);
            const idxB = categories.indexOf(valB);
            if (idxA === -1 && idxB === -1) return 0;
            if (idxA === -1) return currentSort.dir * 1;
            if (idxB === -1) return currentSort.dir * -1;
            return currentSort.dir * (idxA - idxB);
        }
        default:
            return 0;
    }
}

const SEARCH_FILLER_WORDS = new Set(['der', 'die', 'das', 'von', 'the', 'of', 'a', 'an']);

function normalizeSearchBase(text, expandUmlauts) {
    let s = String(text || '')
        .normalize('NFC')
        .replace(/ẞ/g, 'SS')
        .replace(/ß/g, 'ss')
        .toLowerCase();

    if (expandUmlauts) {
        s = s
            .replace(/ä/g, 'ae')
            .replace(/ö/g, 'oe')
            .replace(/ü/g, 'ue');
    }

    return s
        .replace(/œ/g, 'oe')
        .replace(/æ/g, 'ae')
        .replace(/ø/g, 'o')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function tokenizeSearchText(text, expandUmlauts) {
    const normalized = normalizeSearchBase(text, expandUmlauts);
    if (!normalized) return { allTokens: [], sigTokens: [], compact: '' };
    const allTokens = normalized.split(' ').filter(Boolean);
    const sigTokens = allTokens.filter(token => !SEARCH_FILLER_WORDS.has(token));
    return {
        allTokens,
        sigTokens,
        compact: allTokens.join('')
    };
}

function levenshteinDistance(a, b) {
    if (a === b) return 0;
    const m = a.length;
    const n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;

    let prev = new Array(n + 1);
    let curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;

    for (let i = 1; i <= m; i++) {
        curr[0] = i;
        const ca = a.charCodeAt(i - 1);
        for (let j = 1; j <= n; j++) {
            const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
            curr[j] = Math.min(
                prev[j] + 1,
                curr[j - 1] + 1,
                prev[j - 1] + cost
            );
        }
        const tmp = prev;
        prev = curr;
        curr = tmp;
    }
    return prev[n];
}

function extractAlternativeTitles(movie) {
    const rawLists = [
        movie.alternativeTitles,
        movie.altTitles,
        movie.alternateTitles,
        movie.aliases,
        movie.otherTitles
    ];
    const titles = [];
    for (const entry of rawLists) {
        if (!entry) continue;
        if (typeof entry === 'string') {
            titles.push(entry);
        } else if (Array.isArray(entry)) {
            for (const item of entry) {
                if (typeof item === 'string') {
                    titles.push(item);
                } else if (item && typeof item === 'object') {
                    if (item.title) titles.push(item.title);
                    if (item.name) titles.push(item.name);
                }
            }
        }
    }
    return titles;
}

function getMovieSearchData(movie) {
    const fields = [
        movie.title,
        movie.originalTitle,
        movie.englishTitle,
        ...extractAlternativeTitles(movie),
        movie.director,
        movie.note,
        ...(movie.genres || [])
    ].filter(Boolean);

    const allTokenSet = new Set();
    const sigTokenSet = new Set();
    const compacts = [];

    for (const field of fields) {
        const collapsed = tokenizeSearchText(field, false);
        const expanded = tokenizeSearchText(field, true);
        for (const t of collapsed.allTokens) allTokenSet.add(t);
        for (const t of expanded.allTokens) allTokenSet.add(t);
        for (const t of collapsed.sigTokens) sigTokenSet.add(t);
        for (const t of expanded.sigTokens) sigTokenSet.add(t);
        if (collapsed.compact) compacts.push(collapsed.compact);
        if (expanded.compact && expanded.compact !== collapsed.compact) compacts.push(expanded.compact);
    }

    return {
        allTokens: Array.from(allTokenSet),
        sigTokens: Array.from(sigTokenSet),
        compacts
    };
}

function buildQueryTokenPairs(rawQuery) {
    const collapsed = tokenizeSearchText(rawQuery, false);
    const expanded = tokenizeSearchText(rawQuery, true);

    const buildPairs = (tokensA, tokensB) => {
        const pairs = [];
        const len = Math.max(tokensA.length, tokensB.length);
        for (let i = 0; i < len; i++) {
            const variants = new Set();
            if (tokensA[i]) variants.add(tokensA[i]);
            if (tokensB[i]) variants.add(tokensB[i]);
            if (variants.size > 0) pairs.push(Array.from(variants));
        }
        return pairs;
    };

    const sigPairs = buildPairs(collapsed.sigTokens, expanded.sigTokens);
    if (sigPairs.length > 0) {
        return { pairs: sigPairs, useSignificantOnly: true };
    }
    return { pairs: buildPairs(collapsed.allTokens, expanded.allTokens), useSignificantOnly: false };
}

function tokenMatchesMovie(queryVariants, targetTokens, targetCompacts) {
    for (const qw of queryVariants) {
        if (!qw) continue;
        const maxDist = qw.length >= 7 ? 2 : (qw.length >= 4 ? 1 : 0);

        for (const tw of targetTokens) {
            if (tw === qw) return true;
            if (qw.length >= 2 && tw.startsWith(qw)) return true;
            if (qw.length >= 3 && tw.includes(qw)) return true;
            if (maxDist > 0 && Math.abs(tw.length - qw.length) <= maxDist) {
                if (levenshteinDistance(qw, tw) <= maxDist) return true;
            }
        }

        if (qw.length >= 4) {
            for (const tc of targetCompacts) {
                if (tc.includes(qw)) return true;
            }
        }
    }
    return false;
}

function matchesMovieSearch(movie, parsedQuery) {
    if (!parsedQuery.pairs.length) return true;
    const data = getMovieSearchData(movie);
    const targetTokens = parsedQuery.useSignificantOnly ? data.sigTokens : data.allTokens;
    return parsedQuery.pairs.every(variants => tokenMatchesMovie(variants, targetTokens, data.compacts));
}

function applyFilters() {
    populateShelfFilter();
    const rawSearchQuery = document.getElementById('search-input').value.trim();
    const parsedQuery = rawSearchQuery ? buildQueryTokenPairs(rawSearchQuery) : null;
    const genreFilter = document.getElementById('genre-filter').value;
    const shelfFilterEl = document.getElementById('shelf-filter');
    const shelfFilter = shelfFilterEl ? shelfFilterEl.value : '';
    const groupBy = document.getElementById('group-by').value;

    filteredMovies = movies.filter(movie => {
        const movieFskStr = String(movie.fsk);
        if (!activeFskFilters.has('') && !activeFskFilters.has(movieFskStr)) {
            return false;
        }

        if (excludedTriggers.size > 0 && getMovieTriggerLabels(movie).some(t => excludedTriggers.has(t))) {
            return false;
        }

        if (genreFilter && !(movie.genres || []).includes(genreFilter)) {
            return false;
        }

        if (shelfFilter === '__none__') {
            if (movie.shelfCategory) return false;
        } else if (shelfFilter && movie.shelfCategory !== shelfFilter) {
            return false;
        }

        if (parsedQuery && !matchesMovieSearch(movie, parsedQuery)) {
            return false;
        }

        return true;
    });

    filteredMovies.sort(compareMovies);

    if (groupBy) {
        renderGroupedTable(groupBy);
    } else {
        renderTable();
    }

    updateStats();
    populateTriggerFilter();
    renderSeriesSection();
    updateBulkSelectionUI();
}

function renderTable() {
    const tbody = document.getElementById('movie-tbody');
    const countEl = document.getElementById('movie-count');

    countEl.textContent = movies.length;

    if (filteredMovies.length === 0) {
        const emptyText = movies.length === 0
            ? (typeof t === 'function' ? t('empty_movies_row', 'Noch keine Filme hinzugefügt. Gib Titel oben ein oder importiere eine Datei.') : 'Noch keine Filme hinzugefügt. Gib Titel oben ein oder importiere eine Datei.')
            : (typeof t === 'function' ? t('no_movies_match_filters', 'Keine Filme entsprechen den Filtern.') : 'Keine Filme entsprechen den Filtern.');
        tbody.innerHTML = `<tr class="empty-row"><td colspan="11">${escapeHtml(emptyText)}</td></tr>`;
        updateBulkSelectionUI();
        return;
    }

    let html = '';
    for (let i = 0; i < filteredMovies.length; i++) {
        const movie = filteredMovies[i];
        const mainIndex = movies.indexOf(movie);
        html += renderMovieRow(movie, mainIndex >= 0 ? mainIndex : i);
    }

    tbody.innerHTML = html;
    updateBulkSelectionUI();
    if (typeof applyRolePermissionsUI === 'function') applyRolePermissionsUI();
}

function renderGroupedTable(groupBy) {
    const tbody = document.getElementById('movie-tbody');
    const countEl = document.getElementById('movie-count');

    countEl.textContent = movies.length;

    if (filteredMovies.length === 0) {
        const emptyText = movies.length === 0
            ? (typeof t === 'function' ? t('empty_movies_row', 'Noch keine Filme hinzugefügt. Gib Titel oben ein oder importiere eine Datei.') : 'Noch keine Filme hinzugefügt. Gib Titel oben ein oder importiere eine Datei.')
            : (typeof t === 'function' ? t('no_movies_match_filters', 'Keine Filme entsprechen den Filtern.') : 'Keine Filme entsprechen den Filtern.');
        tbody.innerHTML = `<tr class="empty-row"><td colspan="11">${escapeHtml(emptyText)}</td></tr>`;
        updateBulkSelectionUI();
        return;
    }

    const unknownFskLabel = typeof t === 'function' ? t('fsk_unknown_review', 'Unbekannt / Prüfung') : 'Unbekannt / Prüfung';
    const noGenreLabel = typeof t === 'function' ? t('group_no_genre', 'Kein Genre') : 'Kein Genre';
    const noShelfLabel = typeof t === 'function' ? t('filter_shelf_none', 'Nicht zugeordnet') : 'Nicht zugeordnet';
    const noTriggerLabel = typeof t === 'function' ? t('group_no_triggers', 'Keine Triggerwarnungen') : 'Keine Triggerwarnungen';
    const groups = {};
    for (const movie of filteredMovies) {
        let groupKeys = [];
        if (groupBy === 'fsk') {
            groupKeys = [movie.fsk === 'unknown' ? unknownFskLabel : `FSK ${movie.fsk}`];
        } else if (groupBy === 'genre') {
            groupKeys = movie.genres.length > 0 ? movie.genres : [noGenreLabel];
        } else if (groupBy === 'shelf') {
            groupKeys = [movie.shelfCategory || noShelfLabel];
        } else if (groupBy === 'trigger') {
            const consolidated = typeof getConsolidatedTriggers === 'function' ? getConsolidatedTriggers(movie) : [];
            if (consolidated.length > 0) {
                groupKeys = consolidated.map(g => g.parent);
            } else {
                groupKeys = [noTriggerLabel];
            }
        }

        for (const groupKey of groupKeys) {
            if (!groups[groupKey]) groups[groupKey] = [];
            groups[groupKey].push(movie);
        }
    }

    let html = '';
    for (const [groupKey, groupMovies] of Object.entries(groups)) {
        html += `<tr class="group-row"><td colspan="11">${escapeHtml(groupKey)} (${groupMovies.length})</td></tr>`;

        for (let j = 0; j < groupMovies.length; j++) {
            const movie = groupMovies[j];
            const mainIndex = movies.indexOf(movie);
            html += renderMovieRow(movie, mainIndex >= 0 ? mainIndex : j);
        }
    }

    tbody.innerHTML = html;
    updateBulkSelectionUI();
    if (typeof applyRolePermissionsUI === 'function') applyRolePermissionsUI();
}

function renderMovieRow(movie, index) {
    const isSelected = selectedMovies.has(movie);
    const posterHtml = movie.posterUrl
        ? `<img src="${escapeHtml(movie.posterUrl)}" alt="${escapeHtml(movie.title)}" loading="lazy">`
        : '<div class="no-poster">🎬</div>';

    let fskClass, fskText;
    if (movie.fsk === 'unknown') {
        fskClass = '';
        fskText = typeof t === 'function' ? t('fsk_unknown_review', 'Unbekannt / Prüfung') : 'Unbekannt / Prüfung';
    } else {
        fskClass = `fsk-${movie.fsk}`;
        fskText = `FSK ${movie.fsk}`;
    }

    const genresHtml = (movie.genres || []).map(g =>
        `<span class="genre-tag">${escapeHtml(toSwissGerman(g))}</span>`
    ).join('');

    const ratingHtml = movie.voteAverage > 0
        ? `<div class="rating"><span class="rating-star">★</span> ${(movie.voteAverage * 10).toFixed(0)}/100</div>`
        : '<span>-</span>';

    const shelfHtml = movie.shelfCategory
        ? `<span class="shelf-badge">${escapeHtml(toSwissGerman(movie.shelfCategory))}</span>`
        : '<span>-</span>';

    const historyText = (movie._lastEditedBy || movie._lastEditedAt)
        ? (() => {
            const actionLabel = movie._lastAction === 'added'
                ? (typeof t === 'function' ? t('history_added', 'Hinzugefügt') : 'Hinzugefügt')
                : (typeof t === 'function' ? t('history_edited', 'Bearbeitet') : 'Bearbeitet');
            const who = movie._lastEditedBy ? `${escapeHtml(movie._lastEditedBy)}` : '';
            const when = movie._lastEditedAt
                ? new Date(movie._lastEditedAt).toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: '2-digit' })
                : '';
            const parts = [who, when].filter(Boolean).join(' · ');
            const titleAttr = typeof t === 'function'
                ? t('history_title_attr', '{action} am {date}', { action: actionLabel, date: when })
                : `${actionLabel} am ${when}`;
            return parts ? `<div class="history-meta" title="${escapeHtml(titleAttr)}">${escapeHtml(actionLabel)}: ${parts}</div>` : '';
        })()
        : '';

    const selectAria = typeof t === 'function'
        ? t('row_select_aria', '{title} auswählen', { title: movie.title })
        : `${movie.title} auswählen`;
    const editTitle = typeof t === 'function' ? t('action_edit', 'Bearbeiten') : 'Bearbeiten';
    const deleteTitle = typeof t === 'function' ? t('action_delete', 'Löschen') : 'Löschen';

    const titleClickHint = typeof t === 'function'
        ? t('movie_title_click_hint', 'Klicken für Filmbeschreibung')
        : 'Klicken für Filmbeschreibung';

    return `
        <tr data-id="${movie.id || ''}" data-index="${index}" class="${isSelected ? 'row-selected' : ''}">
            <td class="select-col">
                <input type="checkbox" class="row-select-cb" data-index="${index}" ${isSelected ? 'checked' : ''} onchange="toggleMovieSelection(${index}, this.checked)" aria-label="${escapeHtml(selectAria)}">
            </td>
            <td class="poster-cell">${posterHtml}</td>
            <td class="title-cell"><button type="button" class="movie-title-btn" onclick="openMovieDescriptionDialog(${index})" title="${escapeHtml(titleClickHint)}"><b>${escapeHtml(movie.title)}</b>${movie.year ? ` (${movie.year})` : ''}</button>${historyText}</td>
            <td>${movie.year || '-'}</td>
            <td><span class="fsk-badge ${fskClass}">${escapeHtml(fskText)}</span></td>
            <td>${genresHtml || '<span>-</span>'}</td>
            <td>${escapeHtml(movie.director) || '-'}</td>
            <td>${ratingHtml}</td>
            <td>${shelfHtml}</td>
            <td class="trigger-cell">${renderTriggerCell(movie, index)}</td>
            <td class="action-btns">
                <button onclick="editMovie(${index})" class="btn btn-small btn-outline" title="${escapeHtml(editTitle)}">✏️</button>
                <button onclick="deleteMovie(${index})" class="btn btn-small btn-danger" title="${escapeHtml(deleteTitle)}">🗑️</button>
            </td>
        </tr>
    `;
}

function stampMovieEditor(movie, action) {
    if (!movie || typeof movie !== 'object') return;
    movie._lastEditedAt = Date.now();
    movie._lastAction = action === 'added' ? 'added' : 'edited';
    if (typeof syncState !== 'undefined' && syncState && syncState.user && syncState.user.displayName) {
        movie._lastEditedBy = String(syncState.user.displayName).trim();
    }
}

function editMovie(index) {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    const movie = movies[index];
    if (!movie) return;

    editingMovieIndex = index;

    document.getElementById('edit-title').value = movie.title || '';
    document.getElementById('edit-year').value = movie.year || '';
    document.getElementById('edit-fsk').value = (movie.fsk == null || movie.fsk === 'unknown') ? '' : String(movie.fsk);
    document.getElementById('edit-genres').value = (movie.genres || []).join(', ');
    document.getElementById('edit-director').value = movie.director || '';
    document.getElementById('edit-note').value = movie.note || '';

    editDtddDraft = {
        triggers: (movie.dtddTriggers || []).map(t => ({ ...t })),
        mediaId: movie.dtddMediaId || null,
        url: movie.dtddUrl || null,
        searchUrl: movie.dtddSearchUrl || buildDtddSearchUrl(movie.originalTitle || movie.title),
        reason: movie.dtddStatus,
        fetchedAt: movie.dtddFetchedAt
    };
    document.getElementById('edit-dtdd-url').value = movie.dtddUrl || '';
    document.getElementById('edit-custom-triggers').value = (movie.customTriggers || []).join(', ');
    document.getElementById('edit-triggers-checked').checked = !!movie.triggersChecked;
    renderEditTriggerList();

    const shelfSelect = document.getElementById('edit-shelf');
    shelfSelect.innerHTML = '<option value="">Nicht zugeordnet</option>';
    for (const cat of getShelfCategories()) {
        const option = document.createElement('option');
        option.value = cat;
        option.textContent = cat;
        if (movie.shelfCategory === cat) {
            option.selected = true;
        }
        shelfSelect.appendChild(option);
    }

    const historyMetaEl = document.getElementById('edit-history-meta');
    if (historyMetaEl) {
        if (movie._lastEditedBy || movie._lastEditedAt) {
            const actionLabel = movie._lastAction === 'added' ? 'Hinzugefügt' : 'Zuletzt bearbeitet';
            const who = movie._lastEditedBy ? `von ${movie._lastEditedBy}` : '';
            const when = movie._lastEditedAt
                ? `am ${new Date(movie._lastEditedAt).toLocaleString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                : '';
            historyMetaEl.textContent = [actionLabel, who, when].filter(Boolean).join(' ');
            historyMetaEl.style.display = 'block';
        } else {
            historyMetaEl.textContent = '';
            historyMetaEl.style.display = 'none';
        }
    }

    const editDialog = document.getElementById('edit-dialog');
    editDialog.showModal();
    editDialog.scrollTop = 0;
    editDialog.focus({ preventScroll: true });
}

function handleEditSubmit(event) {
    event.preventDefault();
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;

    if (editingMovieIndex < 0 || !movies[editingMovieIndex]) return;

    const movie = movies[editingMovieIndex];
    const previousSyncKey = movie._syncKey || (typeof computeMovieSyncKey === 'function' ? computeMovieSyncKey(movie) : '');
    movie.title = document.getElementById('edit-title').value.trim();

    const year = parseInt(document.getElementById('edit-year').value, 10);
    movie.year = isNaN(year) ? null : year;

    const fskValue = document.getElementById('edit-fsk').value;
    movie.fsk = fskValue === '' ? 'unknown' : parseInt(fskValue, 10);

    const genresText = document.getElementById('edit-genres').value.trim();
    movie.genres = genresText
        ? genresText.split(',').map(g => toSwissGerman(g.trim())).filter(g => g)
        : [];

    movie.director = document.getElementById('edit-director').value.trim();
    movie.note = document.getElementById('edit-note').value.trim();

    if (editDtddDraft) {
        document.querySelectorAll('#edit-trigger-list input[type="checkbox"]').forEach(cb => {
            const t = editDtddDraft.triggers[parseInt(cb.dataset.idx, 10)];
            if (t) t.enabled = cb.checked;
        });
        movie.dtddTriggers = editDtddDraft.triggers;
        movie.dtddMediaId = editDtddDraft.mediaId;
        movie.dtddUrl = editDtddDraft.url;
        movie.dtddSearchUrl = editDtddDraft.searchUrl;
        movie.dtddStatus = editDtddDraft.reason;
        movie.dtddFetchedAt = editDtddDraft.fetchedAt;
    }
    movie.customTriggers = document.getElementById('edit-custom-triggers').value
        .split(',').map(t => toSwissGerman(t.trim())).filter(t => t);
    movie.triggersChecked = document.getElementById('edit-triggers-checked').checked;

    const shelfValue = document.getElementById('edit-shelf').value;
    movie.shelfCategory = shelfValue || null;
    stampMovieEditor(movie, 'edited');
    delete movie._syncKey;

    saveMovies(movies);
    if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted([movie], previousSyncKey);
    applyFilters();
    showToast('Film aktualisiert.');

    editingMovieIndex = -1;
    editDtddDraft = null;
    document.getElementById('edit-dialog').close();
}

function deleteMovie(index) {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    const removed = movies[index];
    if (!removed) return;

    movies.splice(index, 1);
    selectedMovies.delete(removed);
    saveMovies(movies);
    if (typeof syncOnMovieDeleted === 'function') syncOnMovieDeleted(removed);
    applyFilters();

    showToast(`"${removed.title}" gelöscht.`, {
        label: 'Rückgängig',
        durationMs: 10000,
        onClick: () => {
            if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
            const insertAt = Math.min(Math.max(0, index), movies.length);
            movies.splice(insertAt, 0, removed);
            saveMovies(movies);
            if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted([removed]);
            applyFilters();
            showToast(`"${removed.title}" wiederhergestellt.`);
        }
    });
}

async function refetchMissingImpl() {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    const missing = movies.filter(m => m.fsk === 'unknown' || !m.year);

    if (missing.length === 0) {
        showToast('Alle Filme haben vollständige Informationen.');
        return;
    }

    try {
        showToast(`Suche fehlende Infos für ${missing.length} Filme...`);

        const updated = await fetchMovies(
            missing.map(m => m.title),
            (current, total) => updateProgress(current / total)
        );

        hideProgress();

        const syncedUpdates = [];
        for (let i = 0; i < movies.length; i++) {
            if (missing.some(m => m.id === movies[i].id)) {
                const index = missing.findIndex(m => m.id === movies[i].id);
                if (index >= 0 && updated[index]) {
                    movies[i] = { ...movies[i], ...updated[index] };
                    syncedUpdates.push(movies[i]);
                }
            }
        }

        saveMovies(movies);
        if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted(syncedUpdates);
        applyFilters();
        showToast('Fehlende Infos aktualisiert.');
    } catch (error) {
        hideProgress();
        showToast(`Fehler: ${error.message}`);
    }
}

function removeDuplicates() {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    if (movies.length === 0) return;

    const prevSnapshot = movies.slice();
    const seen = new Set();
    let duplicatesFound = 0;
    const removedDups = [];

    const uniqueMovies = movies.filter(movie => {
        const key = `${(movie.title || '').toLowerCase()}|${movie.year || ''}`;
        if (seen.has(key)) {
            duplicatesFound++;
            removedDups.push(movie);
            return false;
        }
        seen.add(key);
        return true;
    });

    if (duplicatesFound === 0) {
        showToast('Keine Duplikate gefunden.');
        return;
    }

    for (const dup of removedDups) selectedMovies.delete(dup);
    movies = uniqueMovies;
    saveMovies(movies);
    if (typeof syncOnCollectionReplaced === 'function' && typeof computeMovieSyncKey === 'function') {
        const keptKeys = new Set(uniqueMovies.map(m => computeMovieSyncKey(m)));
        const orphaned = removedDups.filter(m => !keptKeys.has(computeMovieSyncKey(m)));
        syncOnCollectionReplaced(orphaned, []);
    }
    applyFilters();

    showToast(`${duplicatesFound} Duplikat(e) entfernt.`, {
        label: 'Rückgängig',
        durationMs: 10000,
        onClick: () => {
            if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
            movies = prevSnapshot.slice();
            saveMovies(movies);
            if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted(removedDups);
            applyFilters();
            showToast('Entfernte Duplikate wiederhergestellt.');
        }
    });
}

function clearAll() {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    if (movies.length === 0) return;

    if (!confirm(`Möchtest du wirklich alle ${movies.length} Filme löschen?`)) return;

    const prev = movies.slice();
    movies = [];
    selectedMovies.clear();
    saveMovies(movies);
    if (typeof syncOnCollectionReplaced === 'function') syncOnCollectionReplaced(prev, []);
    applyFilters();

    showToast('Alle Filme gelöscht.', {
        label: 'Rückgängig',
        durationMs: 10000,
        onClick: () => {
            if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
            movies = prev.slice();
            saveMovies(movies);
            if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted(movies);
            applyFilters();
            showToast(`${movies.length} Filme wiederhergestellt.`);
        }
    });
}

// ===================================================================
// Zufallsfilm ("Pick a Movie" Randomizer)
// ===================================================================

function pickRandomMovie() {
    if (!Array.isArray(filteredMovies) || filteredMovies.length === 0) {
        showToast('Keine Filme in der aktuellen Auswahl gefunden.');
        return;
    }

    let pool = filteredMovies;
    if (filteredMovies.length > 1 && currentRandomMovie) {
        const withoutCurrent = filteredMovies.filter(m => m !== currentRandomMovie);
        if (withoutCurrent.length > 0) pool = withoutCurrent;
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    currentRandomMovie = chosen;
    renderRandomMovieDialog(chosen);

    const dialog = document.getElementById('random-movie-dialog');
    if (dialog) dialog.showModal();
}

function rerollRandomMovie() {
    pickRandomMovie();
}

function renderRandomMovieDialog(movie) {
    const container = document.getElementById('random-movie-content');
    if (!container || !movie) return;

    const posterHtml = movie.posterUrl
        ? `<img src="${escapeHtml(movie.posterUrl)}" alt="${escapeHtml(movie.title)}" class="random-movie-poster">`
        : '<div class="random-movie-poster random-movie-poster-empty">🎬</div>';

    let fskClass = '';
    let fskText = 'FSK unbekannt';
    if (movie.fsk !== 'unknown' && movie.fsk != null && movie.fsk !== '') {
        fskClass = `fsk-${movie.fsk}`;
        fskText = `FSK ${movie.fsk}`;
    }

    const shelfHtml = movie.shelfCategory
        ? `<span class="shelf-badge">📁 ${escapeHtml(toSwissGerman(movie.shelfCategory))}</span>`
        : '<span class="hint">Kein Regal-Fach</span>';

    const genresHtml = (movie.genres || []).map(g =>
        `<span class="genre-tag">${escapeHtml(toSwissGerman(g))}</span>`
    ).join('');

    const consolidated = typeof getConsolidatedTriggers === 'function' ? getConsolidatedTriggers(movie) : [];
    const customTriggers = movie.customTriggers || [];
    let triggersHtml = '';
    if (consolidated.length === 0 && customTriggers.length === 0) {
        const statusText = movie.dtddStatus === 'ok'
            ? (typeof t === 'function' ? t('trigger_none_confirmed', 'Keine bestätigten Trigger') : 'Keine bestätigten Triggerwarnungen auf DoesTheDogDie.')
            : (getDtddStatusText(movie.dtddStatus) || (typeof t === 'function' ? t('trigger_not_fetched', 'Noch nicht abgerufen') : 'Keine Triggerwarnungen erfasst.'));
        triggersHtml = `<span class="hint">${escapeHtml(statusText)}</span>`;
    } else {
        triggersHtml = `<div class="trigger-badges">${
            consolidated.map(g => `<span class="trigger-badge" title="${escapeHtml(consolidatedTooltip(g))}">⚠ ${escapeHtml(g.parent)}${g.items.length > 1 ? ` (${g.items.length})` : ''}</span>`).join('')
        }${
            customTriggers.map(ct => `<span class="trigger-badge custom">📝 ${escapeHtml(toSwissGerman(ct))}</span>`).join('')
        }</div>`;
    }

    const subtitleParts = [];
    if (movie.originalTitle && movie.originalTitle !== movie.title) subtitleParts.push(movie.originalTitle);
    if (movie.director) subtitleParts.push(`Regie: ${movie.director}`);
    if (movie.runtime) subtitleParts.push(`${movie.runtime} Min.`);

    container.innerHTML = `
        <div class="random-movie-card">
            ${posterHtml}
            <div class="random-movie-info">
                <div class="random-movie-title">${escapeHtml(movie.title)}${movie.year ? ` (${movie.year})` : ''}</div>
                ${subtitleParts.length ? `<div class="random-movie-subtitle">${escapeHtml(toSwissGerman(subtitleParts.join(' · ')))}</div>` : ''}
                <div class="random-movie-badges">
                    <span class="fsk-badge ${fskClass}">${escapeHtml(fskText)}</span>
                    ${shelfHtml}
                    ${genresHtml}
                </div>
                ${movie.note ? `<div class="random-movie-meta"><b>Notiz:</b> ${escapeHtml(toSwissGerman(movie.note))}</div>` : ''}
                <div class="random-movie-triggers">
                    <div class="random-movie-triggers-label">Triggerwarnungen (Auswahl aus ${filteredMovies.length} passenden Filmen):</div>
                    ${triggersHtml}
                </div>
            </div>
        </div>
    `;

    const editBtn = document.getElementById('random-movie-edit-btn');
    if (editBtn) {
        editBtn.disabled = typeof isSyncReadOnly === 'function' && isSyncReadOnly();
    }
}

function editRandomMovie() {
    if (!currentRandomMovie) return;
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    const idx = movies.indexOf(currentRandomMovie);
    const dialog = document.getElementById('random-movie-dialog');
    if (dialog) dialog.close();
    if (idx >= 0) editMovie(idx);
}

// ===================================================================
// Filmbeschreibung (Klick auf Filmtitel, de-CH / en)
// ===================================================================

function renderMovieDescriptionDialog(movie, state = {}) {
    const container = document.getElementById('movie-desc-content');
    if (!container || !movie) return;

    const lang = typeof getAppLanguage === 'function' ? getAppLanguage() : 'de-CH';
    const posterHtml = movie.posterUrl
        ? `<img src="${escapeHtml(movie.posterUrl)}" alt="${escapeHtml(movie.title)}" class="random-movie-poster">`
        : '<div class="random-movie-poster random-movie-poster-empty">🎬</div>';

    let fskClass = '';
    let fskText = typeof t === 'function' ? t('movie_desc_fsk_unknown', 'FSK unbekannt') : 'FSK unbekannt';
    if (movie.fsk !== 'unknown' && movie.fsk != null && movie.fsk !== '') {
        fskClass = `fsk-${movie.fsk}`;
        fskText = `FSK ${movie.fsk}`;
    }

    const shelfNoneLabel = typeof t === 'function' ? t('movie_desc_shelf_none', 'Kein Regal-Fach') : 'Kein Regal-Fach';
    const shelfHtml = movie.shelfCategory
        ? `<span class="shelf-badge">📁 ${escapeHtml(toSwissGerman(movie.shelfCategory))}</span>`
        : `<span class="hint">${escapeHtml(shelfNoneLabel)}</span>`;

    const genresHtml = (movie.genres || []).map(g =>
        `<span class="genre-tag">${escapeHtml(toSwissGerman(g))}</span>`
    ).join('');

    const subtitleParts = [];
    if (movie.originalTitle && movie.originalTitle !== movie.title) subtitleParts.push(movie.originalTitle);
    if (movie.director) {
        const dirText = typeof t === 'function'
            ? t('movie_desc_director_prefix', 'Regie: {director}', { director: movie.director })
            : `Regie: ${movie.director}`;
        subtitleParts.push(dirText);
    }
    if (movie.runtime) {
        const rtText = typeof t === 'function'
            ? t('movie_desc_runtime_suffix', '{min} Min.', { min: movie.runtime })
            : `${movie.runtime} Min.`;
        subtitleParts.push(rtText);
    }
    if (movie.voteAverage > 0) {
        subtitleParts.push(`★ ${(movie.voteAverage * 10).toFixed(0)}/100`);
    }

    const overviewHeading = typeof t === 'function'
        ? t('movie_desc_overview_heading', 'Beschreibung / Handlung')
        : 'Beschreibung / Handlung';

    let sourceBadge = '';
    if (state.source === 'tmdb') {
        sourceBadge = typeof t === 'function' ? t('movie_desc_source_tmdb', 'Quelle: TMDB') : 'Quelle: TMDB';
    } else if (state.source === 'wikipedia') {
        sourceBadge = typeof t === 'function' ? t('movie_desc_source_wiki', 'Quelle: Wikipedia') : 'Quelle: Wikipedia';
    }

    let fallbackBanner = '';
    if (state.fallbackFromLang === 'de-CH') {
        const note = typeof t === 'function'
            ? t('movie_desc_fallback_en', 'Hinweis: Auf TMDB ist aktuell keine deutsche Beschreibung hinterlegt – englische Beschreibung wird angezeigt.')
            : 'Hinweis: Auf TMDB ist aktuell keine deutsche Beschreibung hinterlegt – englische Beschreibung wird angezeigt.';
        fallbackBanner = `<div class="movie-desc-fallback-note">${escapeHtml(note)}</div>`;
    } else if (state.fallbackFromLang === 'en') {
        const note = typeof t === 'function'
            ? t('movie_desc_fallback_de', 'Note: No English overview is available on TMDB yet – showing the German overview.')
            : 'Note: No English overview is available on TMDB yet – showing the German overview.';
        fallbackBanner = `<div class="movie-desc-fallback-note">${escapeHtml(note)}</div>`;
    }

    let descriptionBody = '';
    if (state.loading) {
        const loadingText = typeof t === 'function' ? t('movie_desc_loading', 'Filmbeschreibung wird geladen…') : 'Filmbeschreibung wird geladen…';
        descriptionBody = `<div class="movie-desc-loading">${escapeHtml(loadingText)}</div>`;
    } else if (state.text && String(state.text).trim()) {
        const cleanText = lang === 'de-CH' && state.langUsed !== 'en'
            ? toSwissGerman(String(state.text).trim())
            : String(state.text).trim();
        descriptionBody = `<div class="movie-desc-text">${escapeHtml(cleanText)}</div>`;
    } else {
        const emptyText = typeof t === 'function'
            ? t('movie_desc_empty', 'Keine Filmbeschreibung in der gewählten Sprache verfügbar.')
            : 'Keine Filmbeschreibung in der gewählten Sprache verfügbar.';
        descriptionBody = `<div class="movie-desc-empty">${escapeHtml(emptyText)}</div>`;
    }

    const triggersLabel = typeof t === 'function' ? t('movie_desc_triggers_label', 'Triggerwarnungen') : 'Triggerwarnungen';
    const consolidated = typeof getConsolidatedTriggers === 'function' ? getConsolidatedTriggers(movie) : [];
    const customTriggers = movie.customTriggers || [];
    let triggersHtml = '';
    if (consolidated.length > 0 || customTriggers.length > 0) {
        triggersHtml = `
            <div class="random-movie-triggers">
                <div class="random-movie-triggers-label">${escapeHtml(triggersLabel)}:</div>
                <div class="trigger-badges">${
                    consolidated.map(g => `<span class="trigger-badge" title="${escapeHtml(consolidatedTooltip(g))}">⚠ ${escapeHtml(g.parent)}${g.items.length > 1 ? ` (${g.items.length})` : ''}</span>`).join('')
                }${
                    customTriggers.map(ct => `<span class="trigger-badge custom">📝 ${escapeHtml(toSwissGerman(ct))}</span>`).join('')
                }</div>
            </div>
        `;
    }

    container.innerHTML = `
        <div class="random-movie-card">
            ${posterHtml}
            <div class="random-movie-info">
                <div class="random-movie-title">${escapeHtml(movie.title)}${movie.year ? ` (${movie.year})` : ''}</div>
                ${subtitleParts.length ? `<div class="random-movie-subtitle">${escapeHtml(lang === 'de-CH' ? toSwissGerman(subtitleParts.join(' · ')) : subtitleParts.join(' · '))}</div>` : ''}
                <div class="random-movie-badges">
                    <span class="fsk-badge ${fskClass}">${escapeHtml(fskText)}</span>
                    ${shelfHtml}
                    ${genresHtml}
                </div>
                <div class="movie-desc-section">
                    <div class="movie-desc-heading">
                        <span>${escapeHtml(overviewHeading)}</span>
                        ${sourceBadge ? `<span class="movie-desc-source">${escapeHtml(sourceBadge)}</span>` : ''}
                    </div>
                    ${fallbackBanner}
                    ${descriptionBody}
                </div>
                ${triggersHtml}
            </div>
        </div>
    `;

    const editBtn = document.getElementById('movie-desc-edit-btn');
    if (editBtn) {
        editBtn.disabled = typeof isSyncReadOnly === 'function' && isSyncReadOnly();
    }
    const reloadBtn = document.getElementById('movie-desc-reload-btn');
    if (reloadBtn) {
        reloadBtn.disabled = !!state.loading;
    }
}

async function openMovieDescriptionDialog(index, options = {}) {
    const movie = movies[index];
    if (!movie) return;

    currentDescriptionMovie = movie;
    const requestSeq = ++descriptionDialogRequestSeq;
    const lang = typeof getAppLanguage === 'function' ? getAppLanguage() : 'de-CH';
    const cacheProp = lang === 'en' ? 'overviewEn' : 'overviewDe';
    const cachedText = (!options.forceRefresh && typeof movie[cacheProp] === 'string') ? movie[cacheProp].trim() : '';

    const dialog = document.getElementById('movie-description-dialog');
    renderMovieDescriptionDialog(movie, cachedText
        ? { loading: false, text: cachedText, langUsed: lang, fallbackFromLang: null, source: 'tmdb' }
        : { loading: true });

    if (dialog && !dialog.classList.contains('open') && typeof dialog.showModal === 'function') {
        dialog.showModal();
    }

    if (cachedText) return;

    try {
        const result = await fetchMovieDescription(movie, lang, options);
        if (result && result.text) {
            const targetProp = result.langUsed === 'en' ? 'overviewEn' : 'overviewDe';
            if (result.source === 'tmdb' || !movie[targetProp]) {
                movie[targetProp] = result.text;
            }
            if (result.tmdbId && !movie.id && !(typeof isSyncReadOnly === 'function' && isSyncReadOnly())) {
                movie.id = result.tmdbId;
            }
            if (!(typeof isSyncReadOnly === 'function' && isSyncReadOnly())) {
                saveMovies(movies);
            }
        }

        if (requestSeq !== descriptionDialogRequestSeq || currentDescriptionMovie !== movie) return;
        renderMovieDescriptionDialog(movie, {
            loading: false,
            text: result ? result.text : '',
            langUsed: result ? result.langUsed : lang,
            fallbackFromLang: result ? result.fallbackFromLang : null,
            source: result ? result.source : 'none'
        });
    } catch (e) {
        if (requestSeq !== descriptionDialogRequestSeq || currentDescriptionMovie !== movie) return;
        renderMovieDescriptionDialog(movie, { loading: false, text: '', langUsed: lang, source: 'none' });
    }
}

function reloadCurrentMovieDescription() {
    if (!currentDescriptionMovie) return;
    const idx = movies.indexOf(currentDescriptionMovie);
    if (idx >= 0) {
        openMovieDescriptionDialog(idx, { forceRefresh: true });
    }
}

function editDescriptionMovie() {
    if (!currentDescriptionMovie) return;
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    const idx = movies.indexOf(currentDescriptionMovie);
    const dialog = document.getElementById('movie-description-dialog');
    if (dialog) dialog.close();
    if (idx >= 0) editMovie(idx);
}

function refreshOpenMovieDescriptionDialog() {
    const dialog = document.getElementById('movie-description-dialog');
    if (!dialog || !dialog.classList.contains('open') || !currentDescriptionMovie) return;
    const idx = movies.indexOf(currentDescriptionMovie);
    if (idx >= 0) {
        openMovieDescriptionDialog(idx);
    }
}

// ===================================================================
// Multi-Select & Stapelbearbeitung (Bulk Edit)
// ===================================================================

function pruneMovieSelection() {
    const valid = new Set(movies);
    for (const m of Array.from(selectedMovies)) {
        if (!valid.has(m)) selectedMovies.delete(m);
    }
}

function toggleMovieSelection(index, checked) {
    const movie = movies[index];
    if (!movie) return;
    if (checked) {
        selectedMovies.add(movie);
    } else {
        selectedMovies.delete(movie);
    }
    const row = document.querySelector(`#movie-tbody tr[data-index="${index}"]`);
    if (row) row.classList.toggle('row-selected', !!checked);
    updateBulkSelectionUI();
}

function toggleSelectAllVisible(checked) {
    for (const movie of filteredMovies) {
        if (checked) {
            selectedMovies.add(movie);
        } else {
            selectedMovies.delete(movie);
        }
    }
    document.querySelectorAll('#movie-tbody .row-select-cb').forEach(cb => {
        const idx = parseInt(cb.dataset.index, 10);
        const m = movies[idx];
        const isSel = !!(m && selectedMovies.has(m));
        cb.checked = isSel;
        const row = cb.closest('tr');
        if (row) row.classList.toggle('row-selected', isSel);
    });
    updateBulkSelectionUI();
}

function clearMovieSelection() {
    selectedMovies.clear();
    document.querySelectorAll('#movie-tbody .row-select-cb').forEach(cb => {
        cb.checked = false;
        const row = cb.closest('tr');
        if (row) row.classList.remove('row-selected');
    });
    updateBulkSelectionUI();
}

function openPrintForSelection() {
    pruneMovieSelection();
    if (selectedMovies.size === 0) {
        showToast('Bitte zuerst mindestens einen Film auswählen.');
        return;
    }
    if (typeof openExportDialog === 'function') {
        openExportDialog('pdf', 'selected');
    }
}

function populateBulkShelfSelect() {
    const select = document.getElementById('bulk-shelf-select');
    if (!select) return;
    const prevValue = select.value || '__unchanged__';
    const unchangedLabel = typeof t === 'function' ? t('bulk_unchanged', 'Unverändert') : 'Unverändert';
    const noneShelfLabel = typeof t === 'function' ? t('filter_shelf_none', 'Nicht zugeordnet') : 'Nicht zugeordnet';
    const customShelfLabel = typeof t === 'function' ? t('bulk_shelf_custom_option', '+ Eigenes Fach eingeben...') : '+ Eigenes Fach eingeben...';
    select.innerHTML = `<option value="__unchanged__">${escapeHtml(unchangedLabel)}</option><option value="__clear__">${escapeHtml(noneShelfLabel)}</option>`;
    for (const cat of getShelfCategories()) {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = toSwissGerman(cat);
        select.appendChild(opt);
    }
    const customOpt = document.createElement('option');
    customOpt.value = '__custom__';
    customOpt.textContent = customShelfLabel;
    select.appendChild(customOpt);

    if (Array.from(select.options).some(opt => opt.value === prevValue)) {
        select.value = prevValue;
    }
}

function onBulkShelfSelectChange() {
    const select = document.getElementById('bulk-shelf-select');
    const customInput = document.getElementById('bulk-shelf-custom');
    if (!select || !customInput) return;
    customInput.style.display = select.value === '__custom__' ? '' : 'none';
    if (select.value === '__custom__') customInput.focus();
}

function onBulkNoteModeChange() {
    const mode = document.getElementById('bulk-note-mode');
    const input = document.getElementById('bulk-note-input');
    if (!mode || !input) return;
    input.style.display = mode.value === '__unchanged__' ? 'none' : '';
    if (mode.value !== '__unchanged__') input.focus();
}

function updateBulkSelectionUI() {
    pruneMovieSelection();
    const selectAllCb = document.getElementById('select-all-visible');
    if (selectAllCb) {
        const visibleCount = filteredMovies.length;
        const selectedVisibleCount = filteredMovies.filter(m => selectedMovies.has(m)).length;
        selectAllCb.checked = visibleCount > 0 && selectedVisibleCount === visibleCount;
        selectAllCb.indeterminate = selectedVisibleCount > 0 && selectedVisibleCount < visibleCount;
    }

    const bar = document.getElementById('bulk-action-bar');
    const countEl = document.getElementById('bulk-selected-count');
    if (countEl) {
        const suffix = typeof t === 'function' ? t('bulk_selected_suffix', 'ausgewählt') : 'ausgewählt';
        countEl.innerHTML = `<b>${selectedMovies.size}</b> <span data-i18n="bulk_selected_suffix">${suffix}</span>`;
    }
    if (bar) {
        bar.style.display = selectedMovies.size > 0 ? 'flex' : 'none';
    }
}

function applyBulkEdits() {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    pruneMovieSelection();
    const targets = Array.from(selectedMovies);
    if (targets.length === 0) {
        showToast('Keine Filme ausgewählt.');
        return;
    }

    const shelfVal = document.getElementById('bulk-shelf-select')?.value || '__unchanged__';
    const customShelfRaw = document.getElementById('bulk-shelf-custom')?.value || '';
    const fskVal = document.getElementById('bulk-fsk-select')?.value || '__unchanged__';
    const noteMode = document.getElementById('bulk-note-mode')?.value || '__unchanged__';
    const noteRaw = toSwissGerman((document.getElementById('bulk-note-input')?.value || '').trim());

    let resolvedShelf;
    let changeShelf = false;
    if (shelfVal === '__clear__') {
        changeShelf = true;
        resolvedShelf = null;
    } else if (shelfVal === '__custom__') {
        const trimmed = toSwissGerman(customShelfRaw.trim());
        if (!trimmed) {
            showToast('Bitte einen Namen für das eigene Regal-Fach eingeben.');
            return;
        }
        changeShelf = true;
        resolvedShelf = trimmed;
        const existingCats = getShelfCategories();
        if (!existingCats.some(c => c.toLowerCase() === trimmed.toLowerCase())) {
            existingCats.push(trimmed);
            setShelfCategories(existingCats);
        }
    } else if (shelfVal !== '__unchanged__') {
        changeShelf = true;
        resolvedShelf = shelfVal;
    }

    const changeFsk = fskVal !== '__unchanged__';
    const resolvedFsk = fskVal === 'unknown' ? 'unknown' : parseInt(fskVal, 10);

    const changeNote = noteMode !== '__unchanged__';
    if (noteMode === 'append' && !noteRaw) {
        showToast('Bitte einen Notiztext zum Anhängen eingeben.');
        return;
    }

    if (!changeShelf && !changeFsk && !changeNote) {
        showToast('Bitte mindestens eine Änderung auswählen.');
        return;
    }

    for (const movie of targets) {
        if (changeShelf) {
            movie.shelfCategory = resolvedShelf;
        }
        if (changeFsk) {
            movie.fsk = resolvedFsk;
        }
        if (changeNote) {
            if (noteMode === 'replace') {
                movie.note = noteRaw;
            } else if (noteMode === 'append') {
                movie.note = movie.note && movie.note.trim()
                    ? `${movie.note.trim()} | ${noteRaw}`
                    : noteRaw;
            }
        }
        delete movie._syncKey;
    }

    saveMovies(movies);
    if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted(targets);
    renderShelfCategories();
    clearMovieSelection();

    const shelfSel = document.getElementById('bulk-shelf-select');
    const customShelfInput = document.getElementById('bulk-shelf-custom');
    const fskSel = document.getElementById('bulk-fsk-select');
    const noteSel = document.getElementById('bulk-note-mode');
    const noteInput = document.getElementById('bulk-note-input');
    if (shelfSel) shelfSel.value = '__unchanged__';
    if (customShelfInput) { customShelfInput.value = ''; customShelfInput.style.display = 'none'; }
    if (fskSel) fskSel.value = '__unchanged__';
    if (noteSel) noteSel.value = '__unchanged__';
    if (noteInput) { noteInput.value = ''; noteInput.style.display = 'none'; }

    applyFilters();
    showToast(`${targets.length} Film(e) aktualisiert.`);
}

async function bulkReloadTriggers() {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    pruneMovieSelection();
    const targets = Array.from(selectedMovies);
    if (targets.length === 0) {
        showToast('Keine Filme ausgewählt.');
        return;
    }

    const dtddBtn = document.getElementById('btn-bulk-dtdd');
    const applyBtn = document.getElementById('btn-bulk-apply');
    if (dtddBtn) dtddBtn.disabled = true;
    if (applyBtn) applyBtn.disabled = true;

    let loaded = 0;
    const updatedList = [];

    try {
        for (let i = 0; i < targets.length; i++) {
            const movie = targets[i];
            updateProgress((i + 1) / targets.length);
            const result = await fetchDtddTriggers(movie);
            if ((i === 0 && ['no_api_key', 'invalid_api_key', 'proxy_unavailable'].includes(result.reason))
                || result.reason === 'monthly_limit' || result.reason === 'rate_limited') {
                applyDtddResult(movie, result);
                updatedList.push(movie);
                saveMovies(movies);
                if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted(updatedList);
                applyFilters();
                showToast(`${getDtddStatusText(result.reason)} – Abbruch.`);
                return;
            }
            applyDtddResult(movie, result);
            updatedList.push(movie);
            if (result.found) loaded++;
            showToast(`Trigger ${i + 1}/${targets.length}: ${movie.title}`);
            if (i < targets.length - 1) {
                await new Promise(r => setTimeout(r, parseInt(settings.requestDelayMs, 10) || 300));
            }
        }
        saveMovies(movies);
        if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted(updatedList);
        applyFilters();
        showToast(`Trigger für ${loaded} von ${targets.length} ausgewählten Filmen geladen.`);
    } finally {
        hideProgress();
        if (dtddBtn) dtddBtn.disabled = false;
        if (applyBtn) applyBtn.disabled = false;
        if (typeof applyRolePermissionsUI === 'function') applyRolePermissionsUI();
    }
}

function getTriggerQuickStats(list = movies) {
    const src = Array.isArray(list) ? list : [];
    let withTriggers = 0;
    let missing = 0;
    let checkedClean = 0;
    let notFound = 0;

    for (const m of src) {
        if (!m) continue;
        const hasActive = (typeof getActiveTriggers === 'function' ? getActiveTriggers(m).length : 0) > 0
            || !!String(m.customTriggerNote || '').trim();
        if (hasActive) {
            withTriggers++;
        } else if (!m.dtddFetchedAt) {
            missing++;
        } else if (m.dtddStatus === 'not_found') {
            notFound++;
        } else {
            checkedClean++;
        }
    }

    return { total: src.length, withTriggers, missing, checkedClean, notFound };
}

function quickCheckTriggers() {
    const stats = getTriggerQuickStats(movies);
    if (stats.total === 0) {
        const msg = typeof t === 'function' ? t('quick_trigger_empty', 'Keine Filme vorhanden.') : 'Keine Filme vorhanden.';
        showToast(msg);
        return stats;
    }

    if (stats.missing === 0) {
        const msg = typeof t === 'function'
            ? t('quick_trigger_all_done', 'Trigger-Check: {withTriggers} von {total} Filmen mit Triggerwarnungen · 0 fehlen (alle geprüft).', stats)
            : `Trigger-Check: ${stats.withTriggers} von ${stats.total} Filmen mit Triggerwarnungen · 0 fehlen (alle geprüft).`;
        showToast(msg, { durationMs: 6000 });
        return stats;
    }

    const promptText = typeof t === 'function'
        ? t(
            'quick_trigger_summary_prompt',
            'Trigger-Check ({total} Filme):\n• Mit Triggerwarnungen: {withTriggers}\n• Geprüft ohne Trigger: {checkedClean}\n• Nicht auf DTDD gefunden: {notFound}\n• Noch nicht geprüft (fehlend): {missing}\n\nFehlende {missing} Filme jetzt auf DoesTheDogDie prüfen?',
            stats
        )
        : `Trigger-Check (${stats.total} Filme):\n• Mit Triggerwarnungen: ${stats.withTriggers}\n• Geprüft ohne Trigger: ${stats.checkedClean}\n• Nicht auf DTDD gefunden: ${stats.notFound}\n• Noch nicht geprüft (fehlend): ${stats.missing}\n\nFehlende ${stats.missing} Filme jetzt auf DoesTheDogDie prüfen?`;

    if (confirm(promptText)) {
        checkRemainingMovies();
    }
    return stats;
}

function updateStats() {
    const statsEl = document.getElementById('stats');
    if (!statsEl) return;
    if (movies.length === 0) {
        statsEl.innerHTML = '';
        return;
    }

    const unknownLabel = typeof t === 'function' ? t('stats_unknown', 'Unbekannt') : 'Unbekannt';
    const totalLabel = typeof t === 'function' ? t('stats_total_movies', 'Filme gesamt') : 'Filme gesamt';
    const withTriggersLabel = typeof t === 'function' ? t('stats_with_triggers', 'mit Triggerwarnungen') : 'mit Triggerwarnungen';
    const triggersMissingLabel = typeof t === 'function' ? t('stats_triggers_missing', 'Trigger fehlen') : 'Trigger fehlen';
    const fskCounts = {};
    for (const movie of movies) {
        const key = movie.fsk === 'unknown' ? unknownLabel : `FSK ${movie.fsk}`;
        fskCounts[key] = (fskCounts[key] || 0) + 1;
    }

    const triggerStats = getTriggerQuickStats(movies);
    let html = `<span><b>${movies.length}</b> ${escapeHtml(totalLabel)}</span>`;
    for (const [key, count] of Object.entries(fskCounts)) {
        html += `<span><b>${count}</b> ${escapeHtml(key)}</span>`;
    }
    html += `<span><b>${triggerStats.withTriggers}</b> ${escapeHtml(withTriggersLabel)}</span>`;
    html += `<span><b>${triggerStats.missing}</b> ${escapeHtml(triggersMissingLabel)}</span>`;

    statsEl.innerHTML = html;
}

function saveCollection() {
    if (movies.length === 0) {
        showToast('Keine Filme zum Speichern vorhanden.');
        return;
    }

    try {
        const barcodeMap = typeof loadEanMap === 'function' ? loadEanMap() : {};
        const shelfCategories = (typeof customShelfCategories !== 'undefined' && Array.isArray(customShelfCategories))
            ? customShelfCategories
            : [];
        const payload = {
            version: 2,
            app: 'Filmsammlung',
            exportedAt: new Date().toISOString(),
            movies: movies,
            barcodeMap: barcodeMap,
            shelfCategories: shelfCategories
        };
        const data = JSON.stringify(payload, null, 2);
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `filmsammlung_${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);

        const barcodeCount = Object.keys(barcodeMap).length;
        const extraNote = barcodeCount > 0 ? ` (inkl. ${barcodeCount} Barcode-Zuordnungen)` : '';
        showToast(`Sammlung als JSON-Datei gespeichert${extraNote}.`);
    } catch (error) {
        showToast(`Speicher-Fehler: ${error.message}`);
    }
}

async function loadCollection(event) {
    const fileInput = event.target;
    if (!fileInput.files || fileInput.files.length === 0) return;
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) {
        fileInput.value = '';
        return;
    }

    const file = fileInput.files[0];

    try {
        const text = await file.text();
        const parsed = JSON.parse(text);

        let loadedMovies = null;
        let importedBarcodeMap = null;
        let importedShelfCategories = null;

        if (Array.isArray(parsed)) {
            // Legacy V1 Format: Reines Array von Filmen
            loadedMovies = parsed;
        } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.movies)) {
            // Modern V2 Format: Objekt mit movies, barcodeMap, shelfCategories
            loadedMovies = parsed.movies;
            importedBarcodeMap = parsed.barcodeMap;
            importedShelfCategories = parsed.shelfCategories;
        } else {
            throw new Error('Ungültiges Dateiformat.');
        }

        if (movies.length > 0) {
            if (!confirm(`Sammlung mit ${loadedMovies.length} Filmen laden? Bestehende ${movies.length} Filme werden ersetzt.`)) {
                fileInput.value = '';
                return;
            }
        }

        const prev = movies.slice();
        movies = loadedMovies;
        saveMovies(movies);

        // Barcode-Zuordnungen importieren und mit Filmen abgleichen
        let importedBarcodes = 0;
        if (importedBarcodeMap && typeof importEanMap === 'function') {
            importedBarcodes = importEanMap(importedBarcodeMap);
        }
        if (typeof saveEanMapping === 'function') {
            for (const m of movies) {
                if (m && (m.barcode || m.ean)) {
                    const code = m.barcode || m.ean;
                    const label = m.title + (m.year ? ` (${m.year})` : '');
                    saveEanMapping(code, label);
                }
            }
        }

        // Regal-Fächer importieren
        if (importedShelfCategories && Array.isArray(importedShelfCategories) && importedShelfCategories.length > 0) {
            if (typeof customShelfCategories !== 'undefined') {
                customShelfCategories = [...new Set([...customShelfCategories, ...importedShelfCategories])];
                try {
                    localStorage.setItem('filmsammlung_shelf_categories', JSON.stringify(customShelfCategories));
                    if (typeof renderShelfCategoryManagement === 'function') renderShelfCategoryManagement();
                    if (typeof updateShelfFilterOptions === 'function') updateShelfFilterOptions();
                } catch (e) {}
            }
        }

        if (typeof syncOnCollectionReplaced === 'function' && typeof computeMovieSyncKey === 'function') {
            const nextKeys = new Set(movies.map(m => computeMovieSyncKey(m)));
            const removed = prev.filter(m => !nextKeys.has(computeMovieSyncKey(m)));
            syncOnCollectionReplaced(removed, movies);
        }
        applyFilters();
        ensureCollectionsLoaded();
        translateUntranslatedStoredTriggers();

        const barcodeMsg = importedBarcodes > 0 ? ` und ${importedBarcodes} Barcodes` : '';
        showToast(`${movies.length} Filme${barcodeMsg} aus Datei geladen.`);
    } catch (error) {
        showToast(`Lade-Fehler: ${error.message}`);
    }

    fileInput.value = '';
}

async function addFromTmdbLink() {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    const input = document.getElementById('tmdb-link-input');
    const url = input.value.trim();

    if (!url) {
        showToast('Bitte gib einen TMDB-Film-Link ein.');
        return;
    }

    let movieId = null;
    const match = url.match(/\/movie\/(\d+)/);
    if (match) {
        movieId = match[1];
    } else {
        showToast('Ungültiger TMDB-Link. Erwartet: https://www.themoviedb.org/movie/[ID]-[titel]');
        return;
    }

    try {
        showToast(`Hole Film-Daten von TMDB (ID: ${movieId})...`);

        const movie = await getMovieDetailsFromTmdb(movieId);
        if (!movie) {
            showToast('Film konnte nicht von TMDB geladen werden.');
            return;
        }

        if (movie.fsk === 'unknown') {
            const wikiFsk = await getFskFromGermanWikipedia(movie.title);
            if (wikiFsk !== null) {
                movie.fsk = wikiFsk;
            }
        }

        applyDtddResult(movie, await fetchDtddTriggers(movie));

        if (!movies.some(m => m.id === movie.id)) {
            movies.push(movie);
            saveMovies(movies);
            if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted([movie]);
            applyFilters();
            ensureCollectionsLoaded();
            showToast(`"${movie.title}" hinzugefügt!`);
        } else {
            showToast('Dieser Film ist bereits in der Liste.');
        }
    } catch (error) {
        console.error('TMDB Link Fehler:', error);
        showToast(`Fehler: ${error.message}`);
    }

    input.value = '';
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function renderShelfCategories() {
    const container = document.getElementById('shelf-categories-list');
    if (!container) return;

    const categories = getShelfCategories();
    container.innerHTML = '';

    for (let i = 0; i < categories.length; i++) {
        const cat = categories[i];
        const chip = document.createElement('span');
        chip.className = 'shelf-category-chip';
        chip.style.cssText = 'display:inline-flex; align-items:center; gap:4px; padding:4px 8px; border-radius:16px; background:rgba(22,163,74,0.1); color:#16a34a; font-size:0.85rem; cursor:pointer;';

        const nameSpan = document.createElement('span');
        nameSpan.textContent = cat;
        nameSpan.onclick = () => editShelfCategory(i);
        chip.appendChild(nameSpan);

        const removeBtn = document.createElement('button');
        removeBtn.textContent = '×';
        removeBtn.style.cssText = 'background:none; border:none; color:#ef4444; cursor:pointer; font-size:0.9rem; padding:0 2px; line-height:1;';
        removeBtn.onclick = (e) => {
            e.stopPropagation();
            removeShelfCategory(i);
        };
        chip.appendChild(removeBtn);

        container.appendChild(chip);
    }
    populateShelfFilter();
    populateBulkShelfSelect();
}

function addShelfCategory() {
    const name = prompt('Name für neues Regal-Fach:');
    if (!name || !name.trim()) return;

    const categories = getShelfCategories();
    const trimmedName = toSwissGerman(name.trim());

    if (categories.some(c => c.toLowerCase() === trimmedName.toLowerCase())) {
        showToast('Dieses Fach existiert bereits.');
        return;
    }

    categories.push(trimmedName);
    setShelfCategories(categories);
    renderShelfCategories();
    showToast(`Fach "${trimmedName}" hinzugefügt.`);
}

function editShelfCategory(index) {
    const categories = getShelfCategories();
    const oldName = categories[index];

    const newName = prompt('Fach umbenennen:', oldName);
    if (!newName || !newName.trim()) return;

    const trimmedName = toSwissGerman(newName.trim());

    if (categories.some((c, i) => i !== index && c.toLowerCase() === trimmedName.toLowerCase())) {
        showToast('Ein Fach mit diesem Namen existiert bereits.');
        return;
    }

    categories[index] = trimmedName;
    setShelfCategories(categories);
    renderShelfCategories();
    showToast(`Fach von "${oldName}" zu "${trimmedName}" umbenannt.`);
}

function removeShelfCategory(index) {
    const categories = getShelfCategories();
    const name = categories[index];

    if (!confirm(`Fach "${name}" wirklich entfernen?`)) return;

    let affectedMovies = 0;
    for (const movie of movies) {
        if (movie.shelfCategory === name) {
            movie.shelfCategory = null;
            affectedMovies++;
        }
    }

    categories.splice(index, 1);
    setShelfCategories(categories);
    saveMovies(movies);
    renderShelfCategories();
    applyFilters();

    if (affectedMovies > 0) {
        showToast(`Fach "${name}" entfernt. ${affectedMovies} Filme haben keine Zuordnung mehr.`);
    } else {
        showToast(`Fach "${name}" entfernt.`);
    }
}


// ===================================================================
// Triggerwarnungen (DoesTheDogDie – Konsolidierung & de-CH)
// ===================================================================

const DTDD_STATUS_TEXT = {
    ok: 'Von DoesTheDogDie geladen',
    not_found: 'Film nicht auf DoesTheDogDie gefunden',
    no_api_key: 'Kein DoesTheDogDie API-Schlüssel konfiguriert',
    invalid_api_key: 'DoesTheDogDie-Zugriff vom Worker abgelehnt',
    proxy_unavailable: 'DoesTheDogDie-Worker nicht erreichbar',
    rate_limited: 'DoesTheDogDie-Limit erreicht (429) – bitte später erneut versuchen',
    monthly_limit: 'Monatslimit für DoesTheDogDie-Anfragen erreicht',
    error: 'Fehler beim Abruf von DoesTheDogDie'
};

function getDtddStatusText(code) {
    if (!code) return '';
    const fallback = DTDD_STATUS_TEXT[code] || '';
    return typeof t === 'function' ? t(`dtdd_status_${code}`, fallback) : fallback;
}

function getActiveTriggers(movie) {
    return (movie.dtddTriggers || []).filter(t => t.enabled !== false);
}

// Gruppiert aktive Trigger eines Films nach ihrer uebergeordneten Eltern-Kategorie (z. B. Tierleid / Animal Harm)
function getConsolidatedTriggers(movie) {
    const langLocale = typeof getAppLanguage === 'function' ? getAppLanguage() : 'de-CH';
    const groups = new Map();
    for (const t of getActiveTriggers(movie)) {
        const disp = getTriggerDisplay(t);
        const parent = disp.parent || disp.de;
        if (!groups.has(parent)) {
            groups.set(parent, {
                parent,
                count: 0,
                yesVotes: 0,
                noVotes: 0,
                allTranslated: true,
                items: []
            });
        }
        const g = groups.get(parent);
        g.count += 1;
        g.yesVotes += Number(t.yesVotes || 0);
        g.noVotes += Number(t.noVotes || 0);
        if (!disp.translated) g.allTranslated = false;
        g.items.push({ trigger: t, display: disp });
    }
    return [...groups.values()].sort((a, b) =>
        b.yesVotes - a.yesVotes || a.parent.localeCompare(b.parent, langLocale)
    );
}

// Alle konsolidierten Trigger-Bezeichnungen eines Films (fuer Filter & Suche)
function getMovieTriggerLabels(movie) {
    const parentLabels = getConsolidatedTriggers(movie).map(g => g.parent);
    const customLabels = (movie.customTriggers || []).map(c => toSwissGerman(c));
    return [...new Set([...parentLabels, ...customLabels])];
}

function getDtddLink(movie) {
    return movie.dtddUrl || movie.dtddSearchUrl || buildDtddSearchUrl(movie.originalTitle || movie.title);
}

function triggerTooltip(trItem) {
    const tr = (k, fb, vars) => (typeof t === 'function' ? t(k, fb, vars) : fb);
    const disp = getTriggerDisplay(trItem);
    const parts = [
        disp.de,
        tr('trigger_tooltip_category', 'Kategorie: {category}', { category: disp.parent }),
        tr('trigger_tooltip_votes', 'Ja: {yes} · Nein: {no} Stimmen', { yes: trItem.yesVotes, no: trItem.noVotes })
    ];
    if (trItem.enName && (typeof getAppLanguage !== 'function' || getAppLanguage() !== 'en')) {
        parts.push(`DoesTheDogDie: „${trItem.enName}“`);
    }
    return parts.join('\n');
}

function consolidatedTooltip(group) {
    const tr = (k, fb, vars) => (typeof t === 'function' ? t(k, fb, vars) : fb);
    const noun = group.count === 1
        ? tr('trigger_note_one', 'Hinweis')
        : tr('trigger_note_many', 'Hinweise');
    const lines = [
        tr('trigger_tooltip_header', '{parent} ({count} {noun} · Ja: {yes} · Nein: {no})', {
            parent: group.parent,
            count: group.count,
            noun,
            yes: group.yesVotes,
            no: group.noVotes
        })
    ];
    for (const { trigger, display } of group.items.slice(0, 6)) {
        lines.push(`• ${display.de} (${trigger.yesVotes}/${trigger.noVotes})`);
    }
    if (group.items.length > 6) {
        lines.push(tr('trigger_tooltip_more', '… und {count} weitere', { count: group.items.length - 6 }));
    }
    return lines.join('\n');
}

function triggerLabelHtml(trItem) {
    const d = getTriggerDisplay(trItem);
    const lang = typeof getAppLanguage === 'function' ? getAppLanguage() : 'de-CH';
    const showEnTag = lang !== 'en' && d.translated === false;
    return `${escapeHtml(d.de)}${showEnTag ? ' <span class="en-tag">(EN)</span>' : ''}`;
}

// Tabellenzelle mit konsolidierten Trigger-Badges (folgt der App-Sprache)
function renderTriggerCell(movie, index) {
    const tr = (k, fb, vars) => (typeof t === 'function' ? t(k, fb, vars) : fb);
    const lang = typeof getAppLanguage === 'function' ? getAppLanguage() : 'de-CH';
    const groups = getConsolidatedTriggers(movie);
    const custom = (movie.customTriggers || []).map(c => toSwissGerman(c));
    const checked = movie.triggersChecked
        ? `<span class="checked-mark" title="${escapeHtml(tr('trigger_checked_title', 'Trigger manuell geprüft'))}">${escapeHtml(tr('trigger_checked_badge', '✓ geprüft'))}</span>`
        : '';

    if (groups.length === 0 && custom.length === 0) {
        const status = movie.dtddStatus === 'ok'
            ? tr('trigger_none_confirmed', 'Keine bestätigten Trigger')
            : (getDtddStatusText(movie.dtddStatus) || tr('trigger_not_fetched', 'Noch nicht abgerufen'));
        return `<div class="trigger-status">${escapeHtml(status)} · <button type="button" class="link-btn" onclick="lookupDtdd(${index})" title="${escapeHtml(tr('trigger_dtdd_lookup_title', 'IMDb-ID und englischen Titel über TMDB ermitteln, dann auf DoesTheDogDie suchen'))}">🔍 DTDD</button> ${checked}</div>`;
    }

    const MAX = 4;
    const badges = groups.slice(0, MAX).map(g => {
        const countTag = g.count > 1 ? ` <span class="en-tag">(${g.count})</span>` : '';
        const enTag = lang !== 'en' && !g.allTranslated ? ' <span class="en-tag">(EN)</span>' : '';
        return `<span class="trigger-badge" title="${escapeHtml(consolidatedTooltip(g))}">⚠ ${escapeHtml(g.parent)}${countTag}${enTag}</span>`;
    });
    const customBadges = custom.slice(0, Math.max(0, MAX - badges.length)).map(c =>
        `<span class="trigger-badge custom" title="${escapeHtml(tr('trigger_custom_note_title', 'Eigener Hinweis'))}">✎ ${escapeHtml(c)}</span>`
    );
    const shown = badges.length + customBadges.length;
    const total = groups.length + custom.length;
    const more = total > shown
        ? `<span class="trigger-badge more" onclick="openTriggerDialog(${index})" title="${escapeHtml(tr('trigger_show_all_title', 'Alle Trigger anzeigen'))}">+${total - shown}</span>`
        : '';

    return `<div class="trigger-badges">${badges.join('')}${customBadges.join('')}${more}
        <button type="button" class="trigger-open-btn" onclick="openTriggerDialog(${index})" title="${escapeHtml(tr('trigger_details_btn', 'Details'))}">${escapeHtml(tr('trigger_details_btn', 'Details'))}</button>${checked}</div>`;
}

// Detail-Dialog mit konsolidierten Oberkategorien und allen zugrundeliegenden Details, Stimmen & Kommentaren
function openTriggerDialog(index) {
    const movie = movies[index];
    if (!movie) return;
    const tr = (k, fb, vars) => (typeof t === 'function' ? t(k, fb, vars) : fb);
    const langLocale = typeof getAppLanguage === 'function' ? getAppLanguage() : 'de-CH';

    const titleWithYear = `${movie.title}${movie.year ? ` (${movie.year})` : ''}`;
    document.getElementById('trigger-dialog-title').textContent = tr('trigger_dialog_heading_movie', 'Triggerwarnungen: {title}', { title: titleWithYear });

    const all = movie.dtddTriggers || [];
    const meta = [];
    meta.push(getDtddStatusText(movie.dtddStatus) || tr('trigger_not_fetched_dtdd', 'Noch nicht von DoesTheDogDie abgerufen'));
    if (movie.dtddFetchedAt) {
        meta.push(tr('trigger_dialog_fetched_date', 'Stand: {date}', {
            date: new Date(movie.dtddFetchedAt).toLocaleDateString(langLocale)
        }));
    }
    meta.push(movie.triggersChecked
        ? tr('trigger_dialog_checked_yes', '✓ Manuell geprüft')
        : tr('trigger_dialog_checked_no', 'Nicht manuell geprüft'));
    document.getElementById('trigger-dialog-meta').textContent = meta.join(' · ');

    // Alle Trigger (aktiv + ausgeblendet) nach uebergeordneter Kategorie gruppieren
    const grouped = new Map();
    for (const trItem of all) {
        const disp = getTriggerDisplay(trItem);
        const parent = disp.parent || disp.de;
        if (!grouped.has(parent)) grouped.set(parent, []);
        grouped.get(parent).push({ t: trItem, disp });
    }

    const sortedGroups = [...grouped.entries()].sort((a, b) => {
        const sumA = a[1].reduce((acc, x) => acc + (x.t.enabled !== false ? x.t.yesVotes : 0), 0);
        const sumB = b[1].reduce((acc, x) => acc + (x.t.enabled !== false ? x.t.yesVotes : 0), 0);
        return sumB - sumA || a[0].localeCompare(b[0], langLocale);
    });

    const items = [];
    for (const [parent, entries] of sortedGroups) {
        const sortedEntries = entries.slice().sort((a, b) =>
            (b.t.enabled !== false) - (a.t.enabled !== false) || b.t.yesVotes - a.t.yesVotes
        );
        const activeCount = sortedEntries.filter(e => e.t.enabled !== false).length;
        const yesSum = sortedEntries.reduce((s, e) => s + Number(e.t.yesVotes || 0), 0);
        const noSum = sortedEntries.reduce((s, e) => s + Number(e.t.noVotes || 0), 0);

        items.push(`
            <li style="background:rgba(217,119,6,0.08); border-color:rgba(217,119,6,0.28);">
                <span class="td-votes" title="${escapeHtml(tr('trigger_dialog_total_votes_title', 'Gesamtstimmen dieser Kategorie'))}">👍 ${yesSum} · 👎 ${noSum}</span>
                <div class="td-name">⚠ ${escapeHtml(parent)} <span class="td-en">${escapeHtml(tr('trigger_dialog_active_count', '({active} von {total} aktiv)', { active: activeCount, total: sortedEntries.length }))}</span></div>
            </li>`);

        for (const { t: trItem } of sortedEntries) {
            const enSubtitle = (langLocale !== 'en' && trItem.enName)
                ? `<div class="td-en">DoesTheDogDie: „${escapeHtml(trItem.enName)}“</div>`
                : '';
            items.push(`
                <li class="${trItem.enabled === false ? 'disabled' : ''}" style="margin-left:14px;">
                    <span class="td-votes" title="${escapeHtml(tr('trigger_dialog_community_votes_title', 'Community-Stimmen'))}">👍 ${trItem.yesVotes} · 👎 ${trItem.noVotes}</span>
                    <div class="td-name">${triggerLabelHtml(trItem)}${trItem.enabled === false ? ` <span class="hint">${escapeHtml(tr('trigger_dialog_hidden_tag', '(ausgeblendet)'))}</span>` : ''}</div>
                    ${enSubtitle}
                    ${trItem.comment ? `<div class="td-comment">„${escapeHtml(trItem.comment)}“</div>` : ''}
                </li>`);
        }
    }

    for (const c of movie.customTriggers || []) {
        items.push(`<li><div class="td-name">✎ ${escapeHtml(toSwissGerman(c))}</div><div class="td-en">${escapeHtml(tr('trigger_dialog_team_note', 'Eigener Hinweis des Teams'))}</div></li>`);
    }

    document.getElementById('trigger-dialog-list').innerHTML = items.length
        ? items.join('')
        : `<li>${escapeHtml(tr('trigger_dialog_empty', 'Keine bestätigten Triggerwarnungen vorhanden. Bitte ggf. direkt auf DoesTheDogDie prüfen.'))}</li>`;

    const linkEl = document.getElementById('trigger-dialog-link');
    linkEl.href = getDtddLink(movie);
    linkEl.textContent = movie.dtddUrl
        ? tr('trigger_open_movie_page', 'Filmseite auf DoesTheDogDie öffnen ↗')
        : tr('trigger_search_on_dtdd', 'Auf DoesTheDogDie suchen ↗');

    document.getElementById('trigger-dialog').showModal();
}

function toggleTriggerFilter() {
    const c = document.getElementById('trigger-exclude-body');
    const i = document.getElementById('trigger-filter-toggle-icon');
    const open = c.style.display === 'none';
    c.style.display = open ? '' : 'none';
    i.textContent = open ? '▲' : '▼';
}

function toggleMovieList(force) {
    const body = document.getElementById('movie-list-body');
    const icon = document.getElementById('movie-list-toggle-icon');
    if (!body) return;
    const collapse = typeof force === 'boolean' ? force : body.style.display !== 'none';
    body.style.display = collapse ? 'none' : '';
    if (icon) icon.textContent = collapse ? '▶' : '▼';
    try { localStorage.setItem('filmsammlung_movie_list_collapsed', collapse ? '1' : '0'); } catch (e) {}
}

let triggerCounts = new Map();
let triggerAliases = new Map();

function renderTriggerChips() {
    const container = document.getElementById('trigger-exclude-filter');
    if (!container) return;
    if (triggerCounts.size === 0) {
        const emptyTriggers = typeof t === 'function'
            ? t('trigger_none_yet', 'Noch keine Triggerwarnungen in der Sammlung gefunden.')
            : 'Noch keine Triggerwarnungen in der Sammlung gefunden.';
        container.innerHTML = `<span class="hint">${escapeHtml(emptyTriggers)}</span>`;
        return;
    }
    const langLocale = typeof getAppLanguage === 'function' ? getAppLanguage() : 'de-CH';
    const search = (document.getElementById('trigger-search')?.value || '').trim().toLocaleLowerCase(langLocale);
    const sortLabels = arr => arr.sort((a, b) => a.localeCompare(b, langLocale));
    const selected = sortLabels([...excludedTriggers]);
    const matchesSearch = label => label.toLocaleLowerCase(langLocale).includes(search)
        || [...(triggerAliases.get(label) || [])].some(a => a.includes(search));
    const matches = search
        ? sortLabels([...triggerCounts.keys()].filter(l => !excludedTriggers.has(l) && matchesSearch(l))).slice(0, 50)
        : [];
    const showAgainTitle = typeof t === 'function' ? t('trigger_chip_show_again', 'Wieder einblenden') : 'Wieder einblenden';
    const hideTitle = typeof t === 'function' ? t('trigger_chip_hide', 'Filme mit diesem Trigger ausblenden') : 'Filme mit diesem Trigger ausblenden';
    const chip = label => {
        const active = excludedTriggers.has(label);
        return `<button type="button" class="chip trigger-chip${active ? ' active' : ''}" data-trigger="${escapeHtml(label)}"
            onclick="toggleTriggerExclusion(this.dataset.trigger)" title="${escapeHtml(active ? showAgainTitle : hideTitle)}">${escapeHtml(label)}<span class="chip-count">${triggerCounts.get(label) || 0}</span></button>`;
    };
    if (!search && selected.length === 0) {
        const hintText = typeof t === 'function'
            ? t('trigger_search_hint_count', 'Trigger suchen, um sie auszuschliessen ({count} verfügbar).', { count: triggerCounts.size })
            : `Trigger suchen, um sie auszuschliessen (${triggerCounts.size} verfügbar).`;
        container.innerHTML = `<span class="hint">${escapeHtml(hintText)}</span>`;
        return;
    }
    let html = '';
    if (selected.length) {
        const excludedLabel = typeof t === 'function'
            ? t('trigger_excluded_label', 'Ausgeschlossen (klicken zum Entfernen):')
            : 'Ausgeschlossen (klicken zum Entfernen):';
        html += `<div class="trigger-selected-group"><span class="hint">${escapeHtml(excludedLabel)}</span>${selected.map(chip).join('')}</div>`;
    }
    if (search) {
        const noMatchText = typeof t === 'function'
            ? t('trigger_no_matches', 'Keine Treffer für „{query}“.', { query: search })
            : `Keine Treffer für „${search}“.`;
        html += matches.length
            ? matches.map(chip).join('')
            : `<span class="hint">${escapeHtml(noMatchText)}</span>`;
    }
    container.innerHTML = html;
}

function populateTriggerFilter() {
    const container = document.getElementById('trigger-exclude-filter');
    if (!container) return;

    const counts = new Map();
    triggerAliases = new Map();
    for (const movie of movies) {
        for (const label of new Set(getMovieTriggerLabels(movie))) {
            counts.set(label, (counts.get(label) || 0) + 1);
        }
        for (const t of getActiveTriggers(movie)) {
            const disp = getTriggerDisplay(t);
            const parent = disp.parent;
            if (!triggerAliases.has(parent)) triggerAliases.set(parent, new Set());
            [disp.de, disp.deLabel, disp.en, disp.parentDe, t.enName, t.enQuestion, t.enShort]
                .filter(Boolean)
                .forEach(a => triggerAliases.get(parent).add(toSwissGerman(String(a)).toLocaleLowerCase('de-CH')));
        }
    }
    for (const t of [...excludedTriggers]) {
        if (!counts.has(t)) excludedTriggers.delete(t);
    }

    const cnt = document.getElementById('trigger-exclude-count');
    if (cnt) cnt.textContent = excludedTriggers.size ? ` (${excludedTriggers.size})` : '';
    const resetBtn = document.getElementById('trigger-exclude-reset');
    if (resetBtn) resetBtn.style.display = excludedTriggers.size ? '' : 'none';

    triggerCounts = counts;
    renderTriggerChips();
}

function toggleTriggerExclusion(label) {
    if (excludedTriggers.has(label)) excludedTriggers.delete(label);
    else excludedTriggers.add(label);
    applyFilters();
}

function clearTriggerExclusions() {
    excludedTriggers.clear();
    applyFilters();
}

// Trigger-Liste im Edit-Dialog (nach Eltern-Kategorie gruppiert, alle Details/Stimmen/Kommentare erhalten)
function renderEditTriggerList() {
    const list = document.getElementById('edit-trigger-list');
    const link = document.getElementById('edit-dtdd-link');
    if (!list || !editDtddDraft) return;
    const tr = (k, fb, vars) => (typeof t === 'function' ? t(k, fb, vars) : fb);
    const langLocale = typeof getAppLanguage === 'function' ? getAppLanguage() : 'de-CH';

    if (editDtddDraft.triggers.length === 0) {
        const emptyText = editDtddDraft.reason === 'ok'
            ? tr('trigger_none_confirmed', 'Keine bestätigten Trigger auf DoesTheDogDie.')
            : (getDtddStatusText(editDtddDraft.reason) || tr('trigger_edit_none_loaded', 'Noch keine Trigger geladen.'));
        list.innerHTML = `<span class="hint">${escapeHtml(emptyText)}</span>`;
    } else {
        const grouped = new Map();
        editDtddDraft.triggers.forEach((trItem, idx) => {
            const disp = getTriggerDisplay(trItem);
            const parent = disp.parent || disp.de;
            if (!grouped.has(parent)) grouped.set(parent, []);
            grouped.get(parent).push({ t: trItem, idx, disp });
        });

        let html = '';
        for (const [parent, entries] of [...grouped.entries()].sort((a, b) => a[0].localeCompare(b[0], langLocale))) {
            html += `<div style="grid-column:1 / -1; margin-top:6px; font-weight:600; font-size:0.84rem; color:var(--text-muted); border-bottom:1px solid var(--border); padding-bottom:2px;">⚠ ${escapeHtml(parent)} (${entries.length})</div>`;
            html += entries.map(({ t: trItem, idx }) => {
                const commentSuffix = trItem.comment
                    ? '\n' + tr('trigger_edit_comment_prefix', 'Kommentar: {comment}', { comment: trItem.comment })
                    : '';
                return `
                <label title="${escapeHtml(triggerTooltip(trItem) + commentSuffix)}">
                    <input type="checkbox" data-idx="${idx}" ${trItem.enabled !== false ? 'checked' : ''}>
                    <span>${triggerLabelHtml(trItem)} <span class="en-tag">${trItem.yesVotes}/${trItem.noVotes}</span></span>
                </label>`;
            }).join('');
        }
        list.innerHTML = html;
    }

    if (link) {
        link.href = editDtddDraft.url || editDtddDraft.searchUrl;
        link.textContent = editDtddDraft.url
            ? tr('trigger_open_movie_page', 'Filmseite auf DoesTheDogDie öffnen ↗')
            : tr('trigger_search_on_dtdd', 'Auf DoesTheDogDie suchen ↗');
    }
}

async function reloadTriggersForEdit() {
    const movie = movies[editingMovieIndex];
    if (!movie || !editDtddDraft) return;

    const btn = document.getElementById('edit-reload-triggers');
    btn.disabled = true;
    btn.textContent = '⏳ Lade Trigger…';

    document.querySelectorAll('#edit-trigger-list input[type="checkbox"]').forEach(cb => {
        const t = editDtddDraft.triggers[parseInt(cb.dataset.idx, 10)];
        if (t) t.enabled = cb.checked;
    });

    const temp = applyDtddResult(
        { dtddTriggers: editDtddDraft.triggers },
        await fetchDtddTriggers({ ...movie, dtddMediaId: editDtddDraft.mediaId, title: document.getElementById('edit-title').value.trim() || movie.title })
    );
    editDtddDraft = {
        triggers: temp.dtddTriggers,
        mediaId: temp.dtddMediaId,
        url: temp.dtddUrl,
        searchUrl: temp.dtddSearchUrl,
        reason: temp.dtddStatus,
        fetchedAt: temp.dtddFetchedAt
    };
    renderEditTriggerList();

    btn.disabled = false;
    btn.textContent = '🔄 Trigger von DoesTheDogDie neu laden';
    showToast(temp.dtddStatus === 'ok'
        ? `${temp.dtddTriggers.length} bestätigte Trigger geladen. Zum Übernehmen speichern.`
        : getDtddStatusText(temp.dtddStatus) || (typeof t === 'function' ? t('dtdd_status_error', 'Trigger konnten nicht geladen werden.') : 'Trigger konnten nicht geladen werden.'));
}

async function reloadAllTriggersImpl() {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    if (movies.length === 0) {
        showToast('Keine Filme vorhanden.');
        return;
    }
    if (!confirm(`Triggerwarnungen für ${movies.length} Filme von DoesTheDogDie neu laden?`)) return;

    let loaded = 0;
    const updatedList = [];
    for (let i = 0; i < movies.length; i++) {
        updateProgress((i + 1) / movies.length);
        const result = await fetchDtddTriggers(movies[i]);
        if ((i === 0 && ['no_api_key', 'invalid_api_key', 'proxy_unavailable'].includes(result.reason))
            || result.reason === 'monthly_limit' || result.reason === 'rate_limited') {
            hideProgress();
            applyDtddResult(movies[i], result);
            updatedList.push(movies[i]);
            saveMovies(movies);
            if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted(updatedList);
            applyFilters();
            showToast(`${getDtddStatusText(result.reason)} – Abbruch.`);
            return;
        }
        applyDtddResult(movies[i], result);
        updatedList.push(movies[i]);
        if (result.found) loaded++;
        showToast(`Trigger ${i + 1}/${movies.length}: ${movies[i].title}`);
        await new Promise(r => setTimeout(r, parseInt(settings.requestDelayMs, 10) || 300));
    }
    hideProgress();
    saveMovies(movies);
    if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted(updatedList);
    applyFilters();
    showToast(`Trigger aktualisiert: ${loaded} von ${movies.length} Filmen auf DoesTheDogDie gefunden.`);
}


// ===================================================================
// Fehlende Teile von Filmreihen (TMDB-Collections)
// ===================================================================

const collectionsRequested = new Set();

function normalizeTitleKey(title) {
    return String(title || '').toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/ß/g, 'ss')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function findOwnedMovieForPart(part, owned) {
    return owned.find(m => {
        if (m.id != null && String(m.id) === String(part.id)) return true;
        const sameYear = !m.year || !part.year || m.year === part.year;
        if (!sameYear) return false;
        const titles = [m.title, m.originalTitle].map(normalizeTitleKey).filter(Boolean);
        return titles.includes(normalizeTitleKey(part.title)) || (part.originalTitle && titles.includes(normalizeTitleKey(part.originalTitle)));
    }) || null;
}

function computeSeriesStatus() {
    const today = new Date().toISOString().slice(0, 10);
    const groups = new Map();
    for (const m of movies) {
        if (!m.collectionId) continue;
        if (!groups.has(m.collectionId)) groups.set(m.collectionId, []);
        groups.get(m.collectionId).push(m);
    }

    const cache = loadCollectionCache();
    const result = [];
    for (const [collectionId, ownedMovies] of groups) {
        const collection = cache[collectionId];
        if (!collection) continue;

        const released = [], upcoming = [];
        for (const part of collection.parts) {
            if (part.releaseDate && part.releaseDate <= today) released.push(part);
            else upcoming.push(part);
        }
        const owned = [], missing = [];
        for (const part of released) {
            const movie = findOwnedMovieForPart(part, ownedMovies);
            if (movie) owned.push({ part, movie });
            else missing.push(part);
        }
        result.push({ collectionId, name: collection.name, released, upcoming, owned, missing });
    }
    return result.sort((a, b) => a.name.localeCompare(b.name, 'de-CH'));
}

function partLabel(part) {
    const titleWithYear = `${part.title}${part.year ? ` (${part.year})` : ''}`;
    return typeof t === 'function'
        ? t('series_part_label', 'Teil {num}: {title}', { num: part.partNumber, title: titleWithYear })
        : `Teil ${part.partNumber}: ${titleWithYear}`;
}

function renderSeriesSection() {
    if (!renderSeriesSection._init) {
        renderSeriesSection._init = true;
        if (localStorage.getItem('filmsammlung_series_collapsed') === '1') toggleSeriesSection(true);
    }
    const listEl = document.getElementById('series-list');
    const countEl = document.getElementById('series-missing-count');
    if (!listEl) return;

    const status = computeSeriesStatus();
    const incomplete = status.filter(s => s.missing.length > 0);
    if (countEl) countEl.textContent = incomplete.length;

    if (incomplete.length === 0) {
        let msg;
        if (status.length > 0) {
            const noun = status.length === 1
                ? (typeof t === 'function' ? t('series_noun_one', 'Reihe') : 'Reihe')
                : (typeof t === 'function' ? t('series_noun_many', 'Reihen') : 'Reihen');
            msg = typeof t === 'function'
                ? t('series_all_complete_count', '✅ Alle erkannten Filmreihen in deiner Sammlung sind vollständig. ({count} {noun} geprüft)', { count: status.length, noun })
                : `✅ Alle erkannten Filmreihen in deiner Sammlung sind vollständig. (${status.length} ${noun} geprüft)`;
        } else if (movies.length > 0) {
            msg = typeof t === 'function'
                ? t('series_none_detected', 'Noch keine Filmreihen erkannt. Klicke auf „🔄 Filmreihen prüfen / aktualisieren“, um bestehende Filme mit TMDB abzugleichen.')
                : 'Noch keine Filmreihen erkannt. Klicke auf „🔄 Filmreihen prüfen / aktualisieren“, um bestehende Filme mit TMDB abzugleichen.';
        } else {
            msg = typeof t === 'function'
                ? t('series_all_complete', 'Alle erkannten Filmreihen in deiner Sammlung sind vollständig.')
                : 'Alle erkannten Filmreihen in deiner Sammlung sind vollständig.';
        }
        listEl.innerHTML = `<div class="series-empty">${escapeHtml(msg)}</div>`;
        return;
    }

    const addPartText = typeof t === 'function' ? t('series_add_part_btn', '➕ Hinzufügen') : '➕ Hinzufügen';
    const upcomingLabel = typeof t === 'function' ? t('series_upcoming_label', 'Noch nicht erschienen:') : 'Noch nicht erschienen:';
    const ownedLabel = typeof t === 'function' ? t('series_owned_label', 'Vorhandene Teile:') : 'Vorhandene Teile:';
    const missingLabel = typeof t === 'function' ? t('series_missing_label', 'Fehlende Teile:') : 'Fehlende Teile:';

    listEl.innerHTML = incomplete.map(s => {
        const ownedHtml = s.owned.map(({ part }) =>
            `<span class="part-badge owned">✓ ${escapeHtml(partLabel(part))}</span>`).join('') || '<span class="hint">–</span>';
        const missingHtml = s.missing.map(part =>
            `<span class="part-badge missing">✗ ${escapeHtml(partLabel(part))}
                <button type="button" class="btn btn-small btn-primary" onclick="addSeriesPart(${part.id}, this)">${escapeHtml(addPartText)}</button></span>`).join('');
        const upcomingHtml = s.upcoming.length
            ? `<div class="series-row"><span class="series-row-label">${escapeHtml(upcomingLabel)}</span><div class="series-parts">${s.upcoming.map(part =>
                `<span class="part-badge upcoming">⏳ ${escapeHtml(partLabel(part))}</span>`).join('')}</div></div>`
            : '';
        const progressText = typeof t === 'function'
            ? t('series_progress_badge', '{owned} von {released} Teilen vorhanden', { owned: s.owned.length, released: s.released.length })
            : `${s.owned.length} von ${s.released.length} Teilen vorhanden`;
        return `
            <div class="series-card">
                <div class="series-card-head">
                    <h3>${escapeHtml(s.name)}</h3>
                    <span class="progress-badge">${escapeHtml(progressText)}</span>
                </div>
                <div class="series-row"><span class="series-row-label">${escapeHtml(ownedLabel)}</span><div class="series-parts">${ownedHtml}</div></div>
                <div class="series-row"><span class="series-row-label">${escapeHtml(missingLabel)}</span><div class="series-parts">${missingHtml}</div></div>
                ${upcomingHtml}
            </div>`;
    }).join('');
    if (typeof applyRolePermissionsUI === 'function') applyRolePermissionsUI();
}

async function ensureCollectionsLoaded() {
    const ids = [...new Set(movies.map(m => m.collectionId).filter(Boolean))]
        .filter(id => !getCachedCollection(id) && !collectionsRequested.has(id));
    renderSeriesSection();
    if (ids.length === 0) return;

    for (const id of ids) {
        collectionsRequested.add(id);
        await fetchTmdbCollection(id);
    }
    renderSeriesSection();
}

async function scanSeriesImpl() {
    if (movies.length === 0) {
        showToast('Keine Filme in der Sammlung.');
        return;
    }
    const btn = document.getElementById('series-scan-btn');
    btn.disabled = true;
    const delay = parseInt(settings.requestDelayMs, 10) || 300;

    try {
        const unchecked = movies.filter(m => !('collectionId' in m));
        for (let i = 0; i < unchecked.length; i++) {
            const m = unchecked[i];
            btn.textContent = `⏳ Prüfe Filme ${i + 1}/${unchecked.length}…`;
            updateProgress((i + 1) / unchecked.length);

            let tmdbId = typeof m.id === 'number' || /^\d+$/.test(String(m.id || '')) ? m.id : null;
            if (!tmdbId) {
                const hit = await searchTmdb(m.title);
                const hitYear = hit && hit.release_date ? parseInt(hit.release_date.slice(0, 4), 10) : null;
                if (hit && (!m.year || !hitYear || hitYear === m.year)) tmdbId = hit.id;
            }
            if (tmdbId) {
                const details = await getMovieDetailsFromTmdb(tmdbId);
                if (details) {
                    m.collectionId = details.collectionId;
                    m.collectionName = details.collectionName;
                    if (!m.imdbId) m.imdbId = details.imdbId;
                    if (!m.director) m.director = details.director;
                    if (!m.voteAverage) m.voteAverage = details.voteAverage;
                    if (!m.originalTitle) m.originalTitle = details.originalTitle;
                }
            } else {
                m.collectionId = null;
            }
            await new Promise(r => setTimeout(r, delay));
        }
        saveMovies(movies);

        const ids = [...new Set(movies.map(m => m.collectionId).filter(Boolean))];
        for (let i = 0; i < ids.length; i++) {
            btn.textContent = `⏳ Lade Filmreihen ${i + 1}/${ids.length}…`;
            updateProgress((i + 1) / ids.length);
            await fetchTmdbCollection(ids[i], true);
        }

        hideProgress();
        applyFilters();
        const missingCount = computeSeriesStatus().filter(s => s.missing.length).length;
        showToast(`${ids.length} Filmreihen geprüft – ${missingCount} mit fehlenden Teilen.`);
    } catch (e) {
        hideProgress();
        showToast(`Fehler bei der Filmreihen-Prüfung: ${e.message}`);
    } finally {
        btn.disabled = false;
        btn.textContent = '🔄 Filmreihen prüfen / aktualisieren';
    }
}

async function addSeriesPart(tmdbId, btn) {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    if (movies.some(m => String(m.id) === String(tmdbId))) {
        showToast('Dieser Film ist bereits in der Sammlung.');
        return;
    }
    if (btn) { btn.disabled = true; btn.textContent = '⏳'; }

    try {
        const movie = await getMovieDetailsFromTmdb(tmdbId);
        if (!movie) throw new Error('Film konnte nicht von TMDB geladen werden.');
        if (movie.fsk === 'unknown') {
            const wikiFsk = await getFskFromGermanWikipedia(movie.title);
            if (wikiFsk !== null) movie.fsk = wikiFsk;
        }
        applyDtddResult(movie, await fetchDtddTriggers(movie));
        movies.push(movie);
        saveMovies(movies);
        if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted([movie]);
        applyFilters();
        showToast(`„${movie.title}“ hinzugefügt!`);
    } catch (e) {
        showToast(`Fehler: ${e.message}`);
        if (btn) { btn.disabled = false; btn.textContent = '➕ Hinzufügen'; }
    }
}

function getSeriesExportText(movie, seriesStatus) {
    if (!movie.collectionId) return '';
    const s = (seriesStatus || computeSeriesStatus()).find(x => x.collectionId === movie.collectionId);
    if (!s) return movie.collectionName || '';
    const own = s.owned.find(o => o.movie === movie);
    let text = s.name + (own ? ` – Teil ${own.part.partNumber} von ${s.released.length}` : '');
    if (s.missing.length) {
        text += `; fehlend: ${s.missing.map(partLabel).join(', ')}`;
    }
    return text;
}

function refetchMissing() { return runTerminalAction('Fehlende Infos neu laden', refetchMissingImpl); }

function reloadAllTriggers() { return runTerminalAction('Trigger für alle Filme neu laden', reloadAllTriggersImpl); }

function scanSeries() { return runTerminalAction('Fehlende Teile von Filmreihen prüfen', scanSeriesImpl); }

async function lookupDtddImpl(index) {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    const movie = movies[index];
    if (!movie) return;
    showToast(`Suche „${movie.title}“ auf DoesTheDogDie…`);
    await resolveEnglishIds(movie, true);
    movie.dtddMediaId = null;
    const result = await fetchDtddTriggers(movie);
    applyDtddResult(movie, result);
    saveMovies(movies);
    if (typeof syncOnMoviesUpserted === 'function') syncOnMoviesUpserted([movie]);
    applyFilters();
    showToast(result.found
        ? `${result.triggers.length} bestätigte Trigger geladen.`
        : (getDtddStatusText(result.reason) || (typeof t === 'function' ? t('dtdd_status_not_found', 'Nicht auf DoesTheDogDie gefunden.') : 'Nicht auf DoesTheDogDie gefunden.')));
    openTriggerDialog(index);
}

function lookupDtdd(index) {
    return runTerminalAction('DTDD-Suche (Einzelfilm)', () => lookupDtddImpl(index));
}

async function checkRemainingMoviesImpl() {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    const L = getDtddLimits();
    const remaining = L.perMonth - getDtddUsage().count;
    const todo = movies.filter(m => !m.dtddFetchedAt);
    if (todo.length === 0) {
        showToast('Alle Filme wurden bereits auf DoesTheDogDie geprüft.');
        return;
    }
    if (remaining <= 0) {
        showToast('Monatsbudget aufgebraucht – bitte im nächsten Monat erneut prüfen.');
        return;
    }
    if (!confirm(`${todo.length} Filme sind noch nicht geprüft. Verbleibendes Monatsbudget: ${remaining} Anfragen (ein Film braucht 1–4 Anfragen). Es werden höchstens ${L.perMinute} Anfragen pro Minute gesendet. Jetzt prüfen?`)) return;

    let checked = 0;
    let stopReason = null;
    const updatedList = [];
    for (let i = 0; i < todo.length; i++) {
        updateProgress((i + 1) / todo.length);
        const result = await fetchDtddTriggers(todo[i]);
        if (['monthly_limit', 'rate_limited', 'proxy_unavailable'].includes(result.reason)) {
            stopReason = result.reason;
            break;
        }
        applyDtddResult(todo[i], result);
        updatedList.push(todo[i]);
        checked++;
        saveMovies(movies);
        showToast(`Geprüft ${i + 1}/${todo.length}: ${todo[i].title}`);
    }
    hideProgress();
    saveMovies(movies);
    if (typeof syncOnMoviesUpserted === 'function' && updatedList.length) syncOnMoviesUpserted(updatedList);
    applyFilters();
    const left = Math.max(0, getDtddLimits().perMonth - getDtddUsage().count);
    const stoppedText = stopReason
        ? (typeof t === 'function'
            ? t('dtdd_check_remaining_stopped', ' (abgebrochen: {reason})', { reason: getDtddStatusText(stopReason) })
            : ` (abgebrochen: ${getDtddStatusText(stopReason)})`)
        : '';
    const doneMsg = typeof t === 'function'
        ? t('dtdd_check_remaining_done', '{checked} Filme geprüft{stopped}. Verbleibend diesen Monat: {left} Anfragen.', { checked, stopped: stoppedText, left })
        : `${checked} Filme geprüft${stoppedText}. Verbleibend diesen Monat: ${left} Anfragen.`;
    showToast(doneMsg);
}

function checkRemainingMovies() {
    return runTerminalAction('Restliche Filme prüfen', checkRemainingMoviesImpl);
}
