// Filmsammlung - Gruppen, Rechte & Cloudflare D1 Cloud-Sync (ohne Google/E-Mail)

const ROLE_LABELS = {
    head: '👑 Group Head',
    co_head: '🛡️ Co-Head',
    editor: '✏️ Bearbeiten',
    viewer: '👁️ Nur ansehen'
};

let syncState = {
    token: null,
    user: null, // { userId, displayName, username }
    activeGroupId: null,
    activeGroupName: null,
    activeGroupRole: null,
    lastSyncedAt: null
};

let syncGroupsCache = [];
let lastGeneratedRecoveryCode = null;
let lastCreatedInvite = null;
let syncBusy = false;

function loadSyncState() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_SYNC) || 'null');
        if (raw && typeof raw === 'object') {
            syncState = {
                token: raw.token || null,
                user: raw.user || null,
                activeGroupId: raw.activeGroupId || null,
                activeGroupName: raw.activeGroupName || null,
                activeGroupRole: raw.activeGroupRole || null,
                lastSyncedAt: raw.lastSyncedAt || null
            };
        }
    } catch (e) {
        console.warn('Konnte Sync-Status nicht laden:', e);
    }
}

function saveSyncState() {
    try {
        localStorage.setItem(STORAGE_KEY_SYNC, JSON.stringify(syncState));
    } catch (e) {
        console.warn('Konnte Sync-Status nicht speichern:', e);
    }
}

function isSyncAuthenticated() {
    return !!(syncState.token && syncState.user && syncState.user.userId);
}

function isSyncActive() {
    return !!(isSyncAuthenticated() && syncState.activeGroupId);
}

function isSyncReadOnly() {
    return isSyncActive() && syncState.activeGroupRole === 'viewer';
}

function canWriteSyncGroup() {
    return ['head', 'co_head', 'editor'].includes(syncState.activeGroupRole);
}

function guardWriteAction() {
    if (!isSyncReadOnly()) return true;
    showToast('Nur-Lesen-Modus: Du hast in dieser Gruppe nur Lese-Rechte.');
    return false;
}

function computeMovieSyncKey(movie) {
    if (!movie) return '';
    return movie.id != null
        ? `tmdb:${movie.id}`
        : `manual:${String(movie.title || '').trim().toLowerCase()}:${movie.year || ''}`;
}

function translateSyncError(status, rawMessage) {
    const msg = String(rawMessage || '');
    if (status === 401) return msg || 'Sitzung abgelaufen oder Zugangsdaten ungültig.';
    if (status === 403) return msg || 'Keine Berechtigung für diese Aktion in der Gruppe.';
    if (status === 404) return msg || 'Eintrag oder Einladungscode nicht gefunden / abgelaufen.';
    if (status === 409) return 'Dieser Benutzername ist bereits vergeben.';
    if (status === 410) return 'Einladungscode wurde bereits maximal oft verwendet.';
    if (msg.includes('AUTH_SECRET')) return 'Server-Konfiguration unvollständig (AUTH_SECRET fehlt).';
    if (msg.includes('DATA_ENC_KEY')) return 'Server-Konfiguration unvollständig (DATA_ENC_KEY fehlt).';
    if (msg.includes('D1_MISSING')) return 'Cloudflare-Fehler: Das D1-Binding (DB / filmsammlung-db) fehlt beim Worker.';
    if (msg.includes('no such table')) return 'Cloudflare-Fehler: Tabellen fehlen in D1 (Worker-Code aktualisieren oder schema.sql ausführen).';
    if (status >= 500) {
        return msg && msg !== 'Internal Server Error'
            ? `Server-Fehler: ${msg}`
            : 'Datenbank-Fehler auf dem Server (prüfe D1-Binding und schema.sql).';
    }
    return msg || `Sync-Fehler (HTTP ${status})`;
}

async function syncApi(path, options = {}) {
    const url = assertTrustedWorkerUrl(`${SYNC_WORKER_ORIGIN}${path}`);
    const headers = { 'Accept': 'application/json', ...(options.headers || {}) };
    if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
    }
    if (options.auth !== false) {
        if (!syncState.token) throw new Error('Bitte zuerst anmelden.');
        headers['Authorization'] = `Bearer ${syncState.token}`;
    }

    const res = await workerFetch(url, {
        method: options.method || 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        timeoutMs: options.timeoutMs || 20000
    });

    let data = {};
    try { data = await res.json(); } catch (e) {}

    if (!res.ok) {
        if (res.status === 401 && options.auth !== false && !options._retried) {
            // Bei abgelaufenem Token Session sauber zuruecksetzen
            if ((data.error || '').toLowerCase().includes('token') || (data.error || '').toLowerCase().includes('user')) {
                syncState.token = null;
                saveSyncState();
                renderSyncBar();
                applyRolePermissionsUI();
            }
        }
        throw Object.assign(new Error(translateSyncError(res.status, data.error)), {
            status: res.status,
            serverError: data.error
        });
    }
    return data;
}

// ===================================================================
// Initialisierung & Statusleiste
// ===================================================================

function toggleSyncSection(force) {
    const body = document.getElementById('sync-bar-body');
    const icon = document.getElementById('sync-toggle-icon');
    if (!body) return;
    const shouldOpen = typeof force === 'boolean' ? force : body.style.display === 'none';
    body.style.display = shouldOpen ? 'block' : 'none';
    if (icon) icon.textContent = shouldOpen ? '▲' : '▼';
    try { localStorage.setItem('filmsammlung_sync_expanded', shouldOpen ? '1' : '0'); } catch (e) {}
}

async function initSync() {
    loadSyncState();
    try {
        if (localStorage.getItem('filmsammlung_sync_expanded') === '1') {
            toggleSyncSection(true);
        }
    } catch (e) {}
    renderSyncBar();
    applyRolePermissionsUI();

    if (!isSyncAuthenticated()) return;

    try {
        const me = await syncApi('/auth/me');
        syncState.user = me;
        saveSyncState();

        const groupsRes = await syncApi('/groups');
        syncGroupsCache = groupsRes.groups || [];

        if (syncState.activeGroupId) {
            const active = syncGroupsCache.find(g => g.id === syncState.activeGroupId);
            if (active) {
                syncState.activeGroupName = active.name;
                syncState.activeGroupRole = active.role;
                saveSyncState();
                await syncPullFromGroup(active.id, { silent: true });
            } else {
                // Mitgliedschaft entzogen oder Gruppe geloescht
                syncState.activeGroupId = null;
                syncState.activeGroupName = null;
                syncState.activeGroupRole = null;
                saveSyncState();
                showToast('Hinweis: Du bist nicht mehr Mitglied der zuvor aktiven Gruppe.');
            }
        }
    } catch (e) {
        console.warn('Cloud-Sync beim Start offline/nicht möglich:', e.message);
    } finally {
        renderSyncBar();
        applyRolePermissionsUI();
    }
}

function renderSyncBar() {
    const bar = document.getElementById('sync-bar-status');
    const actions = document.getElementById('sync-bar-actions');
    const summary = document.getElementById('sync-bar-summary');
    const roBanner = document.getElementById('readonly-banner');
    if (!bar || !actions) return;

    if (!isSyncAuthenticated()) {
        if (summary) summary.textContent = '· Nur lokal';
        bar.innerHTML = `
            <span class="sync-pill local">💾 Nur lokal</span>
            <span class="sync-status-text">Nicht angemeldet · Filme werden nur auf diesem Gerät gespeichert</span>`;
        actions.innerHTML = `
            <button type="button" onclick="openAccountDialog('register')" class="btn btn-small btn-primary">👤 Konto erstellen</button>
            <button type="button" onclick="openAccountDialog('login')" class="btn btn-small btn-outline">🔓 Anmelden</button>`;
        if (roBanner) roBanner.style.display = 'none';
        return;
    }

    if (summary) {
        summary.textContent = syncState.activeGroupId
            ? `· ${syncState.user.displayName} (${syncState.activeGroupName || 'Gruppe'})`
            : `· ${syncState.user.displayName} (Lokal)`;
    }

    const userLabel = escapeHtml(syncState.user.displayName);
    const unameLabel = syncState.user.username ? ` <span class="sync-meta">(@${escapeHtml(syncState.user.username)})</span>` : '';

    let groupHtml = '<span class="sync-pill local">💾 Lokaler Modus</span>';
    if (syncState.activeGroupId) {
        const roleBadge = ROLE_LABELS[syncState.activeGroupRole] || syncState.activeGroupRole || '';
        const syncTime = syncState.lastSyncedAt
            ? ` · Sync ${new Date(syncState.lastSyncedAt).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' })}`
            : '';
        groupHtml = `
            <span class="sync-pill cloud">☁️ ${escapeHtml(syncState.activeGroupName || 'Gruppe')}</span>
            <span class="role-badge role-${escapeHtml(syncState.activeGroupRole || 'viewer')}">${escapeHtml(roleBadge)}</span>
            <span class="sync-meta">${escapeHtml(syncTime)}</span>`;
    }

    bar.innerHTML = `
        <div class="sync-user-line">👤 <b>${userLabel}</b>${unameLabel}</div>
        <div class="sync-group-line">${groupHtml}</div>`;

    const syncBtn = syncState.activeGroupId
        ? `<button type="button" onclick="manualSyncNow()" class="btn btn-small btn-outline" ${syncBusy ? 'disabled' : ''}>🔄 Sync</button>`
        : '';

    actions.innerHTML = `
        ${syncBtn}
        <button type="button" onclick="openGroupsDialog()" class="btn btn-small btn-primary">👥 Gruppen &amp; Rechte</button>
        <button type="button" onclick="openAccountDialog()" class="btn btn-small btn-outline">👤 Konto</button>`;

    if (roBanner) {
        if (isSyncReadOnly()) {
            roBanner.style.display = 'flex';
            roBanner.innerHTML = `<span>👁️ <b>Nur-Lesen-Modus:</b> In der Gruppe „${escapeHtml(syncState.activeGroupName || '')}“ hast du nur Lese-Rechte. Filtern, Suchen und Exportieren bleiben verfügbar.</span>`;
        } else {
            roBanner.style.display = 'none';
        }
    }
}

function applyRolePermissionsUI() {
    const readOnly = isSyncReadOnly();
    document.body.classList.toggle('sync-readonly', readOnly);

    const writeIds = [
        'btn-add-movies', 'label-import-xlsx', 'label-load-json',
        'btn-refetch-missing', 'btn-remove-duplicates', 'btn-clear-all',
        'btn-add-tmdb-link', 'btn-reload-all-triggers', 'btn-check-remaining-movies'
    ];
    for (const id of writeIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        if ('disabled' in el) el.disabled = readOnly;
        el.setAttribute('aria-disabled', readOnly ? 'true' : 'false');
    }

    document.querySelectorAll('#movie-tbody .action-btns button').forEach(btn => {
        btn.disabled = readOnly;
    });
    document.querySelectorAll('.part-badge.missing button').forEach(btn => {
        btn.disabled = readOnly;
    });
}

// ===================================================================
// Konto & Wiederherstellung (#account-dialog)
// ===================================================================

let accountDialogMode = 'register'; // 'register' | 'login'

function openAccountDialog(preferredMode) {
    if (preferredMode === 'register' || preferredMode === 'login') {
        accountDialogMode = preferredMode;
    }
    renderAccountDialogBody();
    const dlg = document.getElementById('account-dialog');
    if (dlg) dlg.showModal();
}

function switchAccountMode(mode) {
    accountDialogMode = mode;
    renderAccountDialogBody();
}

function renderAccountDialogBody() {
    const container = document.getElementById('account-dialog-content');
    if (!container) return;

    if (isSyncAuthenticated()) {
        const recHtml = lastGeneratedRecoveryCode ? `
            <div class="recovery-box">
                <div><b>⚠️ Recovery-Code unbedingt sichern!</b></div>
                <p class="hint" style="margin-top:2px;">Mit diesem Code stellst du dein Konto jederzeit wieder her (ohne E-Mail/Google).</p>
                <div class="code-copy-row">
                    <code id="recovery-code-display">${escapeHtml(lastGeneratedRecoveryCode)}</code>
                    <button type="button" onclick="copyTextToClipboard('${escapeHtml(lastGeneratedRecoveryCode)}', 'Recovery-Code kopiert')" class="btn btn-small btn-primary">📋 Kopieren</button>
                </div>
            </div>` : '';

        container.innerHTML = `
            <div class="account-summary-box">
                <div><b>Anzeigename:</b> ${escapeHtml(syncState.user.displayName)}</div>
                <div><b>Benutzername:</b> ${syncState.user.username ? `@${escapeHtml(syncState.user.username)}` : '<span class="hint">Nicht festgelegt</span>'}</div>
                <div class="hint">Konto-ID: <code>${escapeHtml(syncState.user.userId)}</code></div>
            </div>
            ${recHtml}
            <form onsubmit="event.preventDefault(); submitUpdateCredentials();" class="sync-form-stack">
                <fieldset>
                    <legend>Kontodaten &amp; Passwort bearbeiten</legend>
                    <div class="dialog-field">
                        <label for="cred-display-name">Anzeigename</label>
                        <input type="text" id="cred-display-name" value="${escapeHtml(syncState.user.displayName)}" maxlength="40" required>
                    </div>
                    <div class="dialog-field">
                        <label for="cred-username">Benutzername (für Passwort-Login)</label>
                        <input type="text" id="cred-username" value="${escapeHtml(syncState.user.username || '')}" placeholder="3–24 Zeichen (A–Z, 0–9, _ . -)" maxlength="24" autocomplete="username">
                    </div>
                    <div class="dialog-field">
                        <label for="cred-password">Neues Passwort (mind. 8 Zeichen, optional)</label>
                        <input type="password" id="cred-password" placeholder="Leer lassen, um Passwort beizubehalten" autocomplete="new-password">
                    </div>
                    <div class="dialog-actions" style="justify-content:flex-start;">
                        <button type="submit" id="btn-save-creds" class="btn btn-primary">💾 Kontodaten speichern</button>
                    </div>
                </fieldset>
            </form>
            <div class="dialog-actions" style="justify-content:space-between; border-top:1px solid var(--border); padding-top:12px;">
                <div class="account-danger-actions">
                    <button type="button" onclick="logoutSyncAccount()" class="btn btn-outline">🚪 Abmelden (dieses Gerät)</button>
                    <button type="button" id="btn-delete-account" onclick="deleteSyncAccount()" class="btn btn-danger">🗑️ Konto dauerhaft löschen</button>
                </div>
                <button type="button" onclick="document.getElementById('account-dialog').close()" class="btn btn-secondary">Schliessen</button>
            </div>`;
        return;
    }

    const tabs = `
        <div class="tab-row">
            <button type="button" class="btn btn-small ${accountDialogMode === 'register' ? 'btn-primary' : 'btn-outline'}" onclick="switchAccountMode('register')">👤 Neues Konto</button>
            <button type="button" class="btn btn-small ${accountDialogMode === 'login' ? 'btn-primary' : 'btn-outline'}" onclick="switchAccountMode('login')">🔓 Anmelden</button>
        </div>`;

    if (accountDialogMode === 'register') {
        container.innerHTML = `
            ${tabs}
            <p class="hint" style="margin-top:0;">Kein Google-Konto und keine E-Mail nötig. Du erhältst sofort ein Konto mit Recovery-Code und kannst optional direkt Benutzername &amp; Passwort festlegen.</p>
            <form onsubmit="event.preventDefault(); submitRegisterAccount();" class="sync-form-stack">
                <div class="dialog-field">
                    <label for="reg-display-name">Dein Name</label>
                    <input type="text" id="reg-display-name" placeholder="z. B. Luca" maxlength="40" required>
                </div>
                <div class="dialog-field">
                    <label for="reg-username">Benutzername (optional, für Passwort-Login)</label>
                    <input type="text" id="reg-username" placeholder="z. B. luca_ch (3–24 Zeichen)" maxlength="24" autocomplete="username">
                </div>
                <div class="dialog-field">
                    <label for="reg-password">Passwort (optional, mind. 8 Zeichen)</label>
                    <input type="password" id="reg-password" placeholder="Mindestens 8 Zeichen" autocomplete="new-password">
                </div>
                <div class="dialog-actions">
                    <button type="button" onclick="document.getElementById('account-dialog').close()" class="btn btn-secondary">Abbrechen</button>
                    <button type="submit" id="btn-submit-register" class="btn btn-primary">🚀 Konto erstellen</button>
                </div>
            </form>`;
    } else {
        container.innerHTML = `
            ${tabs}
            <form onsubmit="event.preventDefault(); submitPasswordLogin();" class="sync-form-stack">
                <fieldset>
                    <legend>Mit Benutzername &amp; Passwort anmelden</legend>
                    <div class="dialog-field">
                        <label for="login-username">Benutzername</label>
                        <input type="text" id="login-username" placeholder="Dein Benutzername" maxlength="24" autocomplete="username" required>
                    </div>
                    <div class="dialog-field">
                        <label for="login-password">Passwort oder Passphrase</label>
                        <input type="password" id="login-password" placeholder="Passwort eingeben" autocomplete="current-password" required>
                    </div>
                    <div class="dialog-actions" style="justify-content:flex-start;">
                        <button type="submit" id="btn-submit-pw-login" class="btn btn-primary">🔓 Anmelden</button>
                    </div>
                </fieldset>
            </form>
            <form onsubmit="event.preventDefault(); submitRecoveryLogin();" class="sync-form-stack">
                <fieldset>
                    <legend>Mit Recovery-Code anmelden</legend>
                    <div class="dialog-field">
                        <label for="recover-code">Recovery-Code</label>
                        <input type="text" id="recover-code" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" required>
                    </div>
                    <div class="dialog-actions" style="justify-content:flex-start;">
                        <button type="submit" id="btn-submit-recover" class="btn btn-outline">🔑 Mit Recovery-Code anmelden</button>
                    </div>
                </fieldset>
            </form>
            <details class="recovery-update-details">
                <summary>🔧 Passwort / Benutzername / Name per Recovery-Code ändern</summary>
                <form onsubmit="event.preventDefault(); submitUpdateWithRecovery();" class="sync-form-stack">
                    <div class="dialog-field">
                        <label for="rec-upd-code">Recovery-Code (erforderlich)</label>
                        <input type="text" id="rec-upd-code" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" required>
                    </div>
                    <div class="dialog-field">
                        <label for="rec-upd-display-name">Neuer Anzeigename (optional)</label>
                        <input type="text" id="rec-upd-display-name" placeholder="Leer lassen, um beizubehalten" maxlength="40">
                    </div>
                    <div class="dialog-field">
                        <label for="rec-upd-username">Neuer Benutzername (optional)</label>
                        <input type="text" id="rec-upd-username" placeholder="3–24 Zeichen (A–Z, 0–9, _ . -)" maxlength="24">
                    </div>
                    <div class="dialog-field">
                        <label for="rec-upd-password">Neues Passwort (optional, mind. 8 Zeichen)</label>
                        <input type="password" id="rec-upd-password" placeholder="Mindestens 8 Zeichen" autocomplete="new-password">
                    </div>
                    <div class="dialog-actions" style="justify-content:flex-start;">
                        <button type="submit" id="btn-submit-rec-upd" class="btn btn-primary">💾 Kontodaten mit Recovery-Code aktualisieren</button>
                    </div>
                </form>
            </details>
            <div class="dialog-actions">
                <button type="button" onclick="document.getElementById('account-dialog').close()" class="btn btn-secondary">Schliessen</button>
            </div>`;
    }
}

async function submitRegisterAccount() {
    const displayName = (document.getElementById('reg-display-name')?.value || '').trim() || 'Film-Fan';
    const username = (document.getElementById('reg-username')?.value || '').trim();
    const password = document.getElementById('reg-password')?.value || '';

    if ((username && !password) || (!username && password)) {
        showToast('Für Passwort-Login bitte sowohl Benutzername als auch Passwort angeben.');
        return;
    }
    if (username && !/^[A-Za-z0-9_.-]{3,24}$/.test(username)) {
        showToast('Benutzername muss 3–24 Zeichen lang sein (A–Z, 0–9, _ . -).');
        return;
    }
    if (password && password.length < 8) {
        showToast('Passwort muss mindestens 8 Zeichen lang sein.');
        return;
    }

    const btn = document.getElementById('btn-submit-register');
    if (btn) btn.disabled = true;

    try {
        const reg = await syncApi('/auth/register', {
            method: 'POST',
            auth: false,
            body: { displayName }
        });
        syncState.token = reg.token;
        syncState.user = { userId: reg.userId, displayName: reg.displayName, username: null };
        lastGeneratedRecoveryCode = reg.recoveryCode || null;

        let credNotice = '';
        if (username && password) {
            try {
                await syncApi('/auth/credentials', {
                    method: 'PATCH',
                    body: { username, password }
                });
                syncState.user.username = username;
            } catch (credErr) {
                credNotice = ` (Login-Daten: ${credErr.message})`;
            }
        }

        saveSyncState();
        renderSyncBar();
        renderAccountDialogBody();
        showToast(`Konto erstellt! Bitte Recovery-Code sichern.${credNotice}`);
    } catch (e) {
        showToast(e.message);
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function finishAuthenticatedLogin(res, toastText) {
    lastGeneratedRecoveryCode = null;
    syncState.token = res.token;
    syncState.user = { userId: res.userId, displayName: res.displayName, username: res.username || null };
    syncState.activeGroupId = null;
    syncState.activeGroupName = null;
    syncState.activeGroupRole = null;
    saveSyncState();

    const groupsRes = await syncApi('/groups');
    syncGroupsCache = groupsRes.groups || [];
    renderSyncBar();
    applyRolePermissionsUI();
    renderAccountDialogBody();
    showToast(toastText);
}

async function submitPasswordLogin() {
    const username = (document.getElementById('login-username')?.value || '').trim();
    const password = document.getElementById('login-password')?.value || '';
    if (!username || !password) {
        showToast('Bitte Benutzername und Passwort eingeben.');
        return;
    }
    const btn = document.getElementById('btn-submit-pw-login');
    if (btn) btn.disabled = true;
    try {
        const res = await syncApi('/auth/login', {
            method: 'POST',
            auth: false,
            body: { username, password }
        });
        await finishAuthenticatedLogin(res, `Angemeldet als ${res.displayName}`);
    } catch (e) {
        showToast(e.message);
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function submitRecoveryLogin() {
    const recoveryCode = (document.getElementById('recover-code')?.value || '').trim();
    const btn = document.getElementById('btn-submit-recover');
    if (btn) btn.disabled = true;
    try {
        const res = await syncApi('/auth/recover', {
            method: 'POST',
            auth: false,
            body: { recoveryCode }
        });
        await finishAuthenticatedLogin(res, `Konto wiederhergestellt: ${res.displayName}`);
    } catch (e) {
        showToast(e.message);
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function submitUpdateWithRecovery() {
    const recovery_key = (document.getElementById('rec-upd-code')?.value || '').trim();
    const new_display_name = (document.getElementById('rec-upd-display-name')?.value || '').trim();
    const new_username = (document.getElementById('rec-upd-username')?.value || '').trim();
    const new_password = document.getElementById('rec-upd-password')?.value || '';

    if (!recovery_key) {
        showToast('Bitte deinen Recovery-Code eingeben.');
        return;
    }
    const body = { recovery_key };
    if (new_display_name) body.new_display_name = new_display_name;
    if (new_username) {
        if (!/^[A-Za-z0-9_.-]{3,24}$/.test(new_username)) {
            showToast('Benutzername muss 3–24 Zeichen lang sein (A–Z, 0–9, _ . -).');
            return;
        }
        body.new_username = new_username;
    }
    if (new_password) {
        if (new_password.length < 8) {
            showToast('Passwort muss mindestens 8 Zeichen lang sein.');
            return;
        }
        body.new_password = new_password;
    }
    if (!new_display_name && !new_username && !new_password) {
        showToast('Bitte mindestens ein Feld (Name, Benutzername oder Passwort) ausfüllen.');
        return;
    }

    const btn = document.getElementById('btn-submit-rec-upd');
    if (btn) btn.disabled = true;
    try {
        const res = await syncApi('/api/account/update-with-recovery', {
            method: 'POST',
            auth: false,
            body
        });
        const loginUserEl = document.getElementById('login-username');
        if (loginUserEl && res.username) loginUserEl.value = res.username;
        const pwEl = document.getElementById('rec-upd-password');
        if (pwEl) pwEl.value = '';
        showToast('Kontodaten aktualisiert! Du kannst dich jetzt oben anmelden.');
    } catch (e) {
        showToast(e.message);
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function submitUpdateCredentials() {
    const displayName = (document.getElementById('cred-display-name')?.value || '').trim();
    const username = (document.getElementById('cred-username')?.value || '').trim();
    const password = document.getElementById('cred-password')?.value || '';
    if (!displayName) return;

    const payload = { displayName };
    if (username && username !== (syncState.user.username || '')) {
        if (!/^[A-Za-z0-9_.-]{3,24}$/.test(username)) {
            showToast('Benutzername muss 3–24 Zeichen lang sein (A–Z, 0–9, _ . -).');
            return;
        }
        payload.username = username;
    }
    if (password) {
        if (password.length < 8) {
            showToast('Passwort muss mindestens 8 Zeichen lang sein.');
            return;
        }
        payload.password = password;
    }

    const btn = document.getElementById('btn-save-creds');
    if (btn) btn.disabled = true;
    try {
        await syncApi('/auth/credentials', { method: 'PATCH', body: payload });
        syncState.user.displayName = displayName;
        if (payload.username) syncState.user.username = payload.username;
        saveSyncState();
        renderSyncBar();
        renderAccountDialogBody();
        showToast('Kontodaten gespeichert!');
    } catch (e) {
        showToast(e.message);
    } finally {
        if (btn) btn.disabled = false;
    }
}

function clearLocalSyncSession() {
    lastGeneratedRecoveryCode = null;
    lastCreatedInvite = null;
    syncGroupsCache = [];
    syncState = {
        token: null,
        user: null,
        activeGroupId: null,
        activeGroupName: null,
        activeGroupRole: null,
        lastSyncedAt: null
    };
    saveSyncState();
    renderSyncBar();
    applyRolePermissionsUI();
    document.getElementById('account-dialog')?.close();
}

function logoutSyncAccount() {
    if (!confirm('Auf diesem Gerät abmelden? Stelle sicher, dass du deinen Recovery-Code gesichert hast.')) return;
    clearLocalSyncSession();
    showToast('Abgemeldet. Lokale Filme bleiben erhalten.');
}

async function deleteSyncAccount() {
    if (!isSyncAuthenticated()) return;
    if (!confirm('Konto und alle eigenen Gruppen (inkl. synchronisierter Filme & Einladungen) dauerhaft vom Server löschen? Dies kann nicht rückgängig gemacht werden.')) return;
    const btn = document.getElementById('btn-delete-account');
    if (btn) btn.disabled = true;
    try {
        await syncApi('/auth/me', { method: 'DELETE' });
        clearLocalSyncSession();
        showToast('Konto und eigene Gruppen dauerhaft vom Server gelöscht. Lokale Filme bleiben erhalten.');
    } catch (e) {
        showToast(e.message);
    } finally {
        if (btn) btn.disabled = false;
    }
}

// ===================================================================
// Gruppen, Einladungen & Rollenverwaltung (#groups-dialog)
// ===================================================================

async function openGroupsDialog() {
    if (!isSyncAuthenticated()) {
        openAccountDialog('register');
        showToast('Bitte zuerst ein Konto erstellen oder anmelden.');
        return;
    }
    const dlg = document.getElementById('groups-dialog');
    if (dlg) dlg.showModal();
    await refreshGroupsDialog();
}

async function refreshGroupsDialog() {
    const body = document.getElementById('groups-dialog-content');
    if (!body) return;
    body.innerHTML = '<p class="hint">Lade Gruppen und Berechtigungen…</p>';

    try {
        const res = await syncApi('/groups');
        syncGroupsCache = res.groups || [];

        let activeMembers = [];
        let activeInvites = [];
        const activeGroup = syncGroupsCache.find(g => g.id === syncState.activeGroupId);

        if (activeGroup) {
            syncState.activeGroupName = activeGroup.name;
            syncState.activeGroupRole = activeGroup.role;
            saveSyncState();

            const memRes = await syncApi(`/groups/${encodeURIComponent(activeGroup.id)}/members`);
            activeMembers = memRes.members || [];

            if (activeGroup.role === 'head' || activeGroup.role === 'co_head') {
                const invRes = await syncApi(`/groups/${encodeURIComponent(activeGroup.id)}/invites`);
                activeInvites = invRes.invites || [];
            }
        } else if (syncState.activeGroupId) {
            syncState.activeGroupId = null;
            syncState.activeGroupName = null;
            syncState.activeGroupRole = null;
            saveSyncState();
        }

        renderSyncBar();
        applyRolePermissionsUI();
        renderGroupsDialogHtml(body, activeGroup, activeMembers, activeInvites);
    } catch (e) {
        body.innerHTML = `
            <p class="hint" style="color:var(--danger);">${escapeHtml(e.message)}</p>
            <div class="dialog-actions">
                <button type="button" onclick="refreshGroupsDialog()" class="btn btn-outline">Erneut versuchen</button>
                <button type="button" onclick="document.getElementById('groups-dialog').close()" class="btn btn-secondary">Schliessen</button>
            </div>`;
    }
}

function renderGroupsDialogHtml(container, activeGroup, members, invites) {
    const groupsListHtml = syncGroupsCache.length
        ? syncGroupsCache.map(g => {
            const isActive = g.id === syncState.activeGroupId;
            const deleteBtn = g.role === 'head'
                ? `<button type="button" onclick="deleteActiveGroup('${escapeHtml(g.id)}', '${escapeHtml(g.name)}')" class="btn btn-small btn-danger" title="Gruppe endgültig löschen">🗑️</button>`
                : '';
            return `
                <div class="group-list-row ${isActive ? 'active' : ''}">
                    <div class="group-list-info">
                        <b>${escapeHtml(g.name)}</b>
                        <span class="role-badge role-${escapeHtml(g.role)}">${escapeHtml(ROLE_LABELS[g.role] || g.role)}</span>
                    </div>
                    <div class="group-row-actions">
                        <button type="button" onclick="selectSyncGroup('${escapeHtml(g.id)}')" class="btn btn-small ${isActive ? 'btn-success' : 'btn-outline'}">
                            ${isActive ? '✓ Aktiv' : 'Öffnen'}
                        </button>
                        ${deleteBtn}
                    </div>
                </div>`;
        }).join('')
        : '<p class="hint">Du bist noch in keiner Gruppe. Erstelle eine neue Gruppe (du wirst Group Head) oder tritt mit einem Code bei.</p>';

    const localBtn = syncState.activeGroupId
        ? `<button type="button" onclick="switchToLocalMode()" class="btn btn-small btn-outline" style="margin-top:8px;">💾 Zurück in lokalen Modus (Sync pausieren)</button>`
        : '';

    let activeManageHtml = '';
    if (activeGroup) {
        const isHead = activeGroup.role === 'head';
        const isAdmin = isHead || activeGroup.role === 'co_head';

        const memberRows = members.map(m => {
            const isSelf = m.userId === syncState.user.userId;
            const canEditThisMember = isAdmin && !isSelf && m.role !== 'head' && (isHead || m.role !== 'co_head');
            const roleControl = canEditThisMember ? `
                <select onchange="changeMemberRole('${escapeHtml(activeGroup.id)}', '${escapeHtml(m.userId)}', this.value)" aria-label="Rolle ändern">
                    <option value="viewer" ${m.role === 'viewer' ? 'selected' : ''}>👁️ Nur ansehen</option>
                    <option value="editor" ${m.role === 'editor' ? 'selected' : ''}>✏️ Bearbeiten</option>
                    ${isHead ? `<option value="co_head" ${m.role === 'co_head' ? 'selected' : ''}>🛡️ Co-Head</option>` : ''}
                </select>
                <button type="button" onclick="removeGroupMember('${escapeHtml(activeGroup.id)}', '${escapeHtml(m.userId)}', '${escapeHtml(m.displayName)}')" class="btn btn-small btn-danger" title="Zugriff entziehen">🗑️</button>
            ` : `<span class="role-badge role-${escapeHtml(m.role)}">${escapeHtml(ROLE_LABELS[m.role] || m.role)}</span>`;

            return `
                <div class="member-row">
                    <div class="member-info">
                        <b>${escapeHtml(m.displayName)}</b>${isSelf ? ' <span class="hint">(Du)</span>' : ''}
                        ${m.username ? `<div class="hint">@${escapeHtml(m.username)}</div>` : ''}
                    </div>
                    <div class="member-controls">${roleControl}</div>
                </div>`;
        }).join('');

        let adminSection = '';
        if (isAdmin) {
            const inviteBox = lastCreatedInvite && lastCreatedInvite.groupId === activeGroup.id ? `
                <div class="recovery-box">
                    <div><b>Einladungscode erstellt (${escapeHtml(ROLE_LABELS[lastCreatedInvite.defaultRole] || lastCreatedInvite.defaultRole)}):</b></div>
                    <div class="code-copy-row">
                        <code>${escapeHtml(lastCreatedInvite.inviteCode)}</code>
                        <button type="button" onclick="copyTextToClipboard('${escapeHtml(lastCreatedInvite.inviteCode)}', 'Einladungscode kopiert')" class="btn btn-small btn-primary">📋 Kopieren</button>
                    </div>
                </div>` : '';

            const openInvites = invites.length
                ? invites.map(inv => `
                    <div class="invite-row">
                        <div>
                            <span class="role-badge role-${escapeHtml(inv.defaultRole)}">${escapeHtml(ROLE_LABELS[inv.defaultRole] || inv.defaultRole)}</span>
                            <span class="hint"> · Genutzt: ${inv.uses}${inv.maxUses ? `/${inv.maxUses}` : ''} · Gültig bis ${new Date(inv.expiresAt).toLocaleDateString('de-CH')}</span>
                        </div>
                        <button type="button" onclick="revokeGroupInvite('${escapeHtml(activeGroup.id)}', '${escapeHtml(inv.id)}')" class="btn btn-small btn-outline">Widerrufen</button>
                    </div>`).join('')
                : '<p class="hint">Keine offenen Einladungen.</p>';

            const headActions = isHead ? `
                <div class="form-row" style="margin-top:10px; border-top:1px solid var(--border); padding-top:10px;">
                    <input type="text" id="rename-group-input" value="${escapeHtml(activeGroup.name)}" maxlength="60" style="flex:1;" placeholder="Gruppenname">
                    <button type="button" onclick="renameActiveGroup('${escapeHtml(activeGroup.id)}')" class="btn btn-small btn-outline">Umbenennen</button>
                    <button type="button" onclick="deleteActiveGroup('${escapeHtml(activeGroup.id)}', '${escapeHtml(activeGroup.name)}')" class="btn btn-small btn-danger">Gruppe löschen</button>
                </div>` : '';

            adminSection = `
                <fieldset>
                    <legend>🔗 Einladungscode erstellen</legend>
                    <div class="invite-create-grid">
                        <div class="dialog-field">
                            <label for="inv-role">Standard-Rolle</label>
                            <select id="inv-role">
                                <option value="viewer">👁️ Nur ansehen</option>
                                <option value="editor">✏️ Bearbeiten</option>
                                ${isHead ? '<option value="co_head">🛡️ Co-Head</option>' : ''}
                            </select>
                        </div>
                        <div class="dialog-field">
                            <label for="inv-hours">Gültigkeit</label>
                            <select id="inv-hours">
                                <option value="24">24 Stunden</option>
                                <option value="168" selected>7 Tage</option>
                                <option value="720">30 Tage</option>
                            </select>
                        </div>
                        <div class="dialog-field">
                            <label for="inv-max">Max. Nutzungen</label>
                            <select id="inv-max">
                                <option value="">Unbegrenzt</option>
                                <option value="1">1 Mal</option>
                                <option value="5">5 Mal</option>
                                <option value="10">10 Mal</option>
                            </select>
                        </div>
                    </div>
                    <button type="button" onclick="createGroupInvite('${escapeHtml(activeGroup.id)}')" class="btn btn-small btn-primary" style="margin-top:8px;">➕ Einladungscode generieren</button>
                    ${inviteBox}
                    <div style="margin-top:10px;">
                        <b style="font-size:0.85rem;">Offene Einladungen (${invites.length}):</b>
                        ${openInvites}
                    </div>
                    ${headActions}
                </fieldset>`;
        }

        const leaveBtn = !isHead
            ? `<button type="button" onclick="leaveGroupSelf('${escapeHtml(activeGroup.id)}', '${escapeHtml(activeGroup.name)}')" class="btn btn-small btn-danger" style="margin-top:8px;">🚪 Gruppe verlassen</button>`
            : '';

        const uploadLocalBtn = canWriteSyncGroup() && movies.length > 0
            ? `<button type="button" onclick="uploadCurrentCollectionToActiveGroup()" class="btn btn-small btn-outline">⬆️ Alle ${movies.length} angezeigten Filme in Gruppe speichern</button>`
            : '';

        activeManageHtml = `
            <fieldset>
                <legend>Aktive Gruppe: ${escapeHtml(activeGroup.name)}</legend>
                <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
                    <button type="button" onclick="manualSyncNow()" class="btn btn-small btn-outline">🔄 Mit Server abgleichen</button>
                    ${uploadLocalBtn}
                </div>
                <b style="font-size:0.9rem;">Mitglieder (${members.length}):</b>
                <div class="members-list">${memberRows}</div>
                ${leaveBtn}
            </fieldset>
            ${adminSection}`;
    }

    container.innerHTML = `
        <fieldset>
            <legend>Meine Gruppen</legend>
            <div class="groups-list">${groupsListHtml}</div>
            ${localBtn}
        </fieldset>

        ${activeManageHtml}

        <div class="export-grid">
            <fieldset>
                <legend>👑 Neue Gruppe erstellen (als Group Head)</legend>
                <form onsubmit="event.preventDefault(); createNewSyncGroup();" class="sync-form-stack">
                    <input type="text" id="new-group-name" placeholder="z. B. Familie Filmsammlung" maxlength="60" required>
                    ${movies.length > 0 ? `
                    <label class="checkbox-inline">
                        <input type="checkbox" id="new-group-upload-local" checked>
                        <span>Aktuelle ${movies.length} Filme direkt hochladen</span>
                    </label>` : ''}
                    <button type="submit" class="btn btn-small btn-primary">➕ Gruppe erstellen</button>
                </form>
            </fieldset>

            <fieldset>
                <legend>🎟️ Gruppe per Code beitreten</legend>
                <form onsubmit="event.preventDefault(); joinSyncGroupByCode();" class="sync-form-stack">
                    <input type="text" id="join-invite-code" placeholder="32-stelligen Einladungscode einfügen" required>
                    <button type="submit" class="btn btn-small btn-outline">✅ Beitreten</button>
                </form>
            </fieldset>
        </div>

        <div class="dialog-actions">
            <button type="button" onclick="document.getElementById('groups-dialog').close()" class="btn btn-secondary">Schliessen</button>
        </div>`;
}

async function createNewSyncGroup() {
    const name = (document.getElementById('new-group-name')?.value || '').trim();
    if (!name) return;
    const uploadLocal = !!document.getElementById('new-group-upload-local')?.checked;

    try {
        const created = await syncApi('/groups', { method: 'POST', body: { name } });
        syncState.activeGroupId = created.id;
        syncState.activeGroupName = created.name;
        syncState.activeGroupRole = created.role;
        saveSyncState();

        if (uploadLocal && movies.length > 0) {
            await syncPushMoviesChunked(created.id, movies, (done, total) => {
                showToast(`Lade Filme hoch: ${done}/${total}…`);
            });
            syncState.lastSyncedAt = Date.now();
            saveSyncState();
        } else {
            await syncPullFromGroup(created.id, { silent: true });
        }

        showToast(`Gruppe „${created.name}“ erstellt (du bist Group Head).`);
        await refreshGroupsDialog();
    } catch (e) {
        showToast(e.message);
    }
}

async function joinSyncGroupByCode() {
    const inviteCode = (document.getElementById('join-invite-code')?.value || '').trim().toLowerCase();
    if (!inviteCode) return;
    try {
        const joined = await syncApi('/groups/join', { method: 'POST', body: { inviteCode } });
        await selectSyncGroup(joined.groupId);
        showToast(joined.alreadyMember ? 'Du bist bereits in dieser Gruppe.' : `Gruppe beigetreten (${ROLE_LABELS[joined.role] || joined.role})!`);
        await refreshGroupsDialog();
    } catch (e) {
        showToast(e.message);
    }
}

async function selectSyncGroup(groupId) {
    // Vor erstem Wechsel von lokal -> Cloud lokale Sammlung sichern
    if (!syncState.activeGroupId && movies.length > 0) {
        try { localStorage.setItem('filmsammlung_local_backup_v1', JSON.stringify(movies)); } catch (e) {}
    }

    const res = await syncApi(`/groups/${encodeURIComponent(groupId)}/movies`);
    const groupInfo = syncGroupsCache.find(g => g.id === groupId);
    syncState.activeGroupId = groupId;
    syncState.activeGroupName = groupInfo ? groupInfo.name : 'Gruppe';
    syncState.activeGroupRole = res.role;
    syncState.lastSyncedAt = Date.now();
    saveSyncState();

    const cloudMovies = Array.isArray(res.movies) ? res.movies : [];
    if (cloudMovies.length === 0 && movies.length > 0 && canWriteSyncGroup()) {
        if (confirm(`Die Gruppe „${syncState.activeGroupName}“ ist noch leer. Möchtest du deine ${movies.length} lokalen Filme jetzt in diese Gruppe hochladen?`)) {
            await syncPushMoviesChunked(groupId, movies);
            await syncPullFromGroup(groupId, { silent: true });
            await refreshGroupsDialog();
            return;
        }
    }

    movies = cloudMovies;
    saveMovies(movies);
    applyFilters();
    ensureCollectionsLoaded();
    translateUntranslatedStoredTriggers();
    renderSyncBar();
    applyRolePermissionsUI();
    showToast(`Gruppe „${syncState.activeGroupName}“ geladen (${movies.length} Filme).`);
    await refreshGroupsDialog();
}

function switchToLocalMode() {
    syncState.activeGroupId = null;
    syncState.activeGroupName = null;
    syncState.activeGroupRole = null;
    saveSyncState();
    renderSyncBar();
    applyRolePermissionsUI();
    refreshGroupsDialog();
    showToast('Lokaler Modus aktiv. Cloud-Gruppe wird nicht weiter verändert.');
}

async function createGroupInvite(groupId) {
    const defaultRole = document.getElementById('inv-role')?.value || 'viewer';
    const expiresHours = parseInt(document.getElementById('inv-hours')?.value || '168', 10);
    const maxRaw = document.getElementById('inv-max')?.value || '';
    const maxUses = maxRaw ? parseInt(maxRaw, 10) : null;

    try {
        const inv = await syncApi(`/groups/${encodeURIComponent(groupId)}/invites`, {
            method: 'POST',
            body: { defaultRole, expiresHours, maxUses }
        });
        lastCreatedInvite = { groupId, ...inv };
        showToast('Einladungscode erstellt.');
        await refreshGroupsDialog();
    } catch (e) {
        showToast(e.message);
    }
}

async function revokeGroupInvite(groupId, inviteId) {
    try {
        await syncApi(`/groups/${encodeURIComponent(groupId)}/invites/${encodeURIComponent(inviteId)}`, { method: 'DELETE' });
        showToast('Einladung widerrufen.');
        await refreshGroupsDialog();
    } catch (e) {
        showToast(e.message);
    }
}

async function changeMemberRole(groupId, targetUserId, nextRole) {
    try {
        await syncApi(`/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(targetUserId)}`, {
            method: 'PATCH',
            body: { role: nextRole }
        });
        showToast(`Rolle geändert auf: ${ROLE_LABELS[nextRole] || nextRole}`);
        await refreshGroupsDialog();
    } catch (e) {
        showToast(e.message);
        await refreshGroupsDialog();
    }
}

async function removeGroupMember(groupId, targetUserId, displayName) {
    if (!confirm(`Zugriff für „${displayName}“ wirklich entziehen?`)) return;
    try {
        await syncApi(`/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(targetUserId)}`, { method: 'DELETE' });
        showToast(`${displayName} wurde entfernt.`);
        await refreshGroupsDialog();
    } catch (e) {
        showToast(e.message);
    }
}

async function renameActiveGroup(groupId) {
    const name = (document.getElementById('rename-group-input')?.value || '').trim();
    if (!name) return;
    try {
        const r = await syncApi(`/groups/${encodeURIComponent(groupId)}`, { method: 'PATCH', body: { name } });
        syncState.activeGroupName = r.name;
        saveSyncState();
        showToast(`Gruppe umbenannt in „${r.name}“.`);
        await refreshGroupsDialog();
    } catch (e) {
        showToast(e.message);
    }
}

async function deleteActiveGroup(groupId, name) {
    if (!confirm(`Gruppe „${name}“ inklusive aller synchronisierten Filme und Einladungen endgültig vom Server löschen?`)) return;
    try {
        await syncApi(`/groups/${encodeURIComponent(groupId)}`, { method: 'DELETE' });
        if (syncState.activeGroupId === groupId) {
            syncState.activeGroupId = null;
            syncState.activeGroupName = null;
            syncState.activeGroupRole = null;
            saveSyncState();
        }
        showToast(`Gruppe „${name}“ dauerhaft gelöscht.`);
        await refreshGroupsDialog();
    } catch (e) {
        showToast(e.message);
    }
}

async function leaveGroupSelf(groupId, name) {
    if (!confirm(`Gruppe „${name}“ wirklich verlassen?`)) return;
    try {
        await syncApi(`/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(syncState.user.userId)}`, { method: 'DELETE' });
        syncState.activeGroupId = null;
        syncState.activeGroupName = null;
        syncState.activeGroupRole = null;
        saveSyncState();
        showToast(`Du hast „${name}“ verlassen.`);
        await refreshGroupsDialog();
    } catch (e) {
        showToast(e.message);
    }
}

// ===================================================================
// Film-Synchronisation (Pull / Batch-Upsert / Delete)
// ===================================================================

async function syncPullFromGroup(groupId = syncState.activeGroupId, opts = {}) {
    if (!groupId || !isSyncAuthenticated()) return;
    syncBusy = true;
    renderSyncBar();
    try {
        const res = await syncApi(`/groups/${encodeURIComponent(groupId)}/movies`);
        syncState.activeGroupRole = res.role;
        syncState.lastSyncedAt = Date.now();
        saveSyncState();

        movies = Array.isArray(res.movies) ? res.movies : [];
        saveMovies(movies);
        applyFilters();
        ensureCollectionsLoaded();
        translateUntranslatedStoredTriggers();

        if (!opts.silent) {
            showToast(`Synchronisiert: ${movies.length} Filme geladen.`);
        }
    } catch (e) {
        if (!opts.silent) showToast(e.message);
    } finally {
        syncBusy = false;
        renderSyncBar();
        applyRolePermissionsUI();
    }
}

async function manualSyncNow() {
    if (!isSyncActive()) return;
    await syncPullFromGroup(syncState.activeGroupId, { silent: false });
}

async function syncPushMoviesChunked(groupId, list, onProgress) {
    if (!groupId || !Array.isArray(list) || list.length === 0) return;
    const CHUNK = 100;
    for (let i = 0; i < list.length; i += CHUNK) {
        const slice = list.slice(i, i + CHUNK);
        await syncApi(`/groups/${encodeURIComponent(groupId)}/movies`, {
            method: 'PUT',
            body: { movies: slice },
            timeoutMs: 30000
        });
        if (onProgress) onProgress(Math.min(i + slice.length, list.length), list.length);
    }
}

async function uploadCurrentCollectionToActiveGroup() {
    if (!isSyncActive() || !canWriteSyncGroup() || movies.length === 0) return;
    try {
        syncBusy = true;
        renderSyncBar();
        await syncPushMoviesChunked(syncState.activeGroupId, movies, (done, total) => {
            showToast(`Synchronisiere ${done}/${total} Filme…`);
        });
        syncState.lastSyncedAt = Date.now();
        saveSyncState();
        showToast(`${movies.length} Filme in Gruppe gespeichert.`);
    } catch (e) {
        showToast(e.message);
    } finally {
        syncBusy = false;
        renderSyncBar();
    }
}

function syncOnMoviesUpserted(movieList, previousSyncKey) {
    if (!isSyncActive() || !canWriteSyncGroup()) return;
    const valid = (movieList || []).filter(m => m && String(m.title || '').trim());
    if (valid.length === 0 && !previousSyncKey) return;

    (async () => {
        try {
            if (previousSyncKey && valid.length === 1) {
                const nextKey = computeMovieSyncKey(valid[0]);
                if (nextKey && previousSyncKey !== nextKey) {
                    await syncApi(`/groups/${encodeURIComponent(syncState.activeGroupId)}/movies/${encodeURIComponent(previousSyncKey)}`, { method: 'DELETE' });
                }
            }
            if (valid.length > 0) {
                await syncPushMoviesChunked(syncState.activeGroupId, valid);
            }
            syncState.lastSyncedAt = Date.now();
            saveSyncState();
            renderSyncBar();
        } catch (e) {
            showToast(`Cloud-Sync fehlgeschlagen: ${e.message}`);
        }
    })();
}

function syncOnMovieDeleted(movie) {
    if (!isSyncActive() || !canWriteSyncGroup() || !movie) return;
    const key = movie._syncKey || computeMovieSyncKey(movie);
    if (!key) return;

    (async () => {
        try {
            await syncApi(`/groups/${encodeURIComponent(syncState.activeGroupId)}/movies/${encodeURIComponent(key)}`, { method: 'DELETE' });
            syncState.lastSyncedAt = Date.now();
            saveSyncState();
            renderSyncBar();
        } catch (e) {
            showToast(`Cloud-Löschen fehlgeschlagen: ${e.message}`);
        }
    })();
}

async function syncOnCollectionReplaced(removedMovies, currentMovies) {
    if (!isSyncActive() || !canWriteSyncGroup()) return;
    try {
        for (const m of removedMovies || []) {
            const k = m._syncKey || computeMovieSyncKey(m);
            if (k) {
                await syncApi(`/groups/${encodeURIComponent(syncState.activeGroupId)}/movies/${encodeURIComponent(k)}`, { method: 'DELETE' });
            }
        }
        if (currentMovies && currentMovies.length > 0) {
            await syncPushMoviesChunked(syncState.activeGroupId, currentMovies);
        }
        syncState.lastSyncedAt = Date.now();
        saveSyncState();
        renderSyncBar();
    } catch (e) {
        showToast(`Cloud-Abgleich fehlgeschlagen: ${e.message}`);
    }
}

async function copyTextToClipboard(text, toastMsg) {
    try {
        await navigator.clipboard.writeText(text);
        showToast(toastMsg || 'Kopiert');
    } catch (e) {
        showToast('Kopieren fehlgeschlagen');
    }
}
