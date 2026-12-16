// Filmsammlung - API Wrapper mit verbesserter FSK-Erkennung

const GENRE_MAP = {
    'actionfilm': 'Action', 'abenteuerfilm': 'Abenteuer', 'animationsfilm': 'Animation',
    'zeichentrickfilm': 'Animation', 'komödie': 'Komödie', 'filmdrama': 'Drama',
    'drama': 'Drama', 'kriminalfilm': 'Krimi', 'horrorfilm': 'Horror', 'thriller': 'Thriller',
    'psychothriller': 'Thriller', 'science-fiction-film': 'Science-Fiction',
    'fantasyfilm': 'Fantasy', 'liebesfilm': 'Liebesfilm', 'romanze': 'Liebesfilm',
    'kriegsfilm': 'Krieg', 'western': 'Western', 'musikfilm': 'Musik', 'musical': 'Musical',
    'dokumentarfilm': 'Dokumentation', 'kinderfilm': 'Kinderfilm', 'familienfilm': 'Familie',
    'historienfilm': 'Historie', 'biografischer film': 'Biografie', 'mysteryfilm': 'Mystery',
    'superheldenfilm': 'Superhelden', 'tragikomödie': 'Tragikomödie', 'jugendfilm': 'Jugendfilm',
    'katastrophenfilm': 'Katastrophe', 'sportfilm': 'Sport', 'martial-arts-film': 'Martial Arts',
    'gangsterfilm': 'Krimi', 'neo-noir': 'Neo-Noir', 'film noir': 'Film noir',
    'slasher-film': 'Horror', 'splatterfilm': 'Horror', 'erotikfilm': 'Erotik',
    'heist-movie': 'Krimi', 'tv-film': 'TV-Film'
};

function normalizeGenre(genre) {
    genre = String(genre || '').trim();
    if (!genre) return '';
    const key = genre.toLowerCase().replace(/\s+/g, '-');
    if (GENRE_MAP[key]) return GENRE_MAP[key];
    return genre.charAt(0).toUpperCase() + genre.slice(1);
}

// FSK aus verschiedenen Quellen parsen
function parseFsk(text) {
    if (!text) return null;

    // "FSK 12", "FSK-12", "fsk 16" etc.
    let match = text.match(/FSK[\s\-]*(\d+)/i);
    if (match) return parseInt(match[1], 10);

    // "ab 12 Jahren", "ab 16" etc.
    match = text.match(/ab\s*(\d+)\s*Jahren?/i);
    if (match) {
        const age = parseInt(match[1], 10);
        if ([0, 6, 12, 16, 18].includes(age)) return age;
    }

    // Nur Zahl (z.B. aus Wikidata)
    match = text.match(/^(\d+)$/);
    if (match && [0, 6, 12, 16, 18].includes(parseInt(match[1], 10))) {
        return parseInt(match[1], 10);
    }

    return null;
}

// Stellt sicher, dass TMDB-Pfade immer mit /3/ beginnen (für den Cloudflare Worker)
function toTmdbV3Path(rawPath) {
    let path = String(rawPath || '').trim();
    path = path.replace(/^https?:\/\/api\.themoviedb\.org/i, '');
    if (!path.startsWith('/')) path = '/' + path;
    if (!path.startsWith('/3/')) {
        path = path === '/3' ? '/3/' : '/3' + path;
    }
    return path;
}

// TMDB Suche
async function searchTmdb(title) {

    try {
        const response = await fetch(tmdbUrl(toTmdbV3Path(`/search/movie?language=de-DE&query=${encodeURIComponent(title)}&include_adult=false`)));

        if (!response.ok) throw new Error(`TMDB API Fehler: ${response.status}`);

        const data = await response.json();

        if (data.results && data.results.length > 0) {
            return data.results[0];
        }
    } catch (e) {}

    return null;
}

// TMDB Film-Details mit FSK, IMDb-ID, Regie und Filmreihe (ein Request)
async function getMovieDetailsFromTmdb(movieId) {

    try {
        const response = await fetch(tmdbUrl(toTmdbV3Path(`/movie/${movieId}?language=de-DE&append_to_response=release_dates,external_ids,credits`)));
        if (!response.ok) throw new Error(`TMDB API Fehler: ${response.status}`);
        const details = await response.json();
        const releaseDates = details.release_dates;

        // FSK aus deutschen Release-Daten extrahieren (erste nicht-leere Freigabe)
        let fsk = 'unknown';
        if (releaseDates && releaseDates.results) {
            const deRelease = releaseDates.results.find(r => r.iso_3166_1 === 'DE');
            if (deRelease && deRelease.release_dates.length > 0) {
                const withCert = deRelease.release_dates.find(d => d.certification) || deRelease.release_dates[0];
                const cert = withCert.certification;
                if (cert) {
                    fsk = parseFsk(cert);
                    if (fsk === null) fsk = 'unknown';
                }
            }
        }

        const directors = ((details.credits && details.credits.crew) || [])
        .filter(c => c.job === 'Director')
        .map(c => c.name);
        const collection = details.belongs_to_collection;

        return {
            id: details.id,
            title: details.title,
            originalTitle: details.original_title,
            year: details.release_date ? parseInt(details.release_date.substring(0, 4), 10) : null,
            genres: (details.genres || []).map(g => g.name),
            director: [...new Set(directors)].join(', '),
            runtime: details.runtime,
            voteAverage: details.vote_average || 0,
            imdbId: details.imdb_id || (details.external_ids && details.external_ids.imdb_id) || null,
            collectionId: collection ? collection.id : null,
            collectionName: collection ? collection.name : null,
            posterUrl: details.poster_path ? `${TMDB_IMAGE_BASE}${details.poster_path}` : null,
            fsk: fsk,
            source: 'tmdb'
        };
    } catch (e) {}

    return null;
}

// ===== TMDB-Filmreihen (Collections) =====
const COLLECTION_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 Tage

function loadCollectionCache() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY_COLLECTIONS) || '{}') || {};
    } catch (e) {
        return {};
    }
}

function saveCollectionCache(cache) {
    try {
        localStorage.setItem(STORAGE_KEY_COLLECTIONS, JSON.stringify(cache));
    } catch (e) {
        console.warn('Konnte Filmreihen-Cache nicht speichern:', e);
    }
}

// Gecachte Filmreihe (ohne Netzwerk) – für synchrones Rendern
function getCachedCollection(collectionId) {
    if (!collectionId) return null;
    return loadCollectionCache()[collectionId] || null;
}

// Vollständige Filmreihe von TMDB holen, chronologisch sortieren, Teile nummerieren
async function fetchTmdbCollection(collectionId, forceRefresh = false) {
    if (!collectionId) return null;

    const cache = loadCollectionCache();
    const cached = cache[collectionId];
    if (cached && !forceRefresh && (Date.now() - (cached.fetchedAt || 0)) < COLLECTION_CACHE_TTL_MS) {
        return cached;
    }

    try {
        const response = await fetch(tmdbUrl(toTmdbV3Path(`/collection/${collectionId}?language=de-DE`)));
        if (!response.ok) throw new Error(`TMDB API Fehler: ${response.status}`);
        const data = await response.json();

        const sorted = (data.parts || []).slice().sort((a, b) => {
            // Ohne Datum ans Ende
            if (!a.release_date && !b.release_date) return 0;
            if (!a.release_date) return 1;
            if (!b.release_date) return -1;
            return a.release_date.localeCompare(b.release_date);
        });

        const collection = {
            id: data.id,
            name: data.name,
            fetchedAt: Date.now(),
            parts: sorted.map((p, i) => ({
                partNumber: i + 1,
                id: p.id,
                title: p.title,
                originalTitle: p.original_title || '',
                releaseDate: p.release_date || '',
                year: p.release_date ? parseInt(p.release_date.substring(0, 4), 10) : null,
                                         posterUrl: p.poster_path ? `${TMDB_IMAGE_BASE}${p.poster_path}` : null
            }))
        };

        cache[collectionId] = collection;
        saveCollectionCache(cache);
        return collection;
    } catch (e) {
        console.warn('Filmreihe konnte nicht geladen werden:', e.message);
        return cached || null;
    }
}

// ===== DoesTheDogDie-Triggerwarnungen =====
function buildDtddSearchUrl(title) {
    return `${DTDD_BASE_URL}/dddsearch?q=${encodeURIComponent(title || '')}`;
}

// DoesTheDogDie direkt aus dem Browser (optional über CORS-Proxy aus den Einstellungen)
function dtddUrl(path) {
    return DTDD_WORKER_URL + encodeURIComponent(`${DTDD_BASE_URL}${path}`);
}

// ----- DoesTheDogDie-Rate-Limit: max. X Anfragen/Minute, Y Anfragen/Monat (Zähler in localStorage) -----
const DTDD_USAGE_KEY = 'filmsammlung_dtdd_usage';
let lastDtddRequestAt = 0;

function getDtddLimits() {
    return {
        perMinute: Math.max(1, parseInt(settings.dtddRequestsPerMinute, 10) || 10),
        perMonth: Math.max(1, parseInt(settings.dtddRequestsPerMonth, 10) || 1000)
    };
}

function currentMonthKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getDtddUsage() {
    let u = null;
    try { u = JSON.parse(localStorage.getItem(DTDD_USAGE_KEY) || 'null'); } catch (e) {}
    if (!u || u.month !== currentMonthKey()) u = { month: currentMonthKey(), count: 0 };
    return u;
}

function countDtddRequest() {
    const u = getDtddUsage();
    u.count += 1;
    try { localStorage.setItem(DTDD_USAGE_KEY, JSON.stringify(u)); } catch (e) {}
    updateDtddUsageStatus();
}

function resetDtddUsage() {
    try { localStorage.removeItem(DTDD_USAGE_KEY); } catch (e) {}
    updateDtddUsageStatus();
    showToast('DoesTheDogDie-Monatszähler zurückgesetzt');
}

function updateDtddUsageStatus() {
    const el = document.getElementById('dtdd-usage-status');
    if (!el) return;
    const u = getDtddUsage();
    const L = getDtddLimits();
    const remaining = Math.max(0, L.perMonth - u.count);
    const info = Object.entries(apiRateInfo).map(([k, v]) => `${k}: ${v}`).join(' | ');
    el.textContent = `Verbleibend diesen Monat: ${remaining} von ${L.perMonth} Anfragen (verbraucht: ${u.count}) · max. ${L.perMinute} pro Minute` +
    (remaining === 0 ? ' – Monatslimit erreicht.' : '') +
    (info ? `\nRate-Limit-Info: ${info}` : '');
    el.style.color = remaining === 0 ? 'var(--danger, #c0392b)' : '';
}

const sleepMs = ms => new Promise(r => setTimeout(r, ms));

// Einzige Stelle, über die DoesTheDogDie angefragt wird. Immer über den Proxy, mit X-API-KEY.
async function dtddGet(path) {
    const limits = getDtddLimits();
    if (getDtddUsage().count >= limits.perMonth) {
        throw Object.assign(new Error('monthly_limit'), { code: 'monthly_limit' });
    }
    // Pacing: gleichmäßiger Abstand zwischen den Anfragen (bei 10/min ca. 6 s)
    const wait = lastDtddRequestAt + 60000 / limits.perMinute - Date.now();
    if (wait > 0) await sleepMs(wait);

    for (let attempt = 0; attempt < 2; attempt++) {
        lastDtddRequestAt = Date.now();
        countDtddRequest();
        const res = await fetch(dtddUrl(path), { headers: { Accept: 'application/json' } });
        if (res.status === 429) {
            if (attempt === 0) {
                const ra = parseFloat(res.headers.get('Retry-After'));
                await sleepMs((isFinite(ra) ? ra : 60) * 1000);
                continue;
            }
            throw Object.assign(new Error('rate_limited'), { code: 'rate_limited' });
        }
        if (res.status === 401 || res.status === 403) throw Object.assign(new Error('unauthorized'), { code: 'invalid_api_key' });
        if (!res.ok) throw new Error(`DTDD ${res.status}`);
        return res.json();
    }
}

// Bevorzugt Filme, dann passendes Jahr
function dtddPickItem(items, year) {
    if (!Array.isArray(items) || items.length === 0) return null;
    const typeOf = i => (typeof i?.itemType === 'string' ? i.itemType : (i?.itemType?.name || '')).toLowerCase();
    const movies = items.filter(i => /movie|film/.test(typeOf(i)));
    const pool = movies.length ? movies : items;
    if (year) {
        const exact = pool.find(i => parseInt(i.releaseYear, 10) === year);
        if (exact) return exact;
    }
    return pool[0];
}

// IMDb-ID und englischen Titel über TMDB (en-US) ermitteln; force = immer neu abfragen
async function resolveEnglishIds(movie, force = false) {
    if (!movie.id || (!force && movie.imdbId && movie.englishTitle)) return;
    try {
        const r = await fetch(tmdbUrl(toTmdbV3Path(`/movie/${movie.id}?language=en-US&append_to_response=external_ids`)));
        if (r.ok) {
            const d = await r.json();
            movie.imdbId = d.imdb_id || (d.external_ids && d.external_ids.imdb_id) || movie.imdbId || null;
            movie.englishTitle = d.title || movie.englishTitle || null;
        }
    } catch (e) { /* ohne TMDB-Daten weiter */ }
}

// Zuletzt gesehene Rate-Limit-Header je Dienst (nur wenn der Worker sie freigibt)
let apiRateInfo = {};
function recordRateHeaders(source, res) {
    const parts = [];
    for (const name of ['x-ratelimit-limit', 'x-ratelimit-remaining', 'x-ratelimit-reset', 'retry-after']) {
        const v = res.headers.get(name);
        if (v) parts.push(`${name}=${v}`);
    }
    if (parts.length) apiRateInfo[source] = `${parts.join(', ')} (${new Date().toLocaleTimeString('de-DE')})`;
    updateDtddUsageStatus();
}

// Triggerwarnungen laden. Suchreihenfolge: IMDb-ID → englischer Titel → Originaltitel (nie der deutsche Titel).
async function fetchDtddTriggers(movie) {
    const base = {
        found: false,
        mediaId: null,
        url: null,
        searchUrl: buildDtddSearchUrl(movie.englishTitle || movie.originalTitle || movie.title),
        triggers: [],
        reason: 'error',
        fetchedAt: new Date().toISOString()
    };

    try {

        await resolveEnglishIds(movie);

        let mediaId = movie.dtddMediaId || null;
        if (!mediaId) {
            let item = null;
            if (movie.imdbId) {
                const data = await dtddGet(`/dddsearch?imdb=${encodeURIComponent(movie.imdbId)}`).catch(e => {
                    if (e.code) throw e;
                    return null;
                });
                item = dtddPickItem(data?.items, movie.year);
            }
            const enTitle = movie.englishTitle || movie.originalTitle || movie.title || '';
            if (!item && enTitle) {
                item = dtddPickItem((await dtddGet(`/dddsearch?q=${encodeURIComponent(enTitle)}`))?.items, movie.year);
            }
            if (!item && movie.originalTitle && movie.originalTitle !== enTitle) {
                item = dtddPickItem((await dtddGet(`/dddsearch?q=${encodeURIComponent(movie.originalTitle)}`))?.items, movie.year);
            }
            if (!item) return { ...base, reason: 'not_found' };
            mediaId = String(item.id);
        }

        const media = await dtddGet(`/media/${encodeURIComponent(mediaId)}`);
        const stats = Array.isArray(media?.topicItemStats) ? media.topicItemStats : [];
        const triggers = stats
        .filter(s => Number(s.yesSum || 0) > Number(s.noSum || 0))
        .map(s => {
            const topic = s.topic || {};
            const comments = Array.isArray(s.comments) ? s.comments : [];
            const top = comments
            .filter(c => c && c.comment)
            .sort((a, b) => Number(b.voteSum || 0) - Number(a.voteSum || 0))[0];
            const enName = topic.doesName || topic.smmwDescription || topic.name || '';
            const enQuestion = topic.name || '';
            const enShort = topic.smmwDescription || '';
            const tr = translateDtddTopic(enShort, enName, enQuestion);
            return {
                topicId: topic.id ?? s.topicId ?? null,
                enName: enName || enQuestion || enShort,
                deName: tr.de,
                translated: tr.translated,
                yesVotes: Number(s.yesSum || 0),
             noVotes: Number(s.noSum || 0),
             comment: (top?.comment || s.comment || '').toString().slice(0, 500),
             enabled: true
            };
        });

        return {
            ...base,
            found: true,
            mediaId: Number(mediaId) || mediaId,
            url: `${DTDD_BASE_URL}/media/${mediaId}`,
            triggers,
            reason: 'ok'
        };
    } catch (e) {
        // CORS-Fehler oder Netzwerkfehler zeigen sich als TypeError
        const reason = e.code || (e instanceof TypeError ? 'proxy_unavailable' : 'error');
        return { ...base, reason };
    }
}

function applyDtddResult(movie, result) {
    const disabled = new Set((movie.dtddTriggers || []).filter(t => t.enabled === false).map(t => String(t.topicId)));
    movie.dtddTriggers = result.triggers.map(t => ({ ...t, enabled: !disabled.has(String(t.topicId)) }));
    movie.dtddMediaId = result.mediaId;
    movie.dtddUrl = result.url;
    movie.dtddSearchUrl = result.searchUrl;
    movie.dtddStatus = result.reason;
    movie.dtddFetchedAt = result.fetchedAt;
    return movie;
}

// Deutsche Wikipedia API - Artikel suchen und FSK aus Infobox extrahieren
async function getFskFromGermanWikipedia(title) {
    try {
        // Suche nach deutschem Wikipedia-Artikel
        const searchUrl = `https://de.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(title)}&srlimit=5&format=json&origin=*`;
        const searchResponse = await fetch(searchUrl);
        const searchData = await searchResponse.json();

        if (!searchData.query || !searchData.query.search.length) {
            return null;
        }

        // Ersten Treffer verwenden
        const articleTitle = searchData.query.search[0].title;

        // Artikelinhalt abrufen (nur Infobox)
        const contentUrl = `https://de.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(articleTitle)}&prop=text&format=json&origin=*`;
        const contentResponse = await fetch(contentUrl);
        const contentData = await contentResponse.json();

        if (!contentData.parse || !contentData.parse.text) {
            return null;
        }

        const html = contentData.parse.text['*'];

        // FSK aus HTML extrahieren (verschiedene Formate)
        let fsk = parseFsk(html);

        if (fsk !== null) {
            return fsk;
        }

        // Alternative: Suche nach "Altersfreigabe" im Artikeltext
        const ageMatch = html.match(/Altersfreigabe[^<]*?(\d+)/i);
        if (ageMatch) {
            const age = parseInt(ageMatch[1], 10);
            if ([0, 6, 12, 16, 18].includes(age)) return age;
        }

    } catch (e) {
        console.warn('Wikipedia FSK-Suche fehlgeschlagen:', e.message);
    }

    return null;
}

// Wikidata Suche (als letzte Option)
async function searchWikidata(title) {
    let year = null;
    const yearMatch = title.match(/\((\d{4})\)/);
    if (yearMatch) {
        year = parseInt(yearMatch[1], 10);
        title = title.replace(/\s*\(\d{4}\)\s*/, '').trim();
    }

    const query = `
    PREFIX schema: <http://schema.org/>
    PREFIX wd: <http://www.wikidata.org/entity/>
    PREFIX wdt: <http://www.wikidata.org/prop/direct/>

    SELECT DISTINCT ?item ?itemLabel ?publicationDate WHERE {
        ?item wdt:P31/wdt:P279* wd:Q11424 ;
        schema:name "${title}"@de .
        OPTIONAL { ?item wdt:P577 ?publicationDate . }
    } LIMIT 5
    `;

    try {
        const response = await fetch(WIKIDATA_SPARQL, {
            method: 'POST',
            headers: {
                'Accept': 'application/sparql-results+json',
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: `query=${encodeURIComponent(query)}&format=json`
        });

        if (!response.ok) throw new Error(`Wikidata API Fehler: ${response.status}`);

        const data = await response.json();

        if (data.results && data.results.bindings.length > 0) {
            return data.results.bindings[0];
        }
    } catch (e) {}

    return null;
}

// Wikidata Film-Details
async function getMovieDetailsFromWikidata(itemId) {
    const query = `
    PREFIX wdt: <http://www.wikidata.org/prop/direct/>
    PREFIX wd: <http://www.wikidata.org/entity/>
    PREFIX schema: <http://schema.org/>

    SELECT ?title ?originalTitle ?publicationDate ?directorLabel ?genreLabel
    ?runtime ?posterUrl WHERE {
        VALUES ?item { wd:${itemId} }

        OPTIONAL { ?item schema:name ?title . FILTER(lang(?title) = "de") }
        OPTIONAL { ?item wdt:P1476 ?originalTitle . }
        OPTIONAL { ?item wdt:P577 ?publicationDate . }
        OPTIONAL {
            ?item wdt:P57 ?director .
            SERVICE wikibase:label { bd:serviceParam wikibase:language "de" . }
        }
        OPTIONAL {
            ?item wdt:P136 ?genre .
            SERVICE wikibase:label { bd:serviceParam wikibase:language "de" . }
        }
        OPTIONAL { ?item wdt:P2047 ?runtime . }
        OPTIONAL { ?item wdt:P18 ?posterUrl . }
    }
    `;

    try {
        const response = await fetch(WIKIDATA_SPARQL, {
            method: 'POST',
            headers: {
                'Accept': 'application/sparql-results+json',
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: `query=${encodeURIComponent(query)}&format=json`
        });

        if (!response.ok) throw new Error(`Wikidata API Fehler: ${response.status}`);

        const data = await response.json();

        if (data.results && data.results.bindings.length > 0) {
            const binding = data.results.bindings[0];

            const genres = [];
            if (binding.genreLabel) {
                for (const g of Object.values(binding.genreLabel)) {
                    const normalized = normalizeGenre(g.value);
                    if (normalized && !genres.includes(normalized)) {
                        genres.push(normalized);
                    }
                }
            }

            return {
                id: itemId,
                title: binding.title ? binding.title.value : '',
                originalTitle: binding.originalTitle ? binding.originalTitle.value : '',
                year: binding.publicationDate ? parseInt(binding.publicationDate.value.substring(0, 4), 10) : null,
                director: binding.directorLabel ? Object.values(binding.directorLabel)[0].value : '',
                genres: genres,
                runtime: binding.runtime ? Math.round(parseFloat(binding.runtime.value)) : null,
                posterUrl: binding.posterUrl ? binding.posterUrl.value : null,
                fsk: 'unknown', // Wird separat von Wikipedia geholt
                source: 'wikidata'
            };
        }
    } catch (e) {}

    return null;
}

// Hauptfunktion: Film suchen mit verbesserter FSK-Erkennung
async function fetchMovie(title) {
    let movie = null;
    const metadataSource = settings.metadataSource;

    // 1. TMDB versuchen (wenn Schlüssel vorhanden und Quelle erlaubt)
    if ((metadataSource === 'auto' || metadataSource === 'tmdb')) {
        const tmdbResult = await searchTmdb(title);
        if (tmdbResult) {
            movie = await getMovieDetailsFromTmdb(tmdbResult.id);
        }
    }

    // 2. Falls TMDB nicht funktioniert oder Wikidata bevorzugt, Wikidata für Basisdaten
    if (!movie && (metadataSource === 'auto' || metadataSource === 'wikidata')) {
        const wikidataResult = await searchWikidata(title);
        if (wikidataResult && wikidataResult.item) {
            const itemId = wikidataResult.item.value.split('/').pop();
            movie = await getMovieDetailsFromWikidata(itemId);
        }
    }

    // 3. FSK von deutscher Wikipedia holen (zuverlässigste Quelle!)
    if (movie && movie.fsk === 'unknown') {
        const wikiFsk = await getFskFromGermanWikipedia(title);
        if (wikiFsk !== null) {
            movie.fsk = wikiFsk;
            movie.source = `${movie.source}+wikipedia`;
        }
    }

    // 4. DoesTheDogDie-Trigger laden (blockiert nie)
    if (movie) {
        applyDtddResult(movie, await fetchDtddTriggers(movie));
    }

    // 5. Falls alles fehlschlägt, Basis-Objekt zurückgeben
    if (!movie) {
        return {
            id: null,
            title: title,
            year: null,
            fsk: 'unknown',
            genres: [],
            director: '',
            runtime: null,
            posterUrl: null,
            dtddTriggers: [],
            dtddSearchUrl: buildDtddSearchUrl(title),
            source: 'manual'
        };
    }

    return movie;
}

// Mehrere Filme parallel suchen
async function fetchMovies(titles, onProgress) {
    const results = [];

    for (let i = 0; i < titles.length; i++) {
        if (onProgress) {
            onProgress(i + 1, titles.length, titles[i]);
        }

        try {
            const movie = await fetchMovie(titles[i]);
            results.push(movie);
        } catch (error) {
            console.error(`Fehler bei "${titles[i]}":`, error);
            results.push({
                id: null,
                title: titles[i],
                year: null,
                fsk: 'unknown',
                genres: [],
                director: '',
                runtime: null,
                posterUrl: null,
                source: 'error',
                error: error.message
            });
        }

        // Kurze Pause um Rate-Limits zu vermeiden (konfigurierbar)
        if (i < titles.length - 1) {
            const delay = parseInt(settings.requestDelayMs, 10);
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }

    return results;
}

function getAllGenres() {
    const genreNames = Object.values(GENRE_MAP);
    return [...new Set(genreNames)].sort();
}

async function testApiConnection() {
    try {
        // TMDB Test (falls Schlüssel vorhanden)
        {
            const response = await fetch(tmdbUrl(toTmdbV3Path(`/configuration`)));
            if (response.ok) {
                showToast('TMDB-Verbindung erfolgreich!');
                return true;
            }
        }

        // Wikipedia Test (immer verfügbar)
        const response = await fetch('https://de.wikipedia.org/w/api.php?action=query&meta=siteinfo&siprop=servername&format=json&origin=*');
        if (response.ok) {
            showToast('Wikipedia-Verbindung erfolgreich!');
            return true;
        }
    } catch (e) {}

    showToast('API-Verbindung fehlgeschlagen');
    return false;
}
