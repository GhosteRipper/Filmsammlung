-- Filmsammlung Cloudflare D1 Schema (SQLite)
-- Keine E-Mail-Adresse, kein Google-Konto erforderlich.

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL DEFAULT 'Film-Fan', -- AES-GCM verschluesselt (App-Ebene)
    username TEXT,                                 -- AES-GCM verschluesselt (App-Ebene)
    username_lookup TEXT UNIQUE,                   -- HMAC-SHA256 Blind-Index von username.trim().toLowerCase()
    password_hash TEXT,                            -- Format: pbkdf2$saltHex$hashHex (optional)
    passphrase_hash TEXT,                          -- Format: pbkdf2$saltHex$hashHex (optional)
    recovery_lookup TEXT NOT NULL UNIQUE,          -- SHA-256 Hex des normalisierten Recovery-Codes
    recovery_hash TEXT NOT NULL,                   -- Format: pbkdf2$saltHex$hashHex
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    head_user_id TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS group_members (
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('head', 'co_head', 'editor', 'viewer')),
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (group_id, user_id)
);

CREATE TABLE IF NOT EXISTS group_invites (
    id TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL UNIQUE,
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    default_role TEXT NOT NULL CHECK (default_role IN ('co_head', 'editor', 'viewer')) DEFAULT 'viewer',
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL,
    expires_at INTEGER,
    max_uses INTEGER,
    uses INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS group_movies (
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    movie_key TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_by TEXT NOT NULL REFERENCES users(id),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (group_id, movie_key)
);

CREATE TABLE IF NOT EXISTS user_movies (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    movie_key TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, movie_key)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lookup ON users(username_lookup);
CREATE INDEX IF NOT EXISTS idx_user_movies_user_updated ON user_movies(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_group_invites_group ON group_invites(group_id);
CREATE INDEX IF NOT EXISTS idx_group_movies_group_updated ON group_movies(group_id, updated_at);
