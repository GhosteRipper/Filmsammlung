// Filmsammlung - XLSX & CSV Import/Export (SheetJS)

// XLSX-Datei importieren und Filmtitel extrahieren
// Returns array of {title, shelfCategory} objects
async function parseImportFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        
        reader.onload = function(e) {
            try {
                let items = [];
                
                if (file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
                    // CSV/TXT: Zeilenweise parsen
                    const text = e.target.result;
                    const lines = text.split(/\r?\n/);
                    
                    let startRow = 0;
                    if (settings.skipHeaderRow && lines.length > 0) {
                        startRow = 1;
                    }
                    
                    for (let i = startRow; i < lines.length; i++) {
                        const line = lines[i].trim();
                        if (!line) continue;
                        
                        // Check for semicolon-separated values (CSV with category)
                        const parts = line.split(';');
                        const title = parts[0].trim().replace(/^"|"$/g, '');
                        let shelfCategory = null;
                        if (parts.length > 1) {
                            shelfCategory = parts[1].trim().replace(/^"|"$/g, '');
                        }
                        
                        if (title) items.push({ title: title, shelfCategory: shelfCategory });
                    }
                } else {
                    // XLSX: SheetJS verwenden
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    
                    const sheetName = workbook.SheetNames[0];
                    const sheet = workbook.Sheets[sheetName];
                    const jsonData = XLSX.utils.sheet_to_json(sheet, { header: 1 });
                    
                    // Header erkennen und überspringen
                    let startRow = 0;
                    if (settings.skipHeaderRow) {
                        startRow = 1;
                    } else if (jsonData.length > 0) {
                        const firstCell = String(jsonData[0][0] || '').toLowerCase();
                        if (firstCell.includes('titel') || firstCell.includes('film') || 
                            firstCell.includes('name') || firstCell.includes('movie')) {
                            startRow = 1;
                        }
                    }
                    
                    const colIndex = parseInt(settings.importColumnIndex, 10);
                    for (let i = startRow; i < jsonData.length; i++) {
                        if (!jsonData[i]) continue;
                        
                        const titleCell = jsonData[i][colIndex];
                        if (!titleCell) continue;
                        
                        const title = String(titleCell).trim();
                        if (!title) continue;
                        
                        // Check for shelf category in column B (index 1)
                        let shelfCategory = null;
                        if (colIndex === 0 && jsonData[i][1]) {
                            const catCell = String(jsonData[i][1]).trim();
                            if (catCell) {
                                shelfCategory = catCell;
                            }
                        }
                        
                        items.push({ title: title, shelfCategory: shelfCategory });
                    }
                }
                
                resolve(items);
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

// ===== Export: Spaltenwerte, Sortierung, Download =====

// Zellwert einer Export-Spalte für einen Film
function getExportCellValue(movie, key, seriesStatus) {
    const triggers = (movie.dtddTriggers || []).filter(t => t.enabled !== false);
    switch (key) {
        case 'title': return movie.title || '';
        case 'originalTitle': return movie.originalTitle || '';
        case 'year': return movie.year || '';
        case 'fsk': return movie.fsk === 'unknown' || movie.fsk == null ? 'Unbekannt / Prüfung' : `FSK ${movie.fsk}`;
        case 'genres': return (movie.genres || []).join(', ');
        case 'director': return movie.director || '';
        case 'runtime': return movie.runtime || '';
        case 'rating': return movie.voteAverage > 0 ? `${(movie.voteAverage * 10).toFixed(0)}/100` : '';
        case 'shelf': return movie.shelfCategory || '';
        case 'series': return typeof getSeriesExportText === 'function' ? getSeriesExportText(movie, seriesStatus) : (movie.collectionName || '');
        case 'note': return movie.note || '';
        case 'triggers': {
            const list = triggers.map(t => t.deName + (t.translated === false ? ' (EN)' : ''));
            return list.concat(movie.customTriggers || []).join(', ');
        }
        case 'triggersChecked': return movie.triggersChecked ? 'Geprüft' : 'Ungeprüft';
        case 'dtddLink': return movie.dtddUrl || movie.dtddSearchUrl || buildDtddSearchUrl(movie.originalTitle || movie.title);
        case 'source': return movie.source || '';
        default: return '';
    }
}

// Export-Sortierung (verändert das Original-Array nicht)
function sortMoviesForExport(list, sortValue) {
    const locale = settings.sortLocale === 'en' ? 'en-US' : 'de-DE';
    const categories = getShelfCategories();
    const fskVal = m => (m.fsk === 'unknown' || m.fsk == null ? 99 : m.fsk);
    return list.slice().sort((a, b) => {
        switch (sortValue) {
            case 'triggers-desc':
            case 'triggers-asc': {
                const n = m => (m.dtddTriggers || []).filter(t => t.enabled !== false).length + (m.customTriggers || []).length;
                return (sortValue === 'triggers-desc' ? -1 : 1) * (n(a) - n(b));
            }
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

// Export-Datei erzeugen und direkt herunterladen
function exportMovies(format, scope, sortValue, columnKeys) {
    const source = scope === 'filtered' ? filteredMovies : movies;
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
        const csv = '﻿' + [header, ...rows].map(r => r.map(esc).join(';')).join('\r\n') + '\r\n';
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

// ===== Export-Konfigurator (#export-dialog) =====
function openExportDialog(format) {
    if (movies.length === 0) {
        showToast('Keine Filme zum Exportieren vorhanden.');
        return;
    }
    const dialog = document.getElementById('export-dialog');
    if (!dialog) return;
    
    const fmt = format || settings.exportFormat || 'xlsx';
    const fmtInput = dialog.querySelector(`input[name="export-format"][value="${fmt}"]`);
    if (fmtInput) fmtInput.checked = true;
    const scopeInput = dialog.querySelector(`input[name="export-scope"][value="${settings.exportScope || 'all'}"]`);
    if (scopeInput) scopeInput.checked = true;
    
    const sortSelect = document.getElementById('export-dialog-sort');
    const validSorts = ['title-asc', 'year-desc', 'fsk-asc', 'shelf-asc', 'triggers-desc', 'triggers-asc'];
    sortSelect.value = validSorts.includes(settings.exportSortBy) ? settings.exportSortBy : 'title-asc';
    
    const selected = Array.isArray(settings.exportColumns) && settings.exportColumns.length ? settings.exportColumns : DEFAULT_EXPORT_COLUMNS;
    const container = document.getElementById('export-columns');
    container.innerHTML = EXPORT_COLUMNS.map(c => `
        <label class="export-col">
            <input type="checkbox" value="${c.key}" ${selected.includes(c.key) ? 'checked' : ''}>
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
    const scope = (dialog.querySelector('input[name="export-scope"]:checked') || {}).value || 'all';
    const count = scope === 'filtered' ? filteredMovies.length : movies.length;
    const cols = document.querySelectorAll('#export-columns input:checked').length;
    const fmt = (dialog.querySelector('input[name="export-format"]:checked') || {}).value || 'xlsx';
    el.textContent = `${count} Filme · ${cols} Spalten · .${fmt}`;
}

function runExport() {
    const dialog = document.getElementById('export-dialog');
    const format = (dialog.querySelector('input[name="export-format"]:checked') || {}).value || 'xlsx';
    const scope = (dialog.querySelector('input[name="export-scope"]:checked') || {}).value || 'all';
    const sortValue = document.getElementById('export-dialog-sort').value;
    const columnKeys = [...document.querySelectorAll('#export-columns input:checked')].map(cb => cb.value);
    
    if (columnKeys.length === 0) {
        showToast('Bitte mindestens eine Spalte auswählen.');
        return;
    }
    
    // Auswahl dauerhaft speichern
    settings.exportFormat = format;
    settings.exportScope = scope;
    settings.exportSortBy = sortValue;
    settings.exportColumns = columnKeys;
    saveSettings();
    
    try {
        const count = exportMovies(format, scope, sortValue, columnKeys);
        dialog.close();
        showToast(`${count} Filme als ${format === 'csv' ? 'CSV' : 'Excel'}-Datei exportiert.`);
    } catch (error) {
        showToast(`Export-Fehler: ${error.message}`);
        console.error('Export-Fehler:', error);
    }
}

// Import-Funktion für die UI
async function importFile(event) {
    const fileInput = event.target;
    if (!fileInput.files || fileInput.files.length === 0) return;
    
    const file = fileInput.files[0];
    
    try {
        showToast('Lese Datei...');
        
        // Titel und Sortierkategorien extrahieren
        const importItems = await parseImportFile(file);
        
        if (importItems.length === 0) {
            showToast('Keine Filmtitel in der Datei gefunden.');
            return;
        }
        
        // Prüfen ob Sortierkategorien vorhanden sind
        const hasCategories = importItems.some(item => item.shelfCategory);
        if (hasCategories) {
            showToast(`${importItems.length} Titel mit Sortierkategorien gefunden. Hole Metadaten...`);
        } else {
            showToast(`${importItems.length} Titel gefunden. Hole Metadaten...`);
        }
        
        // Nur Titel für API-Suche extrahieren
        const titles = importItems.map(item => item.title);
        
        // Filme von API abrufen
        const fetchedMovies = await fetchMovies(titles, (current, total, title) => {
            updateProgress(current / total);
            showToast(`Hole Daten für Film ${current}/${total}: ${title}`);
        });
        
        hideProgress();
        
        // Sortierkategorien auf die abgerufenen Filme anwenden
        if (hasCategories) {
            for (let i = 0; i < fetchedMovies.length && i < importItems.length; i++) {
                if (importItems[i].shelfCategory) {
                    fetchedMovies[i].shelfCategory = importItems[i].shelfCategory;
                }
            }
        }
        
        // Zur Liste hinzufügen
        addMoviesToTable(fetchedMovies);
        
        showToast(`Import abgeschlossen: ${fetchedMovies.length} Filme hinzugefügt.`);
        
    } catch (error) {
        hideProgress();
        showToast(`Fehler: ${error.message}`);
        console.error('Import-Fehler:', error);
    }
    
    // Input zurücksetzen für nächsten Import
    fileInput.value = '';
}

// Export-Buttons öffnen den Export-Konfigurator
function exportToXlsx() {
    openExportDialog('xlsx');
}

function exportToCsv() {
    openExportDialog('csv');
}

// Progress-Bar aktualisieren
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