# Filmsammlung – Cloudflare D1 + Worker Setup Tutorial

Diese Anleitung richtet deine kostenlose Datenbank + Sync-API mit **Cloudflare D1** und einem **Cloudflare Worker** ein – komplett **ohne Google-Konto** und **ohne E-Mail-Login** für Benutzer.

---

## 1. Voraussetzungen (ohne Google-Konto)
1. **Cloudflare-Konto** (mit E-Mail + Passwort oder GitHub SSO, kein Google-Konto nötig).
2. **Node.js** (v18+) lokal installiert.
3. Im Ordner `cloudflare-d1-worker/` arbeiten.

---

## 2. D1-Datenbank anlegen & Schema einspielen

```bash
cd cloudflare-d1-worker

# Bei Cloudflare anmelden (öffnet Browser zur Bestätigung)
npx wrangler login

# Kostenlose D1-Datenbank erstellen
npx wrangler d1 create filmsammlung-db
```

Wrangler gibt dir eine `database_id` (UUID) aus. Trage diese in `wrangler.jsonc` bei `"database_id": "..."` ein.

Anschliessend die Tabellen aus `schema.sql` erstellen:

```bash
npx wrangler d1 execute filmsammlung-db --remote --file=./schema.sql
```

---

## 3. Signing-Secret setzen & CORS konfigurieren

1. Öffne `wrangler.jsonc` und prüfe `ALLOWED_ORIGINS` (`https://filmsammlung.local,https://filmsammlung.github.io` plus ggf. deine Web-App-Domain).
2. Setze ein kryptografisch zufälliges `AUTH_SECRET` und `DATA_ENC_KEY` (je mind. 32 Zeichen, bleiben serverseitig bei Cloudflare):

```bash
# Beispiel zum Erzeugen eines Secrets unter Linux/macOS:
openssl rand -hex 32

# Secrets hochladen (Werte bei Aufforderung einfügen):
npx wrangler secret put AUTH_SECRET
npx wrangler secret put DATA_ENC_KEY
```

---

## 4. Verifizierte Android App Links (`filmsammlung.github.io`) konfigurieren

1. Öffne in der Google Play Console **Einrichtung → App-Signatur** (App Integrity → Play App Signing) und kopiere den **SHA-256-Zertifikatsfingerabdruck** (App-Signaturschlüssel, Format `AA:BB:CC:...`).
2. `https://filmsammlung.github.io/.well-known/assetlinks.json` und `/invite/index.html` werden über GitHub Pages ausgeliefert (dort den SHA-256-Fingerabdruck für `com.aistudio.filmsammlung.chvklm` hinterlegen).
3. In `wrangler.jsonc` ist `https://filmsammlung.github.io` bereits in `ALLOWED_ORIGINS` und als `WEB_APP_URL` eingetragen.

---

## 5. Worker initialisieren, deployen & später aktualisieren

### A) Per CLI (lokal)
```bash
cd cloudflare-d1-worker

# Einmalig anmelden
npx wrangler login

# Worker erstmalig deployen oder nach Änderungen an src/worker.js / wrangler.jsonc aktualisieren
npx wrangler deploy
```

Prüfen (ohne 301/302-Redirect, HTTP 200):
```bash
curl -i https://filmsammlung.github.io/.well-known/assetlinks.json
curl -i https://filmsammlung.github.io/invite/AB12CD34
curl -i https://filmsammlung-db.<dein-subdomain>.workers.dev/health
```

### B) Per Cloudflare Dashboard (ohne APK-Neuveröffentlichung)
Um den **SHA-256-Fingerabdruck** oder die **Invite-Landingpage** später ohne neues APK zu aktualisieren:
1. Im Cloudflare Dashboard **Workers & Pages → filmsammlung-db → Settings → Variables and Secrets** öffnen.
2. `ANDROID_SHA256_FINGERPRINTS` (oder `WEB_APP_URL`) bearbeiten und **Deploy** klicken – Änderungen greifen sofort ohne APK-Update.
3. Für Code-Anpassungen an `/invite*` im Dashboard **Edit code** wählen, `src/worker.js` anpassen und **Deploy** klicken.

### C) Per GitHub Actions
Der Workflow `.github/workflows/deploy-worker.yml` deployt Änderungen unter `cloudflare-d1-worker/` automatisch, sobald die Repository-Secrets `CLOUDFLARE_API_TOKEN` und `CLOUDFLARE_ACCOUNT_ID` in GitHub hinterlegt sind.

---

## 5. Minimales Frontend-Beispiel (Static HTML/JS)

```javascript
const SYNC_WORKER_URL = 'https://filmsammlung-db.<dein-subdomain>.workers.dev';
const STORAGE_AUTH = 'filmsammlung_sync_auth_v1';

async function syncFetch(path, options = {}) {
    const auth = JSON.parse(localStorage.getItem(STORAGE_AUTH) || 'null');
    const headers = {
        'Content-Type': 'application/json',
        ...(auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}),
        ...(options.headers || {})
    };
    const res = await fetch(`${SYNC_WORKER_URL}${path}`, {
        ...options,
        headers,
        cache: 'no-store',
        referrerPolicy: 'strict-origin'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
}

// 1. Automatische anonyme Registrierung beim ersten Start (kein E-Mail/Google)
async function ensureAccount(displayName = 'Film-Fan') {
    let auth = JSON.parse(localStorage.getItem(STORAGE_AUTH) || 'null');
    if (auth?.token) return auth;

    auth = await syncFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ displayName })
    });
    // Wichtig: auth.recoveryCode dem Benutzer einmalig zum Notieren anzeigen!
    localStorage.setItem(STORAGE_AUTH, JSON.stringify({
        userId: auth.userId,
        displayName: auth.displayName,
        token: auth.token
    }));
    return auth;
}

// 2. Konto auf neuem Gerät mit Recovery-Code wiederherstellen
async function recoverAccount(recoveryCode) {
    const auth = await syncFetch('/auth/recover', {
        method: 'POST',
        body: JSON.stringify({ recoveryCode })
    });
    localStorage.setItem(STORAGE_AUTH, JSON.stringify({
        userId: auth.userId,
        displayName: auth.displayName,
        token: auth.token
    }));
    return auth;
}

// 3. Neue Gruppe erstellen (Ersteller wird automatisch Group Head)
async function createSharedGroup(groupName) {
    await ensureAccount();
    return syncFetch('/groups', {
        method: 'POST',
        body: JSON.stringify({ name: groupName })
    });
}

// 4. Einladung erstellen (nur Group Head / Co-Head)
async function createGroupInvite(groupId, defaultRole = 'viewer') {
    return syncFetch(`/groups/${groupId}/invites`, {
        method: 'POST',
        body: JSON.stringify({ defaultRole, expiresHours: 168 })
    });
}

// 5. Über Einladungs-Code beitreten
async function joinSharedGroup(inviteCode) {
    await ensureAccount();
    return syncFetch('/groups/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode })
    });
}

// 6. Mitgliedsrolle ändern oder Zugriff entziehen (nur Group Head / Co-Head)
async function updateMemberPermission(groupId, targetUserId, role) {
    if (role === 'revoke') {
        return syncFetch(`/groups/${groupId}/members/${targetUserId}`, { method: 'DELETE' });
    }
    return syncFetch(`/groups/${groupId}/members/${targetUserId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }) // 'viewer' | 'editor' | 'co_head'
    });
}

// 7. Filme laden / speichern (Server lehnt PUT mit 403 ab, falls Rolle = 'viewer')
async function loadGroupMovies(groupId) {
    return syncFetch(`/groups/${groupId}/movies`);
}

async function saveGroupMovies(groupId, movies) {
    return syncFetch(`/groups/${groupId}/movies`, {
        method: 'PUT',
        body: JSON.stringify({ movies })
    });
}
```
