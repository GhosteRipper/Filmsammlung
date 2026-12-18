// Filmsammlung - Offline Barcode / EAN Scanner (Google Play Services Code Scanner, ohne KI / ohne Kamera-Permission)

const STORAGE_KEY_EAN_MAP = 'filmsammlung_ean_map_v1';

function loadEanMap() {
    try {
        const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY_EAN_MAP) || '{}');
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
        return {};
    }
}

function saveEanMapping(code, title) {
    const cleanCode = String(code || '').replace(/\D/g, '');
    const cleanTitle = String(title || '').trim();
    if (!cleanCode || !cleanTitle) return;
    const map = loadEanMap();
    map[cleanCode] = cleanTitle;
    try {
        localStorage.setItem(STORAGE_KEY_EAN_MAP, JSON.stringify(map));
    } catch (e) {}
}

function cleanBarcodeTitle(raw) {
    return String(raw || '')
        .replace(/\s*[\[(](?:blu[-\s]?ray|dvd|4k|uhd|3d|steelbook|collector'?s?\s*edition|special\s*edition|limited\s*edition|fsk\s*\d+|pal|region\s*[a-c0-9]|import|uk\s*import|de)[^\])]*[\])]/gi, '')
        .replace(/\b(?:blu[-\s]?ray|dvd|4k\s*uhd|uhd|ultra\s*hd|steelbook|mediabook|digipack|remastered|director'?s\s*cut|extended\s*edition|uncut|fsk\s*\d+)\b/gi, '')
        .replace(/\s{2,}/g, ' ')
        .replace(/[-–—:|/\s]+$/, '')
        .trim();
}

async function lookupBarcodeOnline(code) {
    if (navigator.onLine === false) return null;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
    try {
        const res = await fetch(
            `https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(code)}`,
            controller ? { signal: controller.signal } : undefined
        );
        if (!res.ok) return null;
        const data = await res.json();
        const item = data && Array.isArray(data.items) ? data.items[0] : null;
        if (!item || !item.title) return null;
        return cleanBarcodeTitle(item.title) || String(item.title).trim();
    } catch (e) {
        return null;
    } finally {
        if (timer) clearTimeout(timer);
    }
}

function isBarcodeScannerAvailable() {
    return !!(window.AndroidBarcodeBridge && typeof window.AndroidBarcodeBridge.scanBarcode === 'function');
}

function startBarcodeScan() {
    if (typeof guardWriteAction === 'function' && !guardWriteAction()) return;
    if (!isBarcodeScannerAvailable()) {
        showToast('Barcode-Scanner ist nur in der Android-App verfügbar.');
        return;
    }
    try {
        window.AndroidBarcodeBridge.scanBarcode();
    } catch (e) {
        showToast('Barcode-Scanner konnte nicht gestartet werden.');
    }
}

window.onBarcodeScanResult = async function (code, formatName) {
    const cleanCode = String(code || '').replace(/\D/g, '').trim();
    if (!cleanCode) {
        showToast('Kein gültiger Barcode erkannt.');
        return;
    }

    const label = formatName ? `${formatName}: ${cleanCode}` : cleanCode;
    const map = loadEanMap();
    let suggested = map[cleanCode] || '';
    let sourceHint = suggested ? 'Aus deinem lokalen Barcode-Speicher' : '';

    if (!suggested) {
        showToast(`Barcode erkannt (${label}) – suche Titel...`);
        const lookedUp = await lookupBarcodeOnline(cleanCode);
        if (lookedUp) {
            suggested = lookedUp;
            sourceHint = 'Automatisch über EAN/UPC gefunden';
        }
    }

    const promptText = sourceHint
        ? `Barcode ${label}\n${sourceHint}.\n\nFilmtitel prüfen oder anpassen (leer = abbrechen):`
        : `Barcode ${label}\nKein Titel offline/online gefunden.\n\nBitte Filmtitel einmalig eingeben (wird lokal für diesen Barcode gespeichert):`;

    const chosen = window.prompt(promptText, suggested);
    if (chosen === null) return;

    const finalTitle = String(chosen || '').trim();
    if (!finalTitle) return;

    saveEanMapping(cleanCode, finalTitle);

    const input = document.getElementById('titles-input');
    if (input) {
        const existing = input.value.trim();
        input.value = existing ? `${existing}\n${finalTitle}` : finalTitle;
    }

    if (typeof addMovies === 'function') {
        await addMovies();
    } else {
        showToast(`„${finalTitle}“ eingetragen.`);
    }
};

window.onBarcodeScanCancelled = function () {
    // Keine Fehlermeldung nötig, wenn der Benutzer den Scanner selbst schliesst
};

window.onBarcodeScanError = function (message) {
    showToast(message || 'Barcode konnte nicht gescannt werden.');
};

function mountBarcodeScanButton() {
    if (!isBarcodeScannerAvailable()) return;
    if (document.getElementById('btn-scan-barcode')) return;
    const addBtn = document.getElementById('btn-add-movies');
    if (!addBtn || !addBtn.parentNode) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btn-scan-barcode';
    btn.className = 'btn btn-secondary btn-large';
    btn.textContent = '📷 Barcode / EAN scannen';
    btn.title = 'DVD- oder Blu-ray-Barcode offline scannen (kein KI-/Cloud-Upload)';
    btn.addEventListener('click', startBarcodeScan);

    addBtn.parentNode.insertBefore(btn, addBtn.nextSibling);
    if (typeof applyRolePermissionsUI === 'function') applyRolePermissionsUI();
}

document.addEventListener('DOMContentLoaded', mountBarcodeScanButton);
