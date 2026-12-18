/**
 * Drop-in Cloudflare Worker add-on helpers for filmsammlung-db (and tmdb / ddd-proxy / translate).
 * Implements:
 *  - Rate limiting + optional Cloudflare Turnstile check
 *  - Shared D1 API cache (TMDB / DTDD / en -> de-CH translations)
 *  - Lightweight GET /groups/:id/version with ETag & 304 Not Modified
 *  - Revocable public read-only share links (/groups/:id/shares & /public/share/:token)
 *
 * All queries are parameterized. No secrets are hardcoded.
 */

const ENC = new TextEncoder();

export async function sha256Hex(input) {
    const digest = await crypto.subtle.digest('SHA-256', ENC.encode(String(input || '')));
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

function randomToken(bytes = 24) {
    const arr = new Uint8Array(bytes);
    crypto.getRandomValues(arr);
    return btoa(String.fromCharCode(...arr))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

function jsonResp(payload, status, headers = {}) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            ...headers
        }
    });
}

/* -------------------------------------------------------------------------- */
/* 1. Rate Limiting & Optional Cloudflare Turnstile                           */
/* -------------------------------------------------------------------------- */

export async function checkRateLimit(db, request, bucketName, limit = 12, windowSec = 60) {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const ipHash = (await sha256Hex(ip)).slice(0, 24);
    const key = `${bucketName}:${ipHash}`;
    const now = Date.now();
    const windowMs = windowSec * 1000;

    const existing = await db
        .prepare('SELECT count, window_start FROM rate_limits WHERE bucket_key = ?')
        .bind(key)
        .first();

    if (!existing || now - Number(existing.window_start) >= windowMs) {
        await db
            .prepare('INSERT INTO rate_limits (bucket_key, count, window_start) VALUES (?, 1, ?) ON CONFLICT(bucket_key) DO UPDATE SET count = 1, window_start = excluded.window_start')
            .bind(key, now)
            .run();
        return { allowed: true, remaining: Math.max(0, limit - 1), retryAfterSec: 0 };
    }

    const nextCount = Number(existing.count) + 1;
    if (nextCount > limit) {
        const retryAfterSec = Math.max(1, Math.ceil((Number(existing.window_start) + windowMs - now) / 1000));
        return { allowed: false, remaining: 0, retryAfterSec };
    }

    await db
        .prepare('UPDATE rate_limits SET count = ? WHERE bucket_key = ?')
        .bind(nextCount, key)
        .run();

    return { allowed: true, remaining: Math.max(0, limit - nextCount), retryAfterSec: 0 };
}

export async function verifyTurnstile(env, token, remoteIp) {
    if (!env.TURNSTILE_SECRET_KEY) return true; // Optional: skipped until configured
    if (!token) return false;
    const form = new URLSearchParams();
    form.set('secret', env.TURNSTILE_SECRET_KEY);
    form.set('response', token);
    if (remoteIp) form.set('remoteip', remoteIp);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: form
    });
    const data = await res.json().catch(() => ({}));
    return Boolean(data.success);
}

/* -------------------------------------------------------------------------- */
/* 2. Shared Server-Side Cache (TMDB / DTDD / en -> de-CH Translate)          */
/* -------------------------------------------------------------------------- */

export async function getCached(db, cacheKey) {
    const now = Date.now();
    const row = await db
        .prepare('SELECT payload_json, expires_at FROM api_cache WHERE cache_key = ?')
        .bind(cacheKey)
        .first();
    if (!row) return null;
    if (Number(row.expires_at) <= now) {
        await db.prepare('DELETE FROM api_cache WHERE cache_key = ?').bind(cacheKey).run();
        return null;
    }
    try {
        return JSON.parse(row.payload_json);
    } catch {
        return null;
    }
}

export async function putCached(db, cacheKey, payload, ttlSeconds = 86400) {
    const now = Date.now();
    const expiresAt = now + ttlSeconds * 1000;
    await db
        .prepare('INSERT INTO api_cache (cache_key, payload_json, expires_at, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(cache_key) DO UPDATE SET payload_json = excluded.payload_json, expires_at = excluded.expires_at, updated_at = excluded.updated_at')
        .bind(cacheKey, JSON.stringify(payload), expiresAt, now)
        .run();
}

/* -------------------------------------------------------------------------- */
/* 3. Real-Time Group Sync Indicator: GET /groups/:id/version                 */
/* -------------------------------------------------------------------------- */

export async function handleGroupVersion(request, db, groupId, corsHeaders = {}) {
    const row = await db
        .prepare('SELECT COUNT(*) AS movie_count, COALESCE(MAX(updated_at), 0) AS last_updated FROM group_movies WHERE group_id = ?')
        .bind(groupId)
        .first();

    const count = Number(row?.movie_count || 0);
    const updatedAt = Number(row?.last_updated || 0);
    const version = `${updatedAt}-${count}`;
    const etag = `"${version}"`;

    if (request.headers.get('If-None-Match') === etag) {
        return new Response(null, {
            status: 304,
            headers: { ...corsHeaders, ETag: etag, 'Cache-Control': 'no-cache' }
        });
    }

    return jsonResp(
        { groupId, version, updatedAt, count },
        200,
        { ...corsHeaders, ETag: etag, 'Cache-Control': 'no-cache' }
    );
}

/* -------------------------------------------------------------------------- */
/* 4. Revocable Public Read-Only Share Links                                  */
/* -------------------------------------------------------------------------- */

export async function handleCreateShare(request, db, groupId, userId, corsHeaders = {}) {
    const body = await request.json().catch(() => ({}));
    const rawLabel = String(body?.label || 'Geteilte Filmliste').trim().slice(0, 80);
    const expiresInDays = Number(body?.expiresInDays || 0);
    const now = Date.now();
    const expiresAt = expiresInDays > 0 && expiresInDays <= 365
        ? now + expiresInDays * 86400 * 1000
        : null;

    const token = randomToken(24);
    const tokenHash = await sha256Hex(token);

    await db
        .prepare('INSERT INTO group_shares (token_hash, group_id, label, created_by, created_at, expires_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, NULL)')
        .bind(tokenHash, groupId, rawLabel, userId, now, expiresAt)
        .run();

    return jsonResp(
        {
            token,
            id: tokenHash.slice(0, 16),
            label: rawLabel,
            shareUrl: `https://filmsammlung.github.io/share/?token=${encodeURIComponent(token)}`,
            createdAt: now,
            expiresAt
        },
        201,
        corsHeaders
    );
}

export async function handleListShares(db, groupId, corsHeaders = {}) {
    const { results } = await db
        .prepare('SELECT token_hash, label, created_at, expires_at, revoked_at FROM group_shares WHERE group_id = ? AND revoked_at IS NULL ORDER BY created_at DESC')
        .bind(groupId)
        .all();

    const shares = (results || []).map((row) => ({
        id: String(row.token_hash).slice(0, 16),
        label: row.label,
        createdAt: Number(row.created_at),
        expiresAt: row.expires_at ? Number(row.expires_at) : null
    }));

    return jsonResp({ shares }, 200, corsHeaders);
}

export async function handleRevokeShare(db, groupId, shareIdPrefix, corsHeaders = {}) {
    const prefix = String(shareIdPrefix || '').replace(/[^a-f0-9]/gi, '').slice(0, 64);
    if (prefix.length < 8) {
        return jsonResp({ error: 'Ungültige Share-ID' }, 400, corsHeaders);
    }
    const now = Date.now();
    await db
        .prepare('UPDATE group_shares SET revoked_at = ? WHERE group_id = ? AND token_hash LIKE ?')
        .bind(now, groupId, `${prefix}%`)
        .run();

    return jsonResp({ ok: true, revokedId: prefix }, 200, corsHeaders);
}

/**
 * Serves a sanitized, read-only movie list for a valid share token.
 * Pass your existing decrypt function `decryptFn(ciphertext)` from worker.js.
 */
export async function handleGetPublicShare(db, rawToken, decryptFn, corsHeaders = {}) {
    const token = String(rawToken || '').trim();
    if (token.length < 16 || token.length > 128) {
        return jsonResp({ error: 'Ungültiger Freigabelink' }, 404, corsHeaders);
    }

    const tokenHash = await sha256Hex(token);
    const share = await db
        .prepare('SELECT group_id, label, expires_at, revoked_at FROM group_shares WHERE token_hash = ?')
        .bind(tokenHash)
        .first();

    if (!share || share.revoked_at) {
        return jsonResp({ error: 'Freigabelink nicht gefunden oder widerrufen' }, 404, corsHeaders);
    }
    if (share.expires_at && Number(share.expires_at) <= Date.now()) {
        return jsonResp({ error: 'Freigabelink ist abgelaufen' }, 410, corsHeaders);
    }

    const { results } = await db
        .prepare('SELECT payload_json, updated_at FROM group_movies WHERE group_id = ? ORDER BY updated_at DESC')
        .bind(share.group_id)
        .all();

    const movies = [];
    for (const row of results || []) {
        try {
            const plain = decryptFn ? await decryptFn(row.payload_json) : row.payload_json;
            const m = typeof plain === 'string' ? JSON.parse(plain) : plain;
            // Strictly allowlist public fields (never expose internal sync keys or member IDs)
            movies.push({
                title: m.title || '',
                year: m.year || null,
                fsk: m.fsk ?? 'unknown',
                genres: Array.isArray(m.genres) ? m.genres : [],
                director: m.director || '',
                runtime: m.runtime || null,
                voteAverage: m.voteAverage || 0,
                shelfCategory: m.shelfCategory || null,
                posterUrl: typeof m.posterUrl === 'string' && m.posterUrl.startsWith('https://') ? m.posterUrl : null,
                updatedAt: Number(row.updated_at)
            });
        } catch {
            // Skip unreadable rows safely
        }
    }

    return jsonResp(
        {
            label: share.label,
            count: movies.length,
            expiresAt: share.expires_at ? Number(share.expires_at) : null,
            movies
        },
        200,
        corsHeaders
    );
}
