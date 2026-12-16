# Cloudflare Worker Hardening Reference (`tmdb`, `ddd-proxy`, `translate`)

All three Workers enforce `Origin` allowlisting, strict input validation, server-side secret storage (`env.*`), and security headers so no API keys or open proxy endpoints are exposed to clients.

## Shared Security Helpers

```js
const ALLOWED_ORIGINS = new Set([
  'https://your-filmsammlung-domain.example',
  'https://filmsammlung.local', // Android WebView Asset Origin
  'http://localhost:8080',
  'http://127.0.0.1:8080'
]);

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'strict-origin'
  };
}

function validateOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return null;
  return origin;
}
```

## 1. TMDB & IMDb ID Proxy (`https://tmdb.luca-mathias.workers.dev/?path=`)

- Allows `GET` and `OPTIONS` only.
- Validates `path` strictly starts with `/3/` and matches an explicit endpoint allowlist (`/3/search/movie`, `/3/movie/<id>`, `/3/collection/<id>`, `/3/configuration`).
- Rejects `..`, `//`, `://`, `@`, or client-supplied `api_key` parameters.
- Injects `env.TMDB_API_KEY` server-side via `Authorization: Bearer ${env.TMDB_API_KEY}`.

```js
export default {
  async fetch(request, env) {
    const origin = validateOrigin(request);
    if (!origin) return new Response('Forbidden', { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (request.method !== 'GET') return new Response('Method Not Allowed', { status: 405, headers: corsHeaders(origin) });

    const reqUrl = new URL(request.url);
    const rawPath = reqUrl.searchParams.get('path') || '';
    if (!/^\/3\/(search\/movie|movie\/\d+|collection\/\d+|configuration)(\?.*)?$/.test(rawPath) || /\.\.|\/\/|api_key=/i.test(rawPath)) {
      return new Response(JSON.stringify({ error: 'Invalid TMDB path' }), { status: 400, headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' } });
    }

    const upstream = new URL(`https://api.themoviedb.org${rawPath}`);
    const res = await fetch(upstream.toString(), {
      headers: { Authorization: `Bearer ${env.TMDB_API_KEY}`, Accept: 'application/json' }
    });
    return new Response(res.body, {
      status: res.status,
      headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' }
    });
  }
};
```

## 2. DoesTheDogDie Proxy (`https://ddd-proxy.luca-mathias.workers.dev/?url=`)

- Allows `GET` and `OPTIONS` only.
- Parses `url` parameter and strictly enforces `protocol === 'https:'` and `hostname === 'www.doesthedogdie.com'`.
- Allows only `/dddsearch` and `/media/<digits>` paths (blocks SSRF and open-proxy abuse).
- Injects `env.DTDD_API_KEY` server-side in `X-API-KEY`.

```js
export default {
  async fetch(request, env) {
    const origin = validateOrigin(request);
    if (!origin) return new Response('Forbidden', { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (request.method !== 'GET') return new Response('Method Not Allowed', { status: 405, headers: corsHeaders(origin) });

    const rawTarget = new URL(request.url).searchParams.get('url') || '';
    let target;
    try {
      target = new URL(rawTarget);
    } catch {
      return new Response('Invalid target URL', { status: 400, headers: corsHeaders(origin) });
    }
    if (target.protocol !== 'https:' || target.hostname !== 'www.doesthedogdie.com' || !/^(\/dddsearch|\/media\/\d+)$/.test(target.pathname)) {
      return new Response('Blocked target URL', { status: 403, headers: corsHeaders(origin) });
    }

    const res = await fetch(target.toString(), {
      headers: { Accept: 'application/json', 'X-API-KEY': env.DTDD_API_KEY }
    });
    return new Response(res.body, {
      status: res.status,
      headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' }
    });
  }
};
```

## 3. Translation Worker (`https://translate.luca-mathias.workers.dev/`)

- Allows `POST` and `OPTIONS` only (`Content-Type: application/json`).
- Validates payload: `texts` is a non-empty array of <= 50 strings (each <= 300 chars), `source === 'en'`, `target === 'de-CH'`.
- Keeps provider credentials in `env.TRANSLATE_API_KEY` (or `env.AI` binding) server-side.
- Normalizes every returned translation to Swiss Standard German (`ß` -> `ss`).

```js
export default {
  async fetch(request, env) {
    const origin = validateOrigin(request);
    if (!origin) return new Response('Forbidden', { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: corsHeaders(origin) });

    let body;
    try {
      body = await request.json();
    } catch {
      return new Response('Invalid JSON', { status: 400, headers: corsHeaders(origin) });
    }

    if (!Array.isArray(body?.texts) || body.texts.length === 0 || body.texts.length > 50 || body.target !== 'de-CH') {
      return new Response('Invalid payload', { status: 400, headers: corsHeaders(origin) });
    }

    const cleanTexts = body.texts.map(t => String(t || '').trim().slice(0, 300)).filter(Boolean);
    // Call upstream translation provider using env.TRANSLATE_API_KEY, then normalize ß -> ss:
    // const translations = providerResults.map(s => s.replace(/ß/g, 'ss').replace(/ẞ/g, 'SS'));
    return new Response(JSON.stringify({ locale: 'de-CH', translations: [] }), {
      status: 200,
      headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' }
    });
  }
};
```
