-- Filmsammlung D1 schema (restored from worker.js table definitions)
CREATE TABLE IF NOT EXISTS users(
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL DEFAULT 'Film-Fan',
    username TEXT,
    username_lookup TEXT UNIQUE,
    password_hash TEXT,
    passphrase_hash TEXT,
    recovery_lookup TEXT NOT NULL UNIQUE,
    recovery_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS groups(
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    head_user_id TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS group_members(
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    joined_at INTEGER NOT NULL,
    PRIMARY KEY(group_id, user_id)
);

CREATE TABLE IF NOT EXISTS group_invites(
    id TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL UNIQUE,
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    default_role TEXT NOT NULL,
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL,
    expires_at INTEGER,
    max_uses INTEGER,
    uses INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS group_movies(
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    movie_key TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_by TEXT NOT NULL REFERENCES users(id),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY(group_id, movie_key)
);

CREATE TABLE IF NOT EXISTS user_movies(
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    movie_key TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY(user_id, movie_key)
);
