// Filmsammlung - Hauptanwendung

let movies = []; // Alle geladenen Filme
let filteredMovies = []; // Nach Filtern gefilterte Filme
let activeFskFilters = new Set(['']); // '' = alle, sonst spezifische FSK-Werte
let currentSort = { key: 'title', dir: 1 };
let editingMovieIndex = -1; // Index statt ID für Zuverlässigkeit
let excludedTriggers = new Set(); // Ausgeschlossene Trigger (deutsche Bezeichnung)
let editDtddDraft = null; // Arbeitskopie der Trigger im Edit-Dialog

// Beim Laden: Filme laden und UI initialisieren
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    movies = loadMovies();
    populateGenreFilter();
    renderShelfCategories();
    applyFilters();
    
    // Filmreihen aus dem Cache anzeigen und fehlende Reihen im Hintergrund laden
    ensureCollectionsLoaded();
    
    // Movie list collapse state
    if (localStorage.getItem('filmsammlung_movie_list_collapsed') === '1') {
        toggleMovieList(true);
    }
    
    // Edit-Dialog Event Listener
    document.getElementById('edit-form').addEventListener('submit', handleEditSubmit);
});

// Genre-Filter-Optionen befüllen
function populateGenreFilter() {
    const select = document.getElementById('genre-filter');
    const genres = getAllGenres().sort();
    
    for (const genre of genres) {
        const option = document.createElement('option');
        option.value = genre;
        option.textContent = genre;
        select.appendChild(option);
    }
}

// Filme aus Textarea hinzufügen
async function addMovies() {
    const input = document.getElementById('titles-input');
    const text = input.value.trim();
    
    if (!text) {
        showToast('Bitte gib mindestens einen Filmtitel ein.');
        return;
    }
    
    // Titel in Array aufteilen (einer pro Zeile)
    const titles = text.split(/\r?\n/).map(t => t.trim()).filter(t => t);
    
    if (titles.length === 0) {
        showToast('Keine gültigen Filmtitel gefunden.');
        return;
    }
    
    try {
        showToast(`Suche ${titles.length} Filme...`);
        
        // Filme von API abrufen
        const newMovies = await fetchMovies(titles, (current, total, title) => {
            updateProgress(current / total);
            showToast(`Hole Daten für Film ${current}/${total}: ${title}`);
        });
        
        hideProgress();
        
        // Zur Liste hinzufügen mit Duplikat-Handling
        let added = 0;
        for (const movie of newMovies) {
            const existingIndex = movies.findIndex(m => m.id === movie.id && movie.id !== null);
            if (existingIndex >= 0) {
                // Duplikat gefunden - je nach Einstellung ersetzen oder überspringen
                if (settings.duplicateAction === 'replace') {
                    movies[existingIndex] = movie;
                }
                // Bei 'skip' einfach ignorieren
            } else {
                movies.push(movie);
                added++;
            }
        }
        
        saveMovies(movies);
        
        // Auto-Sortierung nach Hinzufügen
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

// Mehrere Filme zur Tabelle hinzufügen
function addMoviesToTable(newMovies) {
    let added = 0;
    
    for (const movie of newMovies) {
        if (!movies.some(m => m.id === movie.id && movie.id !== null)) {
            movies.push(movie);
            added++;
        }
    }
    
    saveMovies(movies);
    applyFilters();
    ensureCollectionsLoaded();
}

// FSK-Filter Chip umschalten
function toggleFskFilter(fsk) {
    const fskStr = String(fsk);
    
    if (fskStr === '') {
        // "Alle" ausgewählt - alle anderen Filter entfernen
        activeFskFilters = new Set(['']);
    } else {
        // Spezifischen FSK-Wert hinzufügen/entfernen
        activeFskFilters.delete(''); // "Alle" entfernen wenn spezifisch gewählt
        
        if (activeFskFilters.has(fskStr)) {
            activeFskFilters.delete(fskStr);
        } else {
            activeFskFilters.add(fskStr);
        }
        
        // Wenn keine spezifischen Filter mehr, zurück zu "Alle"
        if (activeFskFilters.size === 0) {
            activeFskFilters = new Set(['']);
        }
    }
    
    updateChipUI();
    applyFilters();
}

// Chip-UI aktualisieren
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

// Sortierung setzen
function setSort(sortKey) {
    // Prüfen ob gleiche Spalte - dann Richtung umkehren
    if (currentSort.key === sortKey.split('-')[0]) {
        currentSort.dir *= -1;
    } else {
        currentSort = { key: sortKey.split('-')[0], dir: 1 };
    }
    
    applyFilters();
}

// Sortierung aus dem Auswahlfeld übernehmen
function setSortFromSelect(value) {
    const [key, dir] = value.split('-');
    currentSort = { key, dir: dir === 'desc' ? -1 : 1 };
    applyFilters();
}

// Fehlende-Teile-Bereich ein-/ausklappen
function toggleSeriesSection(force) {
    const body = document.getElementById('series-body');
    const icon = document.getElementById('series-toggle-icon');
    if (!body) return;
    const collapse = typeof force === 'boolean' ? force : body.style.display !== 'none';
    body.style.display = collapse ? 'none' : '';
    if (icon) icon.textContent = collapse ? '▶' : '▼';
    try { localStorage.setItem('filmsammlung_series_collapsed', collapse ? '1' : '0'); } catch (e) {}
}

// Manuellen DoesTheDogDie-Link übernehmen (Edit-Dialog)
function applyManualDtddUrl() {
    if (!editDtddDraft) return;
    const input = document.getElementById('edit-dtdd-url');
    const raw = input.value.trim();
    if (!raw) {
        editDtddDraft.url = null;
        editDtddDraft.mediaId = null;
    } else {
        const m = raw.match(/doesthedogdie\.com\/media\/(\d+)/i);
        if (!m) {
            alert('Bitte einen Link im Format https://www.doesthedogdie.com/media/12345 eingeben.');
            return;
        }
        editDtddDraft.mediaId = m[1];
        editDtddDraft.url = `https://www.doesthedogdie.com/media/${m[1]}`;
    }
    renderEditTriggerList();
}

// Sortierfunktion mit Einstellungen
function compareMovies(a, b) {
    const locale = settings.sortLocale === 'en' ? 'en-US' : 'de-DE';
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
        case 'fsk':
            // Unbekannte FSK je nach Einstellung positionieren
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
        case 'triggers':
            return currentSort.dir * (getActiveTriggers(a).length + (a.customTriggers || []).length
                - getActiveTriggers(b).length - (b.customTriggers || []).length);
        case 'shelf':
            valA = a.shelfCategory || '';
            valB = b.shelfCategory || '';
            // Sort by category order, unassigned at end
            const categories = getShelfCategories();
            const idxA = categories.indexOf(valA);
            const idxB = categories.indexOf(valB);
            if (idxA === -1 && idxB === -1) return 0;
            if (idxA === -1) return currentSort.dir * 1;
            if (idxB === -1) return currentSort.dir * -1;
            return currentSort.dir * (idxA - idxB);
        default:
            return 0;
    }
}

// Filter anwenden und Tabelle aktualisieren
function applyFilters() {
    const searchQuery = document.getElementById('search-input').value.toLowerCase().trim();
    const genreFilter = document.getElementById('genre-filter').value;
    const groupBy = document.getElementById('group-by').value;
    
    // Filtern
    filteredMovies = movies.filter(movie => {
        // FSK-Filter (Chips) - immer als String vergleichen
        const movieFskStr = String(movie.fsk);
        if (!activeFskFilters.has('') && !activeFskFilters.has(movieFskStr)) {
            return false;
        }
        
        // Trigger ausschließen
        if (excludedTriggers.size > 0 && getMovieTriggerLabels(movie).some(t => excludedTriggers.has(t))) {
            return false;
        }
        
        // Genre-Filter
        if (genreFilter && !(movie.genres || []).includes(genreFilter)) {
            return false;
        }
        
        // Suchanfrage
        if (searchQuery) {
            const searchable = [
                movie.title,
                movie.originalTitle,
                movie.director,
                movie.note,
                ...(movie.genres || [])
            ].join(' ').toLowerCase();
            
            if (!searchable.includes(searchQuery)) {
                return false;
            }
        }
        
        return true;
    });
    
    // Sortieren mit Einstellungen
    filteredMovies.sort(compareMovies);
    
    // Gruppieren und rendern
    if (groupBy) {
        renderGroupedTable(groupBy);
    } else {
        renderTable();
    }
    
    updateStats();
    populateTriggerFilter();
    renderSeriesSection();
}

// Tabelle rendern
function renderTable() {
    const tbody = document.getElementById('movie-tbody');
    const countEl = document.getElementById('movie-count');
    
    countEl.textContent = movies.length;
    
    if (filteredMovies.length === 0) {
        tbody.innerHTML = '<tr class="empty-row"><td colspan="10">Keine Filme entsprechen den Filtern.</td></tr>';
        return;
    }
    
    let html = '';
    
    for (let i = 0; i < filteredMovies.length; i++) {
        const movie = filteredMovies[i];
        // Finde Index im Haupt-Array
        const mainIndex = movies.indexOf(movie);
        html += renderMovieRow(movie, mainIndex >= 0 ? mainIndex : i);
    }
    
    tbody.innerHTML = html;
}

// Gruppierete Tabelle rendern
function renderGroupedTable(groupBy) {
    const tbody = document.getElementById('movie-tbody');
    const countEl = document.getElementById('movie-count');
    
    countEl.textContent = movies.length;
    
    if (filteredMovies.length === 0) {
        tbody.innerHTML = '<tr class="empty-row"><td colspan="10">Keine Filme entsprechen den Filtern.</td></tr>';
        return;
    }
    
    // Nach Gruppe aufteilen
    const groups = {};
    
    for (const movie of filteredMovies) {
        let groupKey;
        
        if (groupBy === 'fsk') {
            groupKey = movie.fsk === 'unknown' ? 'Unbekannt / Prüfung' : `FSK ${movie.fsk}`;
        } else if (groupBy === 'genre') {
            // Erstes Genre als Gruppe verwenden
            groupKey = movie.genres.length > 0 ? movie.genres[0] : 'Kein Genre';
        } else if (groupBy === 'shelf') {
            groupKey = movie.shelfCategory || 'Nicht zugeordnet';
        }
        
        if (!groups[groupKey]) {
            groups[groupKey] = [];
        }
        
        groups[groupKey].push(movie);
    }
    
    // Gruppentabelle rendern
    let html = '';
    
    for (const [groupKey, groupMovies] of Object.entries(groups)) {
        html += `<tr class="group-row"><td colspan="10">${groupKey} (${groupMovies.length})</td></tr>`;
        
        for (let j = 0; j < groupMovies.length; j++) {
            const movie = groupMovies[j];
            // Finde Index im Haupt-Array
            const mainIndex = movies.indexOf(movie);
            html += renderMovieRow(movie, mainIndex >= 0 ? mainIndex : j);
        }
    }
    
    tbody.innerHTML = html;
}

// Einzelne Film-Zeile rendern
function renderMovieRow(movie, index) {
    // Poster
    const posterHtml = movie.posterUrl 
        ? `<img src="${movie.posterUrl}" alt="${escapeHtml(movie.title)}" loading="lazy">`
        : '<div class="no-poster">🎬</div>';
    
    // FSK Badge
    let fskClass, fskText;
    if (movie.fsk === 'unknown') {
        fskClass = '';
        fskText = 'Unbekannt / Prüfung';
    } else {
        fskClass = `fsk-${movie.fsk}`;
        fskText = `FSK ${movie.fsk}`;
    }
    
    // Genres
    const genresHtml = (movie.genres || []).map(g => 
        `<span class="genre-tag">${escapeHtml(g)}</span>`
    ).join('');
    
    // Bewertung (falls vorhanden)
    const ratingHtml = movie.voteAverage > 0 
        ? `<div class="rating"><span class="rating-star">★</span> ${(movie.voteAverage * 10).toFixed(0)}/100</div>`
        : '<span>-</span>';
    
    // Shelf category badge
    const shelfHtml = movie.shelfCategory 
        ? `<span class="shelf-badge">${escapeHtml(movie.shelfCategory)}</span>`
        : '<span>-</span>';
    
    return `
        <tr data-id="${movie.id || ''}">
            <td class="poster-cell">${posterHtml}</td>
            <td><b>${escapeHtml(movie.title)}</b>${movie.year ? ` (${movie.year})` : ''}</td>
            <td>${movie.year || '-'}</td>
            <td><span class="fsk-badge ${fskClass}">${fskText}</span></td>
            <td>${genresHtml || '<span>-</span>'}</td>
            <td>${escapeHtml(movie.director) || '-'}</td>
            <td>${ratingHtml}</td>
            <td>${shelfHtml}</td>
            <td class="trigger-cell">${renderTriggerCell(movie, index)}</td>
            <td class="action-btns">
                <button onclick="editMovie(${index})" class="btn btn-small btn-outline" title="Bearbeiten">✏️</button>
                <button onclick="deleteMovie(${index})" class="btn btn-small btn-danger" title="Löschen">🗑️</button>
            </td>
        </tr>
    `;
}

// Film bearbeiten - Dialog öffnen
function editMovie(index) {
    const movie = movies[index];
    
    if (!movie) return;
    
    editingMovieIndex = index;
    
    // Formular mit aktuellen Werten befüllen
    document.getElementById('edit-title').value = movie.title || '';
    document.getElementById('edit-year').value = movie.year || '';
    document.getElementById('edit-fsk').value = movie.fsk === 'unknown' ? '' : movie.fsk;
    document.getElementById('edit-genres').value = (movie.genres || []).join(', ');
    document.getElementById('edit-director').value = movie.director || '';
    document.getElementById('edit-note').value = movie.note || '';
    
    // Triggerwarnungen (Arbeitskopie)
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
    
    // Shelf category dropdown befüllen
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
    
    // Dialog öffnen
    const dialog = document.getElementById('edit-dialog');
    dialog.showModal();
}

// Edit-Dialog abspeichern
function handleEditSubmit(event) {
    event.preventDefault();
    
    if (editingMovieIndex < 0 || !movies[editingMovieIndex]) return;
    
    const movie = movies[editingMovieIndex];
    {
        // Werte aus Formular übernehmen
        movie.title = document.getElementById('edit-title').value.trim();
        
        const year = parseInt(document.getElementById('edit-year').value, 10);
        movie.year = isNaN(year) ? null : year;
        
        const fskValue = document.getElementById('edit-fsk').value;
        movie.fsk = fskValue === '' ? 'unknown' : parseInt(fskValue, 10);
        
        // Genres parsen (kommagetrennt)
        const genresText = document.getElementById('edit-genres').value.trim();
        if (genresText) {
            movie.genres = genresText.split(',').map(g => g.trim()).filter(g => g);
        } else {
            movie.genres = [];
        }
        
        movie.director = document.getElementById('edit-director').value.trim();
        movie.note = document.getElementById('edit-note').value.trim();
        
        // Triggerwarnungen übernehmen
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
            .split(',').map(t => t.trim()).filter(t => t);
        movie.triggersChecked = document.getElementById('edit-triggers-checked').checked;
        
        // Shelf category
        const shelfValue = document.getElementById('edit-shelf').value;
        movie.shelfCategory = shelfValue || null;
        
        saveMovies(movies);
        applyFilters();
        
        showToast('Film aktualisiert.');
    }
    
    editingMovieIndex = -1;
    editDtddDraft = null;
    document.getElementById('edit-dialog').close();
}

// Film löschen
function deleteMovie(index) {
    if (!confirm('Diesen Film wirklich löschen?')) return;
    
    movies.splice(index, 1);
    saveMovies(movies);
    applyFilters();
    
    showToast('Film gelöscht.');
}

// Fehlende Infos neu suchen
async function refetchMissingImpl() {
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
        
        // Bestehende Einträge aktualisieren
        for (let i = 0; i < movies.length; i++) {
            if (missing.some(m => m.id === movies[i].id)) {
                const index = missing.findIndex(m => m.id === movies[i].id);
                if (index >= 0 && updated[index]) {
                    movies[i] = { ...movies[i], ...updated[index] };
                }
            }
        }
        
        saveMovies(movies);
        applyFilters();
        
        showToast('Fehlende Infos aktualisiert.');
    } catch (error) {
        hideProgress();
        showToast(`Fehler: ${error.message}`);
    }
}

// Duplikate entfernen (gleicher Titel + Jahr)
function removeDuplicates() {
    if (movies.length === 0) return;
    
    const seen = new Set();
    let duplicatesFound = 0;
    
    const uniqueMovies = movies.filter(movie => {
        // Eindeutiger Schlüssel: Titel + Jahr
        const key = `${(movie.title || '').toLowerCase()}|${movie.year || ''}`;
        
        if (seen.has(key)) {
            duplicatesFound++;
            return false; // Duplikat, entfernen
        }
        
        seen.add(key);
        return true; // Einzigartig, behalten
    });
    
    if (duplicatesFound === 0) {
        showToast('Keine Duplikate gefunden.');
        return;
    }
    
    movies = uniqueMovies;
    saveMovies(movies);
    applyFilters();
    
    showToast(`${duplicatesFound} Duplikat(e) entfernt.`);
}

// Alle Filme löschen
function clearAll() {
    if (movies.length === 0) return;
    
    if (!confirm(`Möchtest du wirklich alle ${movies.length} Filme löschen?`)) return;
    
    movies = [];
    saveMovies(movies);
    applyFilters();
    
    showToast('Alle Filme gelöscht.');
}

// Statistiken aktualisieren
function updateStats() {
    const statsEl = document.getElementById('stats');
    
    if (movies.length === 0) {
        statsEl.innerHTML = '';
        return;
    }
    
    // FSK-Verteilung zählen
    const fskCounts = {};
    for (const movie of movies) {
        const key = movie.fsk === 'unknown' ? 'Unbekannt' : `FSK ${movie.fsk}`;
        fskCounts[key] = (fskCounts[key] || 0) + 1;
    }
    
    let html = `<span><b>${movies.length}</b> Filme gesamt</span>`;
    
    for (const [key, count] of Object.entries(fskCounts)) {
        html += `<span><b>${count}</b> ${key}</span>`;
    }
    
    statsEl.innerHTML = html;
}

// Sammlung als JSON-Datei speichern (für Transfer zwischen Browsern)
function saveCollection() {
    if (movies.length === 0) {
        showToast('Keine Filme zum Speichern vorhanden.');
        return;
    }
    
    try {
        const data = JSON.stringify(movies, null, 2);
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `filmsammlung_${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        URL.revokeObjectURL(url);
        
        showToast('Sammlung als JSON-Datei gespeichert.');
    } catch (error) {
        showToast(`Speicher-Fehler: ${error.message}`);
    }
}

// Sammlung aus JSON-Datei laden
async function loadCollection(event) {
    const fileInput = event.target;
    if (!fileInput.files || fileInput.files.length === 0) return;
    
    const file = fileInput.files[0];
    
    try {
        const text = await file.text();
        const loadedMovies = JSON.parse(text);
        
        if (!Array.isArray(loadedMovies)) {
            throw new Error('Ungültiges Dateiformat.');
        }
        
        // Bestehende Filme ersetzen oder hinzufügen?
        if (movies.length > 0) {
            if (!confirm(`Sammlung mit ${loadedMovies.length} Filmen laden? Bestehende ${movies.length} Filme werden ersetzt.`)) {
                fileInput.value = '';
                return;
            }
        }
        
        movies = loadedMovies;
        saveMovies(movies);
        applyFilters();
        ensureCollectionsLoaded();
        
        showToast(`${movies.length} Filme aus Datei geladen.`);
    } catch (error) {
        showToast(`Lade-Fehler: ${error.message}`);
    }
    
    fileInput.value = '';
}

// Film von TMDB-Link hinzufügen
async function addFromTmdbLink() {
    const input = document.getElementById('tmdb-link-input');
    let url = input.value.trim();
    
    if (!url) {
        showToast('Bitte gib einen TMDB-Film-Link ein.');
        return;
    }
    
    // Movie-ID aus URL extrahieren
    // Unterstützt: https://www.themoviedb.org/movie/157336-dune oder /movie/157336/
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
        
        // Direkte TMDB-Abfrage mit der ID
        const movie = await getMovieDetailsFromTmdb(movieId);
        
        if (!movie) {
            showToast('Film konnte nicht von TMDB geladen werden.');
            return;
        }
        
        // FSK von Wikipedia holen falls unbekannt
        if (movie.fsk === 'unknown') {
            const wikiFsk = await getFskFromGermanWikipedia(movie.title);
            if (wikiFsk !== null) {
                movie.fsk = wikiFsk;
            }
        }
        
        // Triggerwarnungen laden (blockiert nie)
        applyDtddResult(movie, await fetchDtddTriggers(movie));
        
        // Zur Liste hinzufügen
        if (!movies.some(m => m.id === movie.id)) {
            movies.push(movie);
            saveMovies(movies);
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

// HTML escapen für sichere Ausgabe
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Shelf Category Management Functions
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
}

function addShelfCategory() {
    const name = prompt('Name für neues Regal-Fach:');
    if (!name || !name.trim()) return;
    
    const categories = getShelfCategories();
    const trimmedName = name.trim();
    
    // Check for duplicates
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
    
    const trimmedName = newName.trim();
    
    // Check for duplicates (excluding current)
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
    
    // Remove category from movies that have it assigned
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
// Triggerwarnungen (DoesTheDogDie)
// ===================================================================

const DTDD_STATUS_TEXT = {
    ok: 'Von DoesTheDogDie geladen',
    not_found: 'Film nicht auf DoesTheDogDie gefunden',
    no_api_key: 'Kein DoesTheDogDie API-Schlüssel konfiguriert',
    invalid_api_key: 'DoesTheDogDie API-Schlüssel ungültig',
    proxy_unavailable: 'DoesTheDogDie-Dienst nicht erreichbar',
    rate_limited: 'DoesTheDogDie-Limit erreicht (429) – bitte später erneut versuchen',
    monthly_limit: 'Monatslimit für DoesTheDogDie-Anfragen erreicht',
    error: 'Fehler beim Abruf von DoesTheDogDie'
};

// Aktive (nicht abgewählte) DoesTheDogDie-Trigger
function getActiveTriggers(movie) {
    return (movie.dtddTriggers || []).filter(t => t.enabled !== false);
}

// Alle Trigger-Bezeichnungen eines Films (für Filter)
function getMovieTriggerLabels(movie) {
    return getActiveTriggers(movie).map(t => getTriggerDisplay(t).de).concat(movie.customTriggers || []);
}

function getDtddLink(movie) {
    return movie.dtddUrl || movie.dtddSearchUrl || buildDtddSearchUrl(movie.originalTitle || movie.title);
}

function triggerTooltip(t) {
    const parts = [getTriggerDisplay(t).de, `Ja: ${t.yesVotes} · Nein: ${t.noVotes} Stimmen`];
    if (t.enName) parts.push(`DoesTheDogDie: „${t.enName}“`);
    return parts.join('\n');
}

function triggerLabelHtml(t) {
    const d = getTriggerDisplay(t);
    return `${escapeHtml(d.de)}${d.translated === false ? ' <span class="en-tag">(EN)</span>' : ''}`;
}

// Tabellenzelle mit kompakten Trigger-Badges
function renderTriggerCell(movie, index) {
    const active = getActiveTriggers(movie);
    const custom = movie.customTriggers || [];
    const checked = movie.triggersChecked ? '<span class="checked-mark" title="Trigger manuell geprüft">✓ geprüft</span>' : '';
    
    if (active.length === 0 && custom.length === 0) {
        const status = movie.dtddStatus === 'ok'
            ? 'Keine bestätigten Trigger'
            : (DTDD_STATUS_TEXT[movie.dtddStatus] || 'Noch nicht abgerufen');
        return `<div class="trigger-status">${escapeHtml(status)} · <button type="button" class="link-btn" onclick="lookupDtdd(${index})" title="IMDb-ID und englischen Titel über TMDB ermitteln, dann auf DoesTheDogDie suchen">🔍 DTDD</button> ${checked}</div>`;
    }
    
    const MAX = 4;
    const badges = active.slice(0, MAX).map(t =>
        `<span class="trigger-badge" title="${escapeHtml(triggerTooltip(t))}">⚠ ${triggerLabelHtml(t)}</span>`
    );
    const customBadges = custom.slice(0, Math.max(0, MAX - badges.length)).map(c =>
        `<span class="trigger-badge custom" title="Eigener Hinweis">✎ ${escapeHtml(c)}</span>`
    );
    const shown = badges.length + customBadges.length;
    const total = active.length + custom.length;
    const more = total > shown
        ? `<span class="trigger-badge more" onclick="openTriggerDialog(${index})" title="Alle Trigger anzeigen">+${total - shown}</span>`
        : '';
    
    return `<div class="trigger-badges">${badges.join('')}${customBadges.join('')}${more}
        <button type="button" class="trigger-open-btn" onclick="openTriggerDialog(${index})" title="Details anzeigen">Details</button>${checked}</div>`;
}

// Detail-Dialog mit allen Triggern
function openTriggerDialog(index) {
    const movie = movies[index];
    if (!movie) return;
    
    document.getElementById('trigger-dialog-title').textContent = `Triggerwarnungen: ${movie.title}${movie.year ? ` (${movie.year})` : ''}`;
    
    const all = movie.dtddTriggers || [];
    const meta = [];
    meta.push(DTDD_STATUS_TEXT[movie.dtddStatus] || 'Noch nicht von DoesTheDogDie abgerufen');
    if (movie.dtddFetchedAt) meta.push(`Stand: ${new Date(movie.dtddFetchedAt).toLocaleDateString('de-DE')}`);
    meta.push(movie.triggersChecked ? '✓ Manuell geprüft' : 'Nicht manuell geprüft');
    document.getElementById('trigger-dialog-meta').textContent = meta.join(' · ');
    
    const items = all
        .slice()
        .sort((a, b) => (b.enabled !== false) - (a.enabled !== false) || b.yesVotes - a.yesVotes)
        .map(t => `
            <li class="${t.enabled === false ? 'disabled' : ''}">
                <span class="td-votes" title="Community-Stimmen">👍 ${t.yesVotes} · 👎 ${t.noVotes}</span>
                <div class="td-name">⚠ ${triggerLabelHtml(t)}${t.enabled === false ? ' <span class="hint">(ausgeblendet)</span>' : ''}</div>
                ${t.enName ? `<div class="td-en">DoesTheDogDie: „${escapeHtml(t.enName)}“</div>` : ''}
                ${t.comment ? `<div class="td-comment">„${escapeHtml(t.comment)}“</div>` : ''}
            </li>`);
    for (const c of movie.customTriggers || []) {
        items.push(`<li><div class="td-name">✎ ${escapeHtml(c)}</div><div class="td-en">Eigener Hinweis des Teams</div></li>`);
    }
    document.getElementById('trigger-dialog-list').innerHTML = items.length
        ? items.join('')
        : '<li>Keine bestätigten Triggerwarnungen vorhanden. Bitte ggf. direkt auf DoesTheDogDie prüfen.</li>';
    
    const linkEl = document.getElementById('trigger-dialog-link');
    linkEl.href = getDtddLink(movie);
    linkEl.textContent = movie.dtddUrl ? 'Filmseite auf DoesTheDogDie öffnen ↗' : 'Auf DoesTheDogDie suchen ↗';
    
    document.getElementById('trigger-dialog').showModal();
}

// Dynamischer Filter "Trigger ausschließen"
function toggleTriggerFilter() {
    const c = document.getElementById('trigger-exclude-body');
    const i = document.getElementById('trigger-filter-toggle-icon');
    const open = c.style.display === 'none';
    c.style.display = open ? '' : 'none';
    i.textContent = open ? '▲' : '▼';
}

// Filmliste ein-/ausklappen
function toggleMovieList(force) {
    const body = document.getElementById('movie-list-body');
    const icon = document.getElementById('movie-list-toggle-icon');
    if (!body) return;
    const collapse = typeof force === 'boolean' ? force : body.style.display !== 'none';
    body.style.display = collapse ? 'none' : '';
    if (icon) icon.textContent = collapse ? '▶' : '▼';
    try { localStorage.setItem('filmsammlung_movie_list_collapsed', collapse ? '1' : '0'); } catch (e) {}
}

// Anzahl je Trigger in der Sammlung (für Suche und Chips)
let triggerCounts = new Map();
let triggerAliases = new Map(); // Deutsches Label → englische Bezeichnungen (für die Suche)

// Zeigt nur ausgewählte Trigger und die Treffer der Suche – nie die komplette Liste
function renderTriggerChips() {
    const container = document.getElementById('trigger-exclude-filter');
    if (!container) return;
    if (triggerCounts.size === 0) {
        container.innerHTML = '<span class="hint">Noch keine Triggerwarnungen in der Sammlung gefunden.</span>';
        return;
    }
    const search = (document.getElementById('trigger-search')?.value || '').trim().toLocaleLowerCase('de-DE');
    const sortLabels = arr => arr.sort((a, b) => a.localeCompare(b, 'de-DE'));
    const selected = sortLabels([...excludedTriggers]);
    const matchesSearch = label => label.toLocaleLowerCase('de-DE').includes(search)
        || [...(triggerAliases.get(label) || [])].some(a => a.includes(search));
    const matches = search
        ? sortLabels([...triggerCounts.keys()].filter(l => !excludedTriggers.has(l) && matchesSearch(l))).slice(0, 50)
        : [];
    const chip = label => {
        const active = excludedTriggers.has(label);
        return `<button type="button" class="chip trigger-chip${active ? ' active' : ''}" data-trigger="${escapeHtml(label)}"
            onclick="toggleTriggerExclusion(this.dataset.trigger)" title="${active ? 'Wieder einblenden' : 'Filme mit diesem Trigger ausblenden'}">${escapeHtml(label)}<span class="chip-count">${triggerCounts.get(label) || 0}</span></button>`;
    };
    if (!search && selected.length === 0) {
        container.innerHTML = `<span class="hint">Trigger suchen, um sie auszuschließen (${triggerCounts.size} verfügbar).</span>`;
        return;
    }
    let html = '';
    if (selected.length) {
        html += `<div class="trigger-selected-group"><span class="hint">Ausgeschlossen (klicken zum Entfernen):</span>${selected.map(chip).join('')}</div>`;
    }
    if (search) {
        html += matches.length
            ? matches.map(chip).join('')
            : `<span class="hint">Keine Treffer für „${escapeHtml(search)}“.</span>`;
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
            const label = getTriggerDisplay(t).de;
            if (!triggerAliases.has(label)) triggerAliases.set(label, new Set());
            [t.enName, t.enQuestion, t.enShort].filter(Boolean).forEach(a => triggerAliases.get(label).add(String(a).toLowerCase()));
        }
    }
    // Nicht mehr vorhandene Auswahl entfernen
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

// Trigger-Liste im Edit-Dialog
function renderEditTriggerList() {
    const list = document.getElementById('edit-trigger-list');
    const link = document.getElementById('edit-dtdd-link');
    if (!list || !editDtddDraft) return;
    
    if (editDtddDraft.triggers.length === 0) {
        list.innerHTML = `<span class="hint">${escapeHtml(editDtddDraft.reason === 'ok' ? 'Keine bestätigten Trigger auf DoesTheDogDie.' : (DTDD_STATUS_TEXT[editDtddDraft.reason] || 'Noch keine Trigger geladen.'))}</span>`;
    } else {
        list.innerHTML = editDtddDraft.triggers.map((t, i) => `
            <label title="${escapeHtml(triggerTooltip(t))}">
                <input type="checkbox" data-idx="${i}" ${t.enabled !== false ? 'checked' : ''}>
                <span>${triggerLabelHtml(t)} <span class="en-tag">${t.yesVotes}/${t.noVotes}</span></span>
            </label>`).join('');
    }
    if (link) {
        link.href = editDtddDraft.url || editDtddDraft.searchUrl;
        link.textContent = editDtddDraft.url ? 'Filmseite auf DoesTheDogDie ↗' : 'Auf DoesTheDogDie suchen ↗';
    }
}

// "🔄 Trigger von DoesTheDogDie neu laden" im Edit-Dialog
async function reloadTriggersForEdit() {
    const movie = movies[editingMovieIndex];
    if (!movie || !editDtddDraft) return;
    
    const btn = document.getElementById('edit-reload-triggers');
    btn.disabled = true;
    btn.textContent = '⏳ Lade Trigger…';
    
    // Aktuelle Häkchen merken, damit sie beim Neuladen erhalten bleiben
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
        : DTDD_STATUS_TEXT[temp.dtddStatus] || 'Trigger konnten nicht geladen werden.');
}

// Trigger für alle Filme neu laden (Einstellungen)
async function reloadAllTriggersImpl() {
    if (movies.length === 0) {
        showToast('Keine Filme vorhanden.');
        return;
    }
    if (!confirm(`Triggerwarnungen für ${movies.length} Filme von DoesTheDogDie neu laden?`)) return;
    
    let loaded = 0;
    for (let i = 0; i < movies.length; i++) {
        updateProgress((i + 1) / movies.length);
        const result = await fetchDtddTriggers(movies[i]);
        if ((i === 0 && ['no_api_key', 'invalid_api_key', 'proxy_unavailable'].includes(result.reason))
            || result.reason === 'monthly_limit' || result.reason === 'rate_limited') {
            hideProgress();
            applyDtddResult(movies[i], result);
            saveMovies(movies);
            applyFilters();
            showToast(`${DTDD_STATUS_TEXT[result.reason]} – Abbruch.`);
            return;
        }
        applyDtddResult(movies[i], result);
        if (result.found) loaded++;
        showToast(`Trigger ${i + 1}/${movies.length}: ${movies[i].title}`);
        await new Promise(r => setTimeout(r, parseInt(settings.requestDelayMs, 10) || 300));
    }
    hideProgress();
    saveMovies(movies);
    applyFilters();
    showToast(`Trigger aktualisiert: ${loaded} von ${movies.length} Filmen auf DoesTheDogDie gefunden.`);
}


// ===================================================================
// Fehlende Teile von Filmreihen (TMDB-Collections)
// ===================================================================

const collectionsRequested = new Set(); // Bereits angefragte Reihen in dieser Sitzung

function normalizeTitleKey(title) {
    return String(title || '').toLowerCase()
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/ß/g, 'ss')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

// Prüfen, ob ein Teil einer Reihe in der Sammlung vorhanden ist
function findOwnedMovieForPart(part, owned) {
    return owned.find(m => {
        if (m.id != null && String(m.id) === String(part.id)) return true;
        const sameYear = !m.year || !part.year || m.year === part.year;
        if (!sameYear) return false;
        const titles = [m.title, m.originalTitle].map(normalizeTitleKey).filter(Boolean);
        return titles.includes(normalizeTitleKey(part.title)) || (part.originalTitle && titles.includes(normalizeTitleKey(part.originalTitle)));
    }) || null;
}

// Status aller Filmreihen aus dem Cache berechnen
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
    return result.sort((a, b) => a.name.localeCompare(b.name, 'de-DE'));
}

function partLabel(part) {
    return `Teil ${part.partNumber}: ${part.title}${part.year ? ` (${part.year})` : ''}`;
}

// Abschnitt "Fehlende Teile von Filmreihen" rendern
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
        const msg = status.length > 0
            ? `✅ Alle erkannten Filmreihen in deiner Sammlung sind vollständig. (${status.length} ${status.length === 1 ? 'Reihe' : 'Reihen'} geprüft)`
            : (movies.length > 0
                ? 'Noch keine Filmreihen erkannt. Klicke auf „🔄 Filmreihen prüfen / aktualisieren“, um bestehende Filme mit TMDB abzugleichen.'
                : 'Alle erkannten Filmreihen in deiner Sammlung sind vollständig.');
        listEl.innerHTML = `<div class="series-empty">${escapeHtml(msg)}</div>`;
        return;
    }
    
    listEl.innerHTML = incomplete.map(s => {
        const ownedHtml = s.owned.map(({ part }) =>
            `<span class="part-badge owned">✓ ${escapeHtml(partLabel(part))}</span>`).join('') || '<span class="hint">–</span>';
        const missingHtml = s.missing.map(part =>
            `<span class="part-badge missing">✗ ${escapeHtml(partLabel(part))}
                <button type="button" class="btn btn-small btn-primary" onclick="addSeriesPart(${part.id}, this)">➕ Hinzufügen</button></span>`).join('');
        const upcomingHtml = s.upcoming.length
            ? `<div class="series-row"><span class="series-row-label">Noch nicht erschienen:</span><div class="series-parts">${s.upcoming.map(part =>
                `<span class="part-badge upcoming">⏳ ${escapeHtml(partLabel(part))}</span>`).join('')}</div></div>`
            : '';
        return `
            <div class="series-card">
                <div class="series-card-head">
                    <h3>${escapeHtml(s.name)}</h3>
                    <span class="progress-badge">${s.owned.length} von ${s.released.length} Teilen vorhanden</span>
                </div>
                <div class="series-row"><span class="series-row-label">Vorhandene Teile:</span><div class="series-parts">${ownedHtml}</div></div>
                <div class="series-row"><span class="series-row-label">Fehlende Teile:</span><div class="series-parts">${missingHtml}</div></div>
                ${upcomingHtml}
            </div>`;
    }).join('');
}

// Fehlende Filmreihen-Daten im Hintergrund nachladen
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

// "🔄 Filmreihen prüfen / aktualisieren"
async function scanSeriesImpl() {
    if (movies.length === 0) {
        showToast('Keine Filme in der Sammlung.');
        return;
    }
    const btn = document.getElementById('series-scan-btn');
    btn.disabled = true;
    const delay = parseInt(settings.requestDelayMs, 10) || 300;
    
    try {
        // 1. Filme ohne Filmreihen-Info mit TMDB abgleichen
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
        
        // 2. Alle Filmreihen frisch von TMDB laden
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

// Fehlenden Teil direkt zur Sammlung hinzufügen
async function addSeriesPart(tmdbId, btn) {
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
        applyFilters();
        showToast(`„${movie.title}“ hinzugefügt!`);
    } catch (e) {
        showToast(`Fehler: ${e.message}`);
        if (btn) { btn.disabled = false; btn.textContent = '➕ Hinzufügen'; }
    }
}

// Text für die Export-Spalte "Filmreihe / Serie (inkl. fehlende Teile)"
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

// 🔍 DTDD: IMDb-ID und englischen Titel über TMDB ermitteln, dann DoesTheDogDie über den Worker abfragen
async function lookupDtddImpl(index) {
    const movie = movies[index];
    if (!movie) return;
    showToast(`Suche „${movie.title}“ auf DoesTheDogDie…`);
    await resolveEnglishIds(movie, true);
    movie.dtddMediaId = null;
    const result = await fetchDtddTriggers(movie);
    applyDtddResult(movie, result);
    saveMovies(movies);
    applyFilters();
    showToast(result.found
        ? `${result.triggers.length} bestätigte Trigger geladen.`
        : (DTDD_STATUS_TEXT[result.reason] || 'Nicht auf DoesTheDogDie gefunden.'));
    openTriggerDialog(index);
}

function lookupDtdd(index) {
    return runTerminalAction('DTDD-Suche (Einzelfilm)', () => lookupDtddImpl(index));
}

// Restliche, noch nicht geprüfte Filme – höchstens bis zum verbleibenden Monatsbudget
async function checkRemainingMoviesImpl() {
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
    for (let i = 0; i < todo.length; i++) {
        updateProgress((i + 1) / todo.length);
        const result = await fetchDtddTriggers(todo[i]);
        if (['monthly_limit', 'rate_limited', 'proxy_unavailable'].includes(result.reason)) {
            stopReason = result.reason;
            break;
        }
        applyDtddResult(todo[i], result);
        checked++;
        saveMovies(movies);
        showToast(`Geprüft ${i + 1}/${todo.length}: ${todo[i].title}`);
    }
    hideProgress();
    saveMovies(movies);
    applyFilters();
    const left = Math.max(0, getDtddLimits().perMonth - getDtddUsage().count);
    showToast(`${checked} Filme geprüft${stopReason ? ` (abgebrochen: ${DTDD_STATUS_TEXT[stopReason]})` : ''}. Verbleibend diesen Monat: ${left} Anfragen.`);
}

function checkRemainingMovies() {
    return runTerminalAction('Restliche Filme prüfen', checkRemainingMoviesImpl);
}
