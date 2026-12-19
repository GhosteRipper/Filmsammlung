/**
 * Hardened Cloudflare Worker proxy for DoesTheDogDie (ddd-proxy)
 * Supports 3 API keys with automatic ordered failover (1 -> 2 -> 3).
 *
 * Configure keys as encrypted Cloudflare Worker secrets (NEVER hardcode them):
 *   npx wrangler secret put DTDD_API_KEY_1   # primary key
 *   npx wrangler secret put DTDD_API_KEY_2   # backup key
 *   npx wrangler secret put DTDD_API_KEY_3   # third fallback key
 *
 * Also supports legacy `DTDD_API_KEY` or comma-separated `DTDD_API_KEYS`
 * if any of those are already configured in Cloudflare.
 *
 * Expected client call:
 *   GET https://ddd-proxy.luca-mathias.workers.dev/?url=https%3A%2F%2Fwww.doesthedogdie.com%2Fdddsearch%3Fq%3Dinception
 *   GET https://ddd-proxy.luca-mathias.workers.dev/?url=https%3A%2F%2Fwww.doesthedogdie.com%2Fmedia%2F12345
 *   GET https://ddd-proxy.luca-mathias.workers.dev/health
 */

const DTDD_HOST = 'www.doesthedogdie.com';
const DEFAULT_ALLOWED_ORIGINS = [
  'https://filmsammlung.local',
  'https://filmsammlung.github.io'
];
const UPSTREAM_TIMEOUT_MS = 12000;
const FAILOVER_STATUSES = new Set([401, 403, 429]);

function parseAllowedOrigins(env) {
  const raw = String(env.ALLOWED_ORIGINS || '').trim();
  if (!raw) return DEFAULT_ALLOWED_ORIGINS;
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildCorsHeaders(request, allowedOrigins) {
  const origin = request.headers.get('Origin') || '';
  const headers = new Headers({
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Accept, Content-Type',
    'Access-Control-Expose-Headers': 'Retry-After, X-DTDD-Key-Slot, X-RateLimit-Remaining, X-RateLimit-Reset',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store'
  });

  if (allowedOrigins.includes('*')) {
    headers.set('Access-Control-Allow-Origin', '*');
  } else if (origin && allowedOrigins.includes(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
  }
  return headers;
}

function jsonResponse(data, status, corsHeaders) {
  const headers = new Headers(corsHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(data), { status, headers });
}

function loadApiKeys(env) {
  const ordered = [
    env.DTDD_API_KEY_1,
    env.DTDD_API_KEY_2,
    env.DTDD_API_KEY_3,
    env.DTDD_API_KEY,
    env.DTDD_API_KEY_BACKUP
  ];

  const listKeys = String(env.DTDD_API_KEYS || '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);

  const seen = new Set();
  const keys = [];
  for (const raw of [...ordered, ...listKeys]) {
    const key = String(raw || '').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
  }
  return keys;
}

function validateTargetUrl(rawTarget) {
  if (!rawTarget) {
    return { error: 'Missing url parameter' };
  }
  let parsed;
  try {
    parsed = new URL(rawTarget);
  } catch {
    return { error: 'Invalid url parameter' };
  }

  if (parsed.protocol !== 'https:' || parsed.hostname !== DTDD_HOST || parsed.port !== '') {
    return { error: 'Only https://www.doesthedogdie.com URLs are allowed' };
  }

  // Strictly allow only the endpoints used by Filmsammlung (prevents open-proxy SSRF)
  const isSearch = parsed.pathname === '/dddsearch';
  const isMedia = /^\/media\/\d+$/.test(parsed.pathname);
  if (!isSearch && !isMedia) {
    return { error: 'Unsupported DoesTheDogDie endpoint' };
  }

  if (isSearch) {
    const allowedParams = new URLSearchParams();
    const imdb = parsed.searchParams.get('imdb');
    const q = parsed.searchParams.get('q');
    if (imdb) allowedParams.set('imdb', imdb.trim());
    if (q) allowedParams.set('q', q.trim());
    if (!allowedParams.has('imdb') && !allowedParams.has('q')) {
      return { error: 'Search requires imdb or q parameter' };
    }
    parsed.search = allowedParams.toString();
  } else {
    parsed.search = '';
  }

  parsed.hash = '';
  return { url: parsed.toString() };
}

async function fetchWithTimeout(url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      redirect: 'manual',
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request, env) {
    const reqUrl = new URL(request.url);
    const allowedOrigins = parseAllowedOrigins(env);
    const corsHeaders = buildCorsHeaders(request, allowedOrigins);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
    }

    const keys = loadApiKeys(env);
    const rawTarget = reqUrl.searchParams.get('url');

    if (reqUrl.pathname === '/health' || (reqUrl.pathname === '/' && !rawTarget)) {
      return jsonResponse({ ok: true, service: 'ddd-proxy', configuredKeys: keys.length }, 200, corsHeaders);
    }

    const origin = request.headers.get('Origin');
    if (origin && !allowedOrigins.includes('*') && !allowedOrigins.includes(origin)) {
      return jsonResponse({ error: 'Origin not allowed' }, 403, corsHeaders);
    }

    if (keys.length === 0) {
      return jsonResponse(
        { error: 'No DTDD API keys configured (set DTDD_API_KEY_1..3 as Worker secrets).' },
        503,
        corsHeaders
      );
    }

    // Match original Worker behavior: accept either ?url=https://www.doesthedogdie.com/...
    // or direct paths like /dddsearch?q=... and /media/12345
    const candidateUrl = rawTarget || `https://${DTDD_HOST}${reqUrl.pathname}${reqUrl.search}`;
    const validation = validateTargetUrl(candidateUrl);
    if (validation.error) {
      return jsonResponse({ error: validation.error }, 400, corsHeaders);
    }

    let lastResponse = null;
    let lastKeySlot = 0;
    let lastRetryAfter = null;
    let lastNetworkError = null;

    for (let i = 0; i < keys.length; i++) {
      const slot = i + 1;
      try {
        const upstream = await fetchWithTimeout(
          validation.url,
          {
            method: 'GET',
            headers: {
              'Accept': 'application/json',
              'X-API-KEY': keys[i]
            }
          },
          UPSTREAM_TIMEOUT_MS
        );

        lastResponse = upstream;
        lastKeySlot = slot;

        const retryAfter = upstream.headers.get('Retry-After');
        if (retryAfter) lastRetryAfter = retryAfter;

        // Fail over on auth failure, rate limit, or upstream 5xx errors
        if (FAILOVER_STATUSES.has(upstream.status) || upstream.status >= 500) {
          if (i < keys.length - 1) {
            continue;
          }
        }
        break;
      } catch (err) {
        lastNetworkError = err;
        if (i < keys.length - 1) {
          continue;
        }
      }
    }

    if (!lastResponse) {
      return jsonResponse(
        {
          error: 'All upstream attempts failed',
          detail: lastNetworkError && lastNetworkError.name === 'AbortError' ? 'timeout' : 'network_error'
        },
        502,
        corsHeaders
      );
    }

    const outHeaders = new Headers(corsHeaders);
    outHeaders.set('Content-Type', lastResponse.headers.get('Content-Type') || 'application/json; charset=utf-8');
    outHeaders.set('X-DTDD-Key-Slot', String(lastKeySlot));

    for (const h of ['Retry-After', 'X-RateLimit-Remaining', 'X-RateLimit-Reset']) {
      const val = lastResponse.headers.get(h);
      if (val) outHeaders.set(h, val);
    }
    if (lastRetryAfter && !outHeaders.has('Retry-After')) {
      outHeaders.set('Retry-After', lastRetryAfter);
    }

    const body = await lastResponse.text();
    return new Response(body, {
      status: lastResponse.status,
      headers: outHeaders
    });
  }
};
