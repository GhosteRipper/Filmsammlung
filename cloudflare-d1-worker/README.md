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

Wrangler gibt dir eine `database_id` (UUID) aus. Trage diese in `wrangler.toml` bei `database_id = "..."` ein.

Anschliessend die Tabellen aus `schema.sql` erstellen:

```bash
npx wrangler d1 execute filmsammlung-db --remote --file=./schema.sql
```

---

## 3. Signing-Secret setzen & CORS konfigurieren

1. Öffne `wrangler.toml` und passe `ALLOWED_ORIGINS` an (z. B. `https://filmsammlung.local` für die Android-App plus deine Web-Domain).
2. Setze ein kryptografisch zufälliges `AUTH_SECRET` (mind. 32 Zeichen, bleibt serverseitig bei Cloudflare):

```bash
# Beispiel zum Erzeugen eines Secrets unter Linux/macOS:
openssl rand -hex 32

# Secret hochladen (Wert bei Aufforderung einfügen):
npx wrangler secret put AUTH_SECRET
```

---

## 4. Worker deployen

```bash
npx wrangler deploy
```

Danach erhältst du deine URL, z. B.:
`https://filmsammlung-db.<dein-subdomain>.workers.dev`

Testen:
```bash
curl https://filmsammlung-db.<dein-subdomain>.workers.dev/health
# Erwartete Antwort: {"ok":true}
```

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
