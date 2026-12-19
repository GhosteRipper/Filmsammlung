// Filmsammlung - Gruppen-Einladungs-Links, Deep-Link-Parsing & Pending-Invite-Status (de-CH)

const INVITE_APP_LINK_ORIGIN = 'https://filmsammlung.github.io';
const STORAGE_KEY_PENDING_INVITE = 'filmsammlung_pending_invite_v1';

let pendingInviteCode = null;
let syncInitCompleted = false;
let lastHandledLocationHref = null;
let inviteAppliedNotice = null;
let inviteNavigationListenersBound = false;
let inviteFlowState = {
    code: '',
    draftValue: '',
    pending: false,
    userEdited: false,
    error: null,
    updatedAt: 0
};

function loadInviteFlowState() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_PENDING_INVITE) || 'null');
        if (raw && typeof raw === 'object') {
            inviteFlowState = {
                code: typeof raw.code === 'string' ? raw.code : '',
                draftValue: typeof raw.draftValue === 'string' ? raw.draftValue : '',
                pending: !!raw.pending,
                userEdited: !!raw.userEdited,
                error: typeof raw.error === 'string' && raw.error ? raw.error : null,
                updatedAt: Number(raw.updatedAt || 0)
            };
            pendingInviteCode = inviteFlowState.pending && inviteFlowState.code ? inviteFlowState.code : null;
            return;
        }
    } catch (e) {}
    inviteFlowState = { code: '', draftValue: '', pending: false, userEdited: false, error: null, updatedAt: 0 };
    pendingInviteCode = null;
}

function saveInviteFlowState() {
    pendingInviteCode = inviteFlowState.pending && inviteFlowState.code ? inviteFlowState.code : null;
    try {
        if (!inviteFlowState.pending && !inviteFlowState.code && !inviteFlowState.draftValue && !inviteFlowState.error) {
            localStorage.removeItem(STORAGE_KEY_PENDING_INVITE);
        } else {
            localStorage.setItem(STORAGE_KEY_PENDING_INVITE, JSON.stringify(inviteFlowState));
        }
    } catch (e) {}
}

function clearInviteFlowState() {
    inviteAppliedNotice = null;
    inviteFlowState = { code: '', draftValue: '', pending: false, userEdited: false, error: null, updatedAt: 0 };
    saveInviteFlowState();
}

function decodeInviteSegment(raw) {
    if (!raw) return '';
    try {
        return decodeURIComponent(String(raw));
    } catch (e) {
        return String(raw);
    }
}

function parseInvitePathSegment(rawPath) {
    if (!rawPath) return null;
    const segments = String(rawPath).split('/');
    for (let i = 0; i < segments.length; i++) {
        if (String(segments[i]).toLowerCase() === 'invite') {
            const next = segments[i + 1] != null ? decodeInviteSegment(segments[i + 1]).trim() : '';
            if (next.toLowerCase() === 'index.html' || next.toLowerCase() === 'index.htm') {
                return '';
            }
            return next;
        }
    }
    return null;
}

function parseInviteDetails(raw, options = {}) {
    const text = String(raw || '').trim();
    if (!text) {
        return { detected: false, code: '', rawCode: '', error: null, reason: null };
    }

    const urlOnly = !!options.urlOnly;
    const looksLikeUrl = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) || text.startsWith('/') || text.startsWith('?') || text.startsWith('#') || /[?&#/]/.test(text);

    let detected = !urlOnly && !looksLikeUrl;
    let candidate = !urlOnly && !looksLikeUrl ? text : '';

    if (looksLikeUrl) {
        let protocol = '';
        let hostname = '';
        let pathname = '';
        let queryString = '';
        let hashString = '';

        try {
            const baseHref = (typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol))
                ? window.location.href
                : `${INVITE_APP_LINK_ORIGIN}/filmsammlung.html`;
            const parsed = new URL(text, baseHref);
            protocol = (parsed.protocol || '').toLowerCase();
            hostname = (parsed.hostname || '').toLowerCase();
            pathname = parsed.pathname || '';
            queryString = parsed.search || '';
            hashString = parsed.hash || '';
        } catch (e) {
            const hashSplit = text.split('#');
            const beforeHash = hashSplit[0] || '';
            hashString = hashSplit.length > 1 ? `#${hashSplit.slice(1).join('#')}` : '';
            const qSplit = beforeHash.split('?');
            pathname = qSplit[0] || '';
            queryString = qSplit.length > 1 ? `?${qSplit.slice(1).join('?')}` : '';
            const schemeMatch = pathname.match(/^([a-z][a-z0-9+.-]*):\/\/([^/]*)(.*)$/i);
            if (schemeMatch) {
                protocol = `${schemeMatch[1].toLowerCase()}:`;
                hostname = (schemeMatch[2] || '').toLowerCase();
                pathname = schemeMatch[3] || '';
            }
        }

        const isCustomInviteScheme =
            (protocol === 'app:' && hostname === 'invite') ||
            (protocol === 'filmsammlung:' && (hostname === 'join' || hostname === 'invite'));

        const searchParams = new URLSearchParams(queryString.startsWith('?') ? queryString.slice(1) : queryString);
        const hashRaw = hashString.startsWith('#') ? hashString.slice(1) : hashString;
        const hashQIdx = hashRaw.indexOf('?');
        const hashPath = hashQIdx >= 0 ? hashRaw.slice(0, hashQIdx) : hashRaw;
        const hashParams = new URLSearchParams(hashQIdx >= 0 ? hashRaw.slice(hashQIdx + 1) : '');

        const hasPrimaryQuery =
            searchParams.has('code') || searchParams.has('invite') ||
            hashParams.has('code') || hashParams.has('invite');
        const hasGroupQuery = searchParams.has('group') || hashParams.has('group');

        if (hasPrimaryQuery) {
            detected = true;
            candidate = (
                searchParams.get('code') ??
                searchParams.get('invite') ??
                hashParams.get('code') ??
                hashParams.get('invite') ??
                ''
            ).trim();
        } else {
            const pathSeg = parseInvitePathSegment(pathname);
            const hashPathSeg = parseInvitePathSegment(hashPath);
            const resolvedPathSeg = pathSeg !== null ? pathSeg : hashPathSeg;
            if (resolvedPathSeg !== null && resolvedPathSeg.trim() !== '') {
                detected = true;
                candidate = resolvedPathSeg.trim();
            } else if (hasGroupQuery) {
                detected = true;
                candidate = (searchParams.get('group') ?? hashParams.get('group') ?? '').trim();
            } else if (resolvedPathSeg !== null) {
                detected = true;
                candidate = '';
            } else if (isCustomInviteScheme) {
                detected = true;
                const cleanSeg = String(pathname || '').replace(/^\/+|\/+$/g, '').split('/')[0] || '';
                candidate = decodeInviteSegment(cleanSeg).trim();
            } else if (!urlOnly) {
                const m = text.match(/[?&](?:invite|code|group)=([^&#\s]*)/i);
                if (m) {
                    detected = true;
                    candidate = decodeInviteSegment(m[1]).trim();
                } else {
                    detected = true;
                    candidate = text;
                }
            }
        }
    }

    if (!detected) {
        return { detected: false, code: '', rawCode: '', error: null, reason: null };
    }

    const trimmed = String(candidate || '').trim();
    if (!trimmed) {
        return {
            detected: true,
            code: '',
            rawCode: '',
            reason: 'missing',
            error: 'Der Einladungs-Link enthält keinen Code. Du kannst den 8-stelligen Code auch manuell eingeben.'
        };
    }

    const clean = trimmed.replace(/[\s-]+/g, '');
    if (!clean) {
        return {
            detected: true,
            code: '',
            rawCode: trimmed,
            reason: 'missing',
            error: 'Der Einladungs-Link enthält keinen gültigen Code. Bitte Code manuell eingeben.'
        };
    }
    if (!/^[A-Za-z0-9]+$/.test(clean)) {
        return {
            detected: true,
            code: '',
            rawCode: trimmed,
            reason: 'malformed',
            error: 'Der Einladungscode ist ungültig formatiert (nur Buchstaben und Zahlen erlaubt). Bitte Code prüfen oder manuell eingeben.'
        };
    }
    if (/^[a-f0-9]{32}$/i.test(clean)) {
        return { detected: true, code: clean.toLowerCase(), rawCode: trimmed, error: null, reason: null };
    }
    if (/^[A-Za-z0-9]{8}$/.test(clean)) {
        return { detected: true, code: clean.toUpperCase(), rawCode: trimmed, error: null, reason: null };
    }
    return {
        detected: true,
        code: '',
        rawCode: trimmed,
        reason: 'malformed',
        error: 'Ungültiger Einladungscode (erwartet werden 8 Zeichen). Bitte Code prüfen oder manuell eingeben.'
    };
}

function parseInviteInput(raw) {
    return parseInviteDetails(raw).code;
}

function extractInviteFromLocation() {
    try {
        if (!window.location || !window.location.href) {
            return { detected: false, code: '', rawCode: '', error: null, reason: null };
        }
        return parseInviteDetails(window.location.href, { urlOnly: true });
    } catch (e) {
        return { detected: false, code: '', rawCode: '', error: null, reason: null };
    }
}

function cleanInviteFromLocationUrl() {
    try {
        if (!window.location || !window.history || typeof window.history.replaceState !== 'function') return;
        const url = new URL(window.location.href);
        let changed = false;
        if (url.searchParams.has('invite')) {
            url.searchParams.delete('invite');
            changed = true;
        }
        if (url.searchParams.has('code')) {
            url.searchParams.delete('code');
            changed = true;
        }
        if (url.searchParams.has('group')) {
            url.searchParams.delete('group');
            changed = true;
        }
        if (url.hash && (/[?&](?:invite|code|group)=/i.test(url.hash) || /\/invite(?:\/|$)/i.test(url.hash))) {
            url.hash = '';
            changed = true;
        }
        if (changed) {
            const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
            window.history.replaceState({}, '', cleanUrl);
            lastHandledLocationHref = window.location.href;
        }
    } catch (e) {}
}

function buildInviteLink(code) {
    const cleanCode = parseInviteInput(code) || String(code || '').trim();
    if (!cleanCode) return `${INVITE_APP_LINK_ORIGIN}/invite`;
    return `${INVITE_APP_LINK_ORIGIN}/invite/${encodeURIComponent(cleanCode)}`;
}

async function copyInviteText(text, toastMsg) {
    const val = String(text || '');
    if (!val) return false;
    const inviteTr = (k, fb, vars) => (typeof t === 'function' ? t(k, fb, vars) : fb);
    try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(val);
            if (typeof showToast === 'function') showToast(toastMsg || inviteTr('invite_copied', 'Kopiert'));
            return true;
        }
    } catch (e) {}

    try {
        const ta = document.createElement('textarea');
        ta.value = val;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) {
            if (typeof showToast === 'function') showToast(toastMsg || inviteTr('invite_copied', 'Kopiert'));
            return true;
        }
    } catch (e) {}

    if (typeof showToast === 'function') showToast(inviteTr('invite_copy_failed', 'Kopieren fehlgeschlagen'));
    return false;
}

function copyInviteCode(code) {
    const msg = typeof t === 'function' ? t('grp_code_copied', '8-stelliger Code kopiert') : '8-stelliger Code kopiert';
    return copyInviteText(parseInviteInput(code) || String(code || '').trim(), msg);
}

function copyInviteLink(code) {
    const msg = typeof t === 'function' ? t('grp_link_copied', 'Einladungs-Link kopiert') : 'Einladungs-Link kopiert';
    return copyInviteText(buildInviteLink(code), msg);
}

function setIncomingInviteState(details) {
    inviteAppliedNotice = null;
    inviteFlowState = {
        code: details.code || '',
        draftValue: details.code || details.rawCode || '',
        pending: true,
        userEdited: false,
        error: details.error || null,
        updatedAt: Date.now()
    };
    saveInviteFlowState();
}

function renderJoinInviteFeedback() {
    const box = document.getElementById('join-invite-feedback');
    if (!box) return;
    if (inviteFlowState.error) {
        box.style.display = 'block';
        box.style.color = 'var(--danger)';
        box.textContent = inviteFlowState.error;
        return;
    }
    if (inviteAppliedNotice) {
        box.style.display = 'block';
        box.style.color = 'var(--success)';
        box.textContent = inviteAppliedNotice;
        return;
    }
    box.style.display = 'none';
    box.textContent = '';
}

function onJoinInviteInputChange(value) {
    const next = String(value || '');
    inviteFlowState.draftValue = next;
    inviteFlowState.userEdited = true;
    inviteFlowState.pending = false;
    inviteFlowState.error = null;
    inviteAppliedNotice = null;
    saveInviteFlowState();
    renderJoinInviteFeedback();
}

function applyInviteStateToJoinInput(options = {}) {
    const input = document.getElementById('join-invite-code');
    if (!input) return;

    const forcePending = !!options.forcePending || !!inviteFlowState.pending;
    if (forcePending) {
        const nextVal = inviteFlowState.code || inviteFlowState.draftValue || '';
        input.value = nextVal;
        inviteAppliedNotice = inviteFlowState.code && !inviteFlowState.error
            ? (typeof t === 'function'
                ? t('invite_applied_notice', 'Einladungscode „{code}“ aus Link übernommen. Jetzt beitreten oder bei Bedarf anpassen.', { code: inviteFlowState.code })
                : `Einladungscode „${inviteFlowState.code}“ aus Link übernommen. Jetzt beitreten oder bei Bedarf anpassen.`)
            : null;
        inviteFlowState.pending = false;
        inviteFlowState.userEdited = false;
        inviteFlowState.draftValue = nextVal;
        saveInviteFlowState();
    } else if (!inviteFlowState.userEdited && options.preservedValue !== undefined) {
        input.value = options.preservedValue;
    }

    renderJoinInviteFeedback();

    if (options.focus) {
        try {
            input.scrollIntoView({ block: 'nearest' });
            input.focus();
            if (input.value && typeof input.setSelectionRange === 'function') {
                const len = input.value.length;
                input.setSelectionRange(len, len);
            }
        } catch (e) {}
    }
}

function isSyncDialogOpen(dlg) {
    return !!(dlg && (dlg.open === true || (dlg.classList && dlg.classList.contains('open'))));
}

async function routePendingInviteAfterTrigger() {
    if (!inviteFlowState.pending) return;
    if (typeof toggleSyncSection === 'function') toggleSyncSection(true);
    if (typeof isSyncAuthenticated === 'function' && !isSyncAuthenticated()) {
        const accDlg = document.getElementById('account-dialog');
        if (isSyncDialogOpen(accDlg)) {
            if (typeof renderAccountDialogBody === 'function') renderAccountDialogBody();
        } else if (typeof openAccountDialog === 'function') {
            openAccountDialog('register');
        }
        if (inviteFlowState.error) {
            if (typeof showToast === 'function') showToast(inviteFlowState.error);
        } else if (inviteFlowState.code) {
            const msg = typeof t === 'function'
                ? t('invite_pending_login_toast', 'Einladungscode ({code}) vorgemerkt. Bitte zuerst anmelden oder Konto erstellen.', { code: inviteFlowState.code })
                : `Einladungscode (${inviteFlowState.code}) vorgemerkt. Bitte zuerst anmelden oder Konto erstellen.`;
            if (typeof showToast === 'function') showToast(msg);
        }
        return;
    }

    const groupsDlg = document.getElementById('groups-dialog');
    if (isSyncDialogOpen(groupsDlg) && document.getElementById('join-invite-code')) {
        applyInviteStateToJoinInput({ forcePending: true, focus: true });
    } else if (typeof openGroupsDialog === 'function') {
        await openGroupsDialog({ focusInvite: true });
    }
    if (inviteFlowState.error) {
        if (typeof showToast === 'function') showToast(inviteFlowState.error);
    } else if (inviteFlowState.code) {
        const msg = typeof t === 'function'
            ? t('invite_inserted_toast', 'Einladungscode „{code}“ eingefügt.', { code: inviteFlowState.code })
            : `Einladungscode „${inviteFlowState.code}“ eingefügt.`;
        if (typeof showToast === 'function') showToast(msg);
    }
}

function checkLocationForNewInvite() {
    if (typeof window === 'undefined' || !window.location || !window.location.href) return;
    const rawHref = window.location.href;
    if (rawHref === lastHandledLocationHref) return;
    lastHandledLocationHref = rawHref;
    const details = extractInviteFromLocation();
    if (details.detected) {
        cleanInviteFromLocationUrl();
        window.handleIncomingInviteCode(details.code || rawHref);
    }
}

function bindInviteNavigationListeners() {
    if (inviteNavigationListenersBound || typeof window === 'undefined') return;
    inviteNavigationListenersBound = true;
    window.addEventListener('hashchange', checkLocationForNewInvite);
    window.addEventListener('popstate', checkLocationForNewInvite);
    if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                checkLocationForNewInvite();
            }
        });
    }
}

window.handleIncomingInviteCode = async function(raw) {
    const details = parseInviteDetails(raw);
    if (!details.detected) return;
    setIncomingInviteState(details);
    if (!syncInitCompleted) {
        return;
    }
    await routePendingInviteAfterTrigger();
};
