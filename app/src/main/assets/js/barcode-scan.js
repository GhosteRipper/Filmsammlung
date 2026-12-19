// Filmsammlung - Universal Barcode & QR-Code Scanner
// Unterstuetzt EAN-13, EAN-8, UPC, QR-Codes, Code 128 und alle gaengigen Barcode-Formate.
// Offline-faehig, ohne native .so-Bibliotheken (16 KB Page-Size sicher) und ohne Kamera-Berechtigung via Google Play Services.

const STORAGE_KEY_EAN_MAP = 'filmsammlung_ean_map_v1';
const STORAGE_KEY_BATCH_MODE = 'filmsammlung_barcode_batch_mode_v1';

let currentBarcodeContext = null;
let batchScanSessionCount = 0;
let isBatchModeEnabled = false;

function loadEanMap() {
    try {
        const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY_EAN_MAP) || '{}');
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
        return {};
    }
}

function saveEanMapping(code, title) {
    const rawKey = String(code || '').trim();
    const cleanTitle = String(title || '').trim();
    if (!rawKey || !cleanTitle) return;

    const map = loadEanMap();
    map[rawKey] = cleanTitle;

    const digitsOnly = rawKey.replace(/\D/g, '');
    if (digitsOnly.length >= 8) {
        map[digitsOnly] = cleanTitle;
    }

    try {
        localStorage.setItem(STORAGE_KEY_EAN_MAP, JSON.stringify(map));
    } catch (e) {}
}

function exportEanMap() {
    return loadEanMap();
}

function importEanMap(incoming) {
    if (!incoming || typeof incoming !== 'object') return 0;
    const current = loadEanMap();
    let addedCount = 0;
    for (const [key, title] of Object.entries(incoming)) {
        const cleanK = String(key || '').trim();
        const cleanT = String(title || '').trim();
        if (!cleanK || !cleanT) continue;
        if (!current[cleanK]) {
            current[cleanK] = cleanT;
            addedCount++;
        }
    }
    if (addedCount > 0) {
        try {
            localStorage.setItem(STORAGE_KEY_EAN_MAP, JSON.stringify(current));
        } catch (e) {}
    }
    return addedCount;
}

function loadBatchModePref() {
    try {
        return localStorage.getItem(STORAGE_KEY_BATCH_MODE) === 'true';
    } catch (e) {
        return false;
    }
}

function toggleBarcodeBatchMode(enabled) {
    isBatchModeEnabled = !!enabled;
    try {
        localStorage.setItem(STORAGE_KEY_BATCH_MODE, isBatchModeEnabled ? 'true' : 'false');
    } catch (e) {}
    updateBatchModeUI();
}

function updateBatchModeUI() {
    const toggle = document.getElementById('barcode-batch-mode-toggle');
    const counter = document.getElementById('barcode-batch-counter');
    const submitBtn = document.getElementById('barcode-btn-submit');
    const cancelBtn = document.getElementById('barcode-btn-cancel');

    const tr = (key, fallback, vars) => (typeof t === 'function' ? t(key, fallback, vars) : fallback);

    if (toggle) toggle.checked = isBatchModeEnabled;

    if (counter) {
        if (isBatchModeEnabled && batchScanSessionCount > 0) {
            counter.style.display = 'inline-block';
            counter.textContent = tr('barcode_batch_scanned', `${batchScanSessionCount} gescannt`, { count: batchScanSessionCount });
        } else {
            counter.style.display = 'none';
        }
    }

    if (submitBtn) {
        submitBtn.textContent = isBatchModeEnabled
            ? tr('barcode_submit_batch', '🎬 Speichern & Weiter')
            : tr('barcode_submit_single', '🎬 Film hinzufügen');
    }

    if (cancelBtn) {
        cancelBtn.textContent = (isBatchModeEnabled && batchScanSessionCount > 0)
            ? tr('barcode_cancel_finish', 'Fertig / Beenden')
            : tr('btn_cancel', 'Abbrechen');
    }
}

function cleanBarcodeTitle(raw) {
    if (!raw) return '';
    let cleaned = String(raw)
        .replace(/\s*[\[(](?:blu[-\s]?ray|dvd|4k|uhd|3d|steelbook|mediabook|digipack|collector'?s?\s*edition|special\s*edition|limited\s*edition|fsk\s*\d+|pal|region\s*[a-c0-9]|import|uk\s*import|de|uncut|remastered)[^\])]*[\])]/gi, '')
        .replace(/\b(?:blu[-\s]?ray|dvd|4k\s*uhd|uhd|ultra\s*hd|steelbook|mediabook|digipack|remastered|director'?s\s*cut|extended\s*edition|uncut|fsk\s*\d+)\b/gi, '')
        .replace(/\s{2,}/g, ' ')
        .replace(/[-–—:|/\s]+$/, '')
        .trim();

    if (typeof toSwissGerman === 'function') {
        cleaned = toSwissGerman(cleaned);
    }
    return cleaned;
}

// Schnelle, kostenlose Online-Suche ueber offene Datenbanken (CORS-sicher & Timeout-geschuetzt)
async function lookupBarcodeOnline(code) {
    if (navigator.onLine === false) return null;
    const cleanDigits = String(code || '').replace(/\D/g, '');
    if (!cleanDigits || cleanDigits.length < 8) return null;

    // 1. Open Products Facts
    try {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 3500) : null;
        const res = await fetch(
            `https://world.openproductsfacts.org/api/v0/product/${encodeURIComponent(cleanDigits)}.json`,
            controller ? { signal: controller.signal } : undefined
        );
        if (timer) clearTimeout(timer);
        if (res.ok) {
            const data = await res.json();
            if (data && data.status === 1 && data.product) {
                const p = data.product;
                const name = p.product_name_de || p.product_name || p.product_name_en || p.title;
                if (name) {
                    const cleaned = cleanBarcodeTitle(name);
                    if (cleaned) return cleaned;
                }
            }
        }
    } catch (e) {}

    // 2. Open Food / Retail Facts (einige Boxsets/Promos sind dort gelistet)
    try {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 3500) : null;
        const res = await fetch(
            `https://world.openfoodfacts.org/api/v0/product/${encodeURIComponent(cleanDigits)}.json`,
            controller ? { signal: controller.signal } : undefined
        );
        if (timer) clearTimeout(timer);
        if (res.ok) {
            const data = await res.json();
            if (data && data.status === 1 && data.product) {
                const name = data.product.product_name_de || data.product.product_name || data.product.product_name_en;
                if (name) {
                    const cleaned = cleanBarcodeTitle(name);
                    if (cleaned) return cleaned;
                }
            }
        }
    } catch (e) {}

    return null;
}

// Loest QR-Codes, URLs, IMDb- und TMDB-Links intelligent zu einem Filmtitel auf
async function resolveQrOrTextContent(raw) {
    const text = String(raw || '').trim();
    if (!text) return null;

    // A) IMDb-Link oder IMDb-ID (z. B. tt0111161 oder https://www.imdb.com/title/tt0111161/)
    const imdbMatch = text.match(/(tt\d{7,8})/i);
    if (imdbMatch && typeof workerFetch === 'function' && typeof tmdbUrl === 'function' && typeof toTmdbV3Path === 'function') {
        try {
            const imdbId = imdbMatch[1].toLowerCase();
            const resp = await workerFetch(tmdbUrl(toTmdbV3Path(`/find/${imdbId}?external_source=imdb_id`)));
            if (resp.ok) {
                const data = await resp.json();
                const hit = (data.movie_results && data.movie_results[0]) || (data.tv_results && data.tv_results[0]);
                if (hit) {
                    const title = hit.title || hit.name;
                    const year = (hit.release_date || hit.first_air_date || '').slice(0, 4);
                    return year ? `${title} (${year})` : title;
                }
            }
        } catch (e) {}
    }

    // B) TMDB-Link (z. B. https://www.themoviedb.org/movie/278-the-shawshank-redemption)
    const tmdbMatch = text.match(/themoviedb\.org\/movie\/(\d+)/i);
    if (tmdbMatch && typeof workerFetch === 'function' && typeof tmdbUrl === 'function' && typeof toTmdbV3Path === 'function') {
        try {
            const tmdbId = tmdbMatch[1];
            const resp = await workerFetch(tmdbUrl(toTmdbV3Path(`/movie/${tmdbId}?language=de-DE`)));
            if (resp.ok) {
                const details = await resp.json();
                if (details && details.title) {
                    const year = (details.release_date || '').slice(0, 4);
                    return year ? `${details.title} (${year})` : details.title;
                }
            }
        } catch (e) {}
    }

    // C) Allgemeiner URL: Slug oder Query-Parameter extrahieren
    if (/^https?:\/\//i.test(text)) {
        try {
            const urlObj = new URL(text);
            const titleParam = urlObj.searchParams.get('title') || urlObj.searchParams.get('q') || urlObj.searchParams.get('name');
            if (titleParam) {
                return cleanBarcodeTitle(decodeURIComponent(titleParam));
            }
            const pathParts = urlObj.pathname.split('/').filter(Boolean);
            const lastPart = pathParts[pathParts.length - 1];
            if (lastPart && !/^\d+$/.test(lastPart) && !lastPart.includes('.')) {
                const candidate = decodeURIComponent(lastPart).replace(/[-_+]/g, ' ');
                if (candidate.length > 2) return cleanBarcodeTitle(candidate);
            }
        } catch (e) {}
        return null;
    }

    // D) Reiner Text aus QR-Code (z. B. direkt der Filmtitel)
    if (!/^\d+$/.test(text) && text.length >= 2) {
        return cleanBarcodeTitle(text);
    }

    return null;
}

function isBarcodeScannerAvailable() {
    return !!(window.AndroidBarcodeBridge && typeof window.AndroidBarcodeBridge.scanBarcode === 'function');
}

function startBarcodeScan() {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;

    if (isBarcodeScannerAvailable()) {
        try {
            window.AndroidBarcodeBridge.scanBarcode();
            return;
        } catch (e) {
            console.error('Barcode scanner start error:', e);
        }
    }

    // Fallback fuer Browser / Desktop: Dialog fuer manuelle Barcode-Eingabe oeffnen
    openBarcodeDialog('', 'Barcode / QR-Code');
}

function openBarcodeDialog(code, formatName) {
    const raw = String(code || '').trim();
    const fmt = String(formatName || 'Barcode').trim();
    const digitsOnly = raw.replace(/\D/g, '');
    const lookupKey = digitsOnly.length >= 8 ? digitsOnly : raw;

    currentBarcodeContext = {
        raw: raw,
        format: fmt,
        lookupKey: lookupKey,
        digitsOnly: digitsOnly
    };

    isBatchModeEnabled = loadBatchModePref();

    const dialog = document.getElementById('barcode-dialog');
    const formatEl = document.getElementById('barcode-result-format');
    const codeEl = document.getElementById('barcode-result-code');
    const statusEl = document.getElementById('barcode-result-status');
    const inputEl = document.getElementById('barcode-title-input');
    const copyBtn = document.getElementById('barcode-btn-copy');

    if (formatEl) formatEl.textContent = fmt || 'Barcode';
    if (codeEl) codeEl.textContent = raw || '(Kein Code eingegeben)';
    if (copyBtn) copyBtn.style.display = raw ? 'inline-flex' : 'none';

    updateBatchModeUI();

    // Pruefen, ob der Code bereits im lokalen Speicher gemappt ist
    const map = loadEanMap();
    let cachedTitle = (lookupKey && map[lookupKey]) || (digitsOnly && map[digitsOnly]) || (raw && map[raw]) || '';

    if (inputEl) {
        inputEl.value = cachedTitle || '';
        setTimeout(() => {
            inputEl.focus();
            if (inputEl.value) inputEl.select();
        }, 80);
    }

    if (cachedTitle) {
        if (statusEl) {
            statusEl.textContent = '✓ Aus deinem lokalen Barcode-Speicher gefunden.';
            statusEl.style.color = 'var(--success, #10b981)';
        }
    } else if (raw) {
        if (statusEl) {
            statusEl.textContent = 'Suche Filmtitel online...';
            statusEl.style.color = 'var(--text-muted)';
        }
        // Asynchrone Suche (blockiert den Dialog nicht)
        (async () => {
            let foundTitle = null;

            // Zuerst QR-/Link-Aufloesung pruefen
            if (fmt.toLowerCase().includes('qr') || raw.startsWith('http') || raw.startsWith('tt')) {
                foundTitle = await resolveQrOrTextContent(raw);
            }

            // Dann offene Produktdatenbanken fuer EAN/UPC pruefen
            if (!foundTitle && digitsOnly.length >= 8) {
                foundTitle = await lookupBarcodeOnline(digitsOnly);
            }

            // Falls inzwischen nichts Manuelles eingetippt wurde, Feld befuellen
            if (currentBarcodeContext && currentBarcodeContext.raw === raw) {
                if (foundTitle) {
                    if (inputEl && !inputEl.value.trim()) {
                        inputEl.value = foundTitle;
                        inputEl.select();
                    }
                    if (statusEl) {
                        statusEl.textContent = '✓ Filmtitel online gefunden.';
                        statusEl.style.color = 'var(--success, #10b981)';
                    }
                } else {
                    if (statusEl) {
                        statusEl.textContent = 'Kein Treffer in freien Datenbanken. Klicke auf „In Google suchen“, um den Titel sofort zu finden.';
                        statusEl.style.color = 'var(--text-muted)';
                    }
                }
            }
        })();
    } else {
        if (statusEl) {
            statusEl.textContent = 'Gib einen Barcode, EAN oder Filmtitel ein:';
            statusEl.style.color = 'var(--text-muted)';
        }
    }

    if (dialog && typeof dialog.showModal === 'function') {
        dialog.showModal();
    } else if (dialog) {
        dialog.classList.add('open');
    }
}

function closeBarcodeDialog() {
    const dialog = document.getElementById('barcode-dialog');
    if (dialog && typeof dialog.close === 'function') {
        dialog.close();
    } else if (dialog) {
        dialog.classList.remove('open');
    }

    if (batchScanSessionCount > 0) {
        if (typeof showToast === 'function') {
            showToast(`Stapel-Scan beendet: ${batchScanSessionCount} Filme erfasst.`);
        }
        batchScanSessionCount = 0;
    }

    currentBarcodeContext = null;
    updateBatchModeUI();
}

function searchBarcodeOnGoogle() {
    const code = (currentBarcodeContext && currentBarcodeContext.raw) || '';
    const query = code || (document.getElementById('barcode-title-input')?.value || '').trim();
    if (!query) {
        if (typeof showToast === 'function') showToast('Kein Barcode zum Suchen vorhanden.');
        return;
    }
    if (window.AndroidBarcodeBridge && typeof window.AndroidBarcodeBridge.openWebSearch === 'function') {
        window.AndroidBarcodeBridge.openWebSearch(query);
    } else {
        window.open(`https://www.google.com/search?q=${encodeURIComponent(query)}`, '_blank');
    }
}

function searchBarcodeOnAmazon() {
    const code = (currentBarcodeContext && currentBarcodeContext.raw) || '';
    const query = code || (document.getElementById('barcode-title-input')?.value || '').trim();
    if (!query) {
        if (typeof showToast === 'function') showToast('Kein Barcode zum Suchen vorhanden.');
        return;
    }
    window.open(`https://www.amazon.de/s?k=${encodeURIComponent(query)}`, '_blank');
}

function copyBarcodeResultCode() {
    const code = (currentBarcodeContext && currentBarcodeContext.raw) || '';
    if (!code) return;

    if (window.AndroidBarcodeBridge && typeof window.AndroidBarcodeBridge.copyToClipboard === 'function') {
        window.AndroidBarcodeBridge.copyToClipboard(code);
        return;
    }

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(code).then(() => {
            if (typeof showToast === 'function') showToast('Code in Zwischenablage kopiert.');
        }).catch(() => {});
    }
}

async function pasteBarcodeTitle() {
    const input = document.getElementById('barcode-title-input');
    if (!input) return;

    try {
        if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
            const clipText = await navigator.clipboard.readText();
            if (clipText && clipText.trim()) {
                input.value = cleanBarcodeTitle(clipText.trim());
                input.focus();
                if (typeof showToast === 'function') showToast('Aus Zwischenablage eingefügt.');
                return;
            }
        }
    } catch (e) {}

    input.focus();
    if (typeof showToast === 'function') showToast('Feld angetippt – bitte Text einfügen.');
}

async function confirmBarcodeMovie() {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;

    const input = document.getElementById('barcode-title-input');
    const finalTitle = String(input ? input.value : '').trim();

    if (!finalTitle) {
        if (typeof showToast === 'function') showToast('Bitte gib einen Filmtitel ein.');
        if (input) input.focus();
        return;
    }

    const scannedRaw = currentBarcodeContext ? currentBarcodeContext.raw : '';
    const scannedDigits = currentBarcodeContext ? currentBarcodeContext.digitsOnly : '';

    // Barcode -> Filmtitel lokal fuer die Zukunft speichern
    if (scannedRaw) {
        saveEanMapping(scannedRaw, finalTitle);
    }
    if (scannedDigits) {
        saveEanMapping(scannedDigits, finalTitle);
    }

    // Dialog schliessen
    const dialog = document.getElementById('barcode-dialog');
    if (dialog && typeof dialog.close === 'function') {
        dialog.close();
    } else if (dialog) {
        dialog.classList.remove('open');
    }
    currentBarcodeContext = null;

    // Filmtitel in das Haupt-Eingabefeld uebernehmen
    const titlesArea = document.getElementById('titles-input');
    if (titlesArea) {
        const existing = titlesArea.value.trim();
        titlesArea.value = existing ? `${existing}\n${finalTitle}` : finalTitle;
    }

    // Automatisch suchen & hinzufuegen
    if (typeof addMovies === 'function') {
        await addMovies();
    } else {
        if (typeof showToast === 'function') showToast(`„${finalTitle}“ eingetragen.`);
    }

    // Falls Barcode vorhanden, an den zuletzt hinzugefuegten Film anheften
    if (scannedRaw && typeof movies !== 'undefined' && Array.isArray(movies) && movies.length > 0) {
        const latest = movies[movies.length - 1];
        if (latest && !latest.barcode) {
            latest.barcode = scannedRaw;
            if (typeof saveMovies === 'function') saveMovies(movies);
        }
    }

    // Stapel-Scan: Falls aktiviert, direkt naechsten Scan aufrufen
    if (isBatchModeEnabled) {
        batchScanSessionCount++;
        updateBatchModeUI();
        if (typeof showToast === 'function') {
            showToast(`„${finalTitle}“ gespeichert (${batchScanSessionCount} im Stapel). Öffne nächsten Scan...`);
        }
        setTimeout(() => {
            startBarcodeScan();
        }, 380);
    } else {
        batchScanSessionCount = 0;
        updateBatchModeUI();
    }
}

// Android Bridge Callbacks
window.onBarcodeScanResult = function (code, formatName) {
    const raw = String(code || '').trim();
    if (!raw) {
        if (typeof showToast === 'function') showToast('Kein lesbarer Barcode erkannt.');
        return;
    }
    openBarcodeDialog(raw, formatName || 'Barcode');
};

window.onBarcodeScanCancelled = function () {
    // Benutzer hat den Scanner selbst geschlossen
    if (isBatchModeEnabled && batchScanSessionCount > 0) {
        if (typeof showToast === 'function') {
            showToast(`Stapel-Scan pausiert (${batchScanSessionCount} Filme erfasst).`);
        }
    }
};

window.onBarcodeScanError = function (message) {
    if (typeof showToast === 'function') {
        showToast(message || 'Barcode konnte nicht gescannt werden.');
    }
};

function mountBarcodeScanButton() {
    const existingBtn = document.getElementById('btn-scan-barcode');
    if (existingBtn) {
        existingBtn.onclick = startBarcodeScan;
        if (typeof applyRolePermissionsUI === 'function') applyRolePermissionsUI();
        return;
    }

    const addBtn = document.getElementById('btn-add-movies');
    if (!addBtn || !addBtn.parentNode) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btn-scan-barcode';
    btn.className = 'btn btn-secondary btn-large';
    btn.textContent = '📷 Barcode & QR scannen';
    btn.title = 'DVD-, Blu-ray- oder QR-Code scannen (kein KI-/Cloud-Upload)';
    btn.onclick = startBarcodeScan;

    addBtn.parentNode.insertBefore(btn, addBtn.nextSibling);
    if (typeof applyRolePermissionsUI === 'function') applyRolePermissionsUI();
}

// Global fuer andere Module verfuegbar machen
window.loadEanMap = loadEanMap;
window.saveEanMapping = saveEanMapping;
window.exportEanMap = exportEanMap;
window.importEanMap = importEanMap;
window.toggleBarcodeBatchMode = toggleBarcodeBatchMode;
window.startBarcodeScan = startBarcodeScan;
window.openBarcodeDialog = openBarcodeDialog;
window.closeBarcodeDialog = closeBarcodeDialog;
window.searchBarcodeOnGoogle = searchBarcodeOnGoogle;
window.searchBarcodeOnAmazon = searchBarcodeOnAmazon;
window.copyBarcodeResultCode = copyBarcodeResultCode;
window.pasteBarcodeTitle = pasteBarcodeTitle;
window.confirmBarcodeMovie = confirmBarcodeMovie;

// Enter-Taste im Dialog-Eingabefeld unterstuetzen
document.addEventListener('DOMContentLoaded', () => {
    isBatchModeEnabled = loadBatchModePref();
    mountBarcodeScanButton();

    const titleInput = document.getElementById('barcode-title-input');
    if (titleInput) {
        titleInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                confirmBarcodeMovie();
            }
        });
    }
});
