-- Migration für bestehende Cloudflare D1 Datenbank (ohne Datenverlust)
-- Im Cloudflare Dashboard (D1 Console) oder per Wrangler CLI ausführen:
-- npx wrangler d1 execute filmsammlung-db --remote --file=./migration_001_encryption.sql

ALTER TABLE users ADD COLUMN username_lookup TEXT;
ALTER TABLE users ADD COLUMN password_hash TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lookup ON users(username_lookup);
