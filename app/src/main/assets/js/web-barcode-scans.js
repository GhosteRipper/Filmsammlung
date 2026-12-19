// Filmsammlung - Web drop-in replacement for js/barcode-scan.js
// Rename this file to barcode-scan.js when uploading to filmsammlung.github.io/app/js/
// so you do not need to edit index.html, filmsammlung.html, or sw.js.
//
// - Hides #btn-scan-barcode on web browsers where window.AndroidBarcodeBridge is absent.
// - Preserves EAN/barcode mapping storage (loadEanMap, saveEanMapping, exportEanMap,
//   importEanMap) so Cloud Sync and JSON backups/imports never lose barcode data.
// - Provides safe no-op stubs for all scanner/dialog globals referenced in filmsammlung.html.
(function () {
    'use strict';

    var STORAGE_KEY_EAN_MAP = 'filmsammlung_ean_map_v1';

    function hasNativeBarcodeScanner() {
        return !!(
            window.AndroidBarcodeBridge &&
            typeof window.AndroidBarcodeBridge.scanBarcode === 'function'
        );
    }

    function loadEanMap() {
        try {
            var parsed = JSON.parse(localStorage.getItem(STORAGE_KEY_EAN_MAP) || '{}');
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (e) {
            return {};
        }
    }

    function saveEanMapping(code, title) {
        var rawKey = String(code || '').trim();
        var cleanTitle = String(title || '').trim();
        if (!rawKey || !cleanTitle) return;

        var map = loadEanMap();
        map[rawKey] = cleanTitle;

        var digitsOnly = rawKey.replace(/\D/g, '');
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
        var current = loadEanMap();
        var addedCount = 0;
        var keys = Object.keys(incoming);
        for (var i = 0; i < keys.length; i++) {
            var key = keys[i];
            var cleanK = String(key || '').trim();
            var cleanT = String(incoming[key] || '').trim();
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

    function closeBarcodeDialog() {
        var dialog = document.getElementById('barcode-dialog');
        if (!dialog) return;
        if (typeof dialog.close === 'function') {
            dialog.close();
        } else {
            dialog.classList.remove('open');
        }
        dialog.setAttribute('aria-hidden', 'true');
    }

    function noop() {}

    function hideBarcodeButton() {
        if (hasNativeBarcodeScanner()) return false;

        var btn = document.getElementById('btn-scan-barcode');
        if (!btn) return false;

        btn.hidden = true;
        btn.style.display = 'none';
        btn.setAttribute('aria-hidden', 'true');
        return true;
    }

    function startObserver() {
        if (hasNativeBarcodeScanner()) return;
        if (typeof MutationObserver !== 'function') return;

        var target = document.getElementById('btn-add-movies');
        var container = (target && target.parentNode) ? target.parentNode : document.body;
        if (!container) return;

        var observer = new MutationObserver(function () {
            hideBarcodeButton();
        });
        observer.observe(container, { childList: true, subtree: container === document.body });
    }

    function init() {
        if (hasNativeBarcodeScanner()) return;
        hideBarcodeButton();
        startObserver();
    }

    // Export EAN map API and safe scanner stubs globally (matches js/barcode-scan.js)
    window.loadEanMap = loadEanMap;
    window.saveEanMapping = saveEanMapping;
    window.exportEanMap = exportEanMap;
    window.importEanMap = importEanMap;
    window.toggleBarcodeBatchMode = noop;
    window.startBarcodeScan = noop;
    window.openBarcodeDialog = noop;
    window.closeBarcodeDialog = closeBarcodeDialog;
    window.searchBarcodeOnGoogle = noop;
    window.searchBarcodeOnAmazon = noop;
    window.copyBarcodeResultCode = noop;
    window.pasteBarcodeTitle = noop;
    window.confirmBarcodeMovie = noop;
    window.onBarcodeScanResult = noop;
    window.onBarcodeScanCancelled = noop;
    window.onBarcodeScanError = noop;
    window.isWebBarcodeButtonHidden = function () {
        var btn = document.getElementById('btn-scan-barcode');
        return !hasNativeBarcodeScanner() && (!btn || btn.hidden === true || btn.style.display === 'none');
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
    window.addEventListener('load', hideBarcodeButton);
})();
