# Cloudflare Worker Add-On Integration (`filmsammlung-db`)

This folder provides complete, drop-in code for the 4 Worker upgrades **without overwriting your live `worker.js`**:

1. **D1 tables** (`cloudflare-d1-worker/migration_002_features.sql`)
   - Run once in **Cloudflare Dashboard → Workers & Pages → D1 SQL Database → `filmsammlung-db` → Console** (or `npx wrangler d1 execute filmsammlung-db --remote --file=migration_002_features.sql`).
2. **Import helpers** from `addons/features.js` into your live `worker.js`:
   - `checkRateLimit(env.DB, request, 'auth', 10, 60)` on `/auth/register`, `/auth/login`, `/auth/recover`, and `/invites/join` (return HTTP `429` with `Retry-After` header if `!allowed`).
   - Optional: set `TURNSTILE_SECRET_KEY` as a Worker secret and call `verifyTurnstile(env, body.turnstileToken, request.headers.get('CF-Connecting-IP'))`.
   - `getCached(env.DB, cacheKey)` / `putCached(env.DB, cacheKey, data, ttlSeconds)` inside `tmdb`, `ddd-proxy`, and `translate` Workers (e.g., TMDB: `86400`s, DTDD: `21600`s, translations: `2592000`s).
   - Authenticated route `GET /groups/:id/version` → call `handleGroupVersion(request, env.DB, groupId, corsHeaders)` (verifies membership first).
   - Admin routes (`head` / `co_head`):
     - `POST /groups/:id/shares` → `handleCreateShare(...)`
     - `GET /groups/:id/shares` → `handleListShares(...)`
     - `DELETE /groups/:id/shares/:idPrefix` → `handleRevokeShare(...)`
   - Public route (no auth required):
     - `GET /public/share/:token` → `handleGetPublicShare(env.DB, token, (ct) => dec(ct, dataKey), corsHeaders)`
3. **CORS:** Confirm `ALLOWED_ORIGINS` contains `https://filmsammlung.local,https://filmsammlung.github.io` (already verified live!).
