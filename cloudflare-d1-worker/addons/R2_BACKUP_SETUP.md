# Automated Encrypted D1 Backups with Cloudflare R2 (Free-Tier Safe)

`.github/workflows/backup-d1.yml` exports your `filmsammlung-db` Cloudflare D1 database once per day at **03:00 UTC** (or on demand via **Run workflow**), compresses it (`gzip -9 -n`), encrypts it client-side with **AES-256-CBC + PBKDF2 (200,000 iterations)** using OpenSSL, and uploads the `.sql.gz.enc` snapshot plus `.sha256` checksum to a **private Cloudflare R2 bucket**.

Because encryption happens inside GitHub Actions *before* upload, neither GitHub logs nor R2 ever store unencrypted database dumps in plaintext.

---

## How Free-Tier Limits Are Guaranteed (`10 GB` / `1M Class A` / `10M Class B`)

| R2 Free-Tier Limit | Hard Guard Enforced by Workflow & Bucket | Typical Monthly Usage |
| :--- | :--- | :--- |
| **10 GB/month** storage | 1. Checks live R2 bucket usage (`payloadSize + metadataSize + newBytes <= 9.0 GB`) before uploading.<br>2. Caps each encrypted snapshot so 30 days of rolling snapshots (`RETENTION_DAYS=30`) + headroom never exceed `9.0 GB`.<br>3. Skips duplicate scheduled uploads when D1 SQL data is unchanged.<br>4. R2 lifecycle rules auto-delete `daily/` after **30 days** and `manual/` after **90 days** (free, no billable ops). | `< 50 MB` total |
| **1,000,000/month** Class A ops | At most **3 PUTs** per changed backup (`0 PUTs` when unchanged), `concurrency` lock prevents parallel spam, and a monthly counter in `daily/latest-meta.json` hard-stops at **`5,000` Class A ops/month** (0.5% of free tier). Zero `LIST` operations are used. | `0 – 93` ops/month |
| **10,000,000/month** Class B ops | At most **1 GET** per run (`daily/latest-meta.json`), hard-capped at **`50,000` Class B ops/month** (0.5% of free tier). Public bucket access stays **disabled**, blocking external reads. | `~30` ops/month |

> **Important:** Cloudflare only charges if your account ever exceeds the free allowance. With a private bucket, lifecycle auto-expiration, and the built-in `9.0 GB` / `5,000 Class A` / `50,000 Class B` circuit-breakers, the workflow aborts cleanly before any limit can be reached.

---

## 1. Create the Private R2 Bucket & Lifecycle Rules (Cloudflare Dashboard)

1. Open **Cloudflare Dashboard → R2 Object Storage** (activate R2 if this is your first time; no egress fees apply).
2. Click **Create bucket**:
   - **Bucket name:** `filmsammlung-backups` (or choose another name and set the GitHub variable `R2_BACKUP_BUCKET`).
   - **Location:** **Automatic** (optionally open *Provide a location hint* → **Western Europe (WEUR)** or keep **Eastern Europe**; do **not** pick *Specify jurisdiction* unless you add `--jurisdiction` flags to Wrangler calls).
   - **Default Storage Class:** **Standard** *(required—only Standard is covered by the 10 GB / 1M Class A / 10M Class B free tier; Infrequent Access is billed)*.
   - Leave **Public Access / r2.dev subdomain DISABLED** (keeps the bucket 100% private and prevents external Class B reads).
3. **Add Lifecycle Rules** (essential so stored snapshots stay bounded over time):
   - Open your bucket → **Settings → Object lifecycle rules → Add rule**:
     1. **Rule 1 (`expire-daily-30d`):** Prefix `daily/` → **Delete objects after 30 days**.
     2. **Rule 2 (`expire-manual-90d`):** Prefix `manual/` → **Delete objects after 90 days**.
     *(Lifecycle deletions in R2 are free and do not count toward Class A operations.)*

Or create both via Wrangler CLI:
```bash
npx wrangler r2 bucket create filmsammlung-backups --location weur
npx wrangler r2 bucket lifecycle add filmsammlung-backups expire-daily-30d "daily/" --expire-days 30
npx wrangler r2 bucket lifecycle add filmsammlung-backups expire-manual-90d "manual/" --expire-days 90
```

---

## 2. Create a Scoped Cloudflare API Token

1. In **Cloudflare Dashboard → My Profile** (top-right) → **API Tokens → Create Token → Create Custom Token**.
2. Grant **only** the minimum required permissions:
   - **Account → D1 → Edit** *(Required for remote `wrangler d1 export` and database restores)*
   - **Account → Workers R2 Storage → Edit**
   *(If you reuse the `CLOUDFLARE_API_TOKEN` from `deploy-worker.yml`, make sure it has both `D1:Edit` and `Workers R2 Storage:Edit` enabled.)*
3. Copy your **Account ID** from **Cloudflare Dashboard → Workers & Pages → Overview** (right sidebar).

---

## 3. Generate an Encryption Passphrase & Add GitHub Secrets

Generate a strong backup passphrase locally and save a copy in your password manager (**without it, encrypted backups cannot be decrypted**):
```bash
openssl rand -base64 32
```

In your GitHub repository → **Settings → Secrets and variables → Actions**:

### Repository Secrets (required)
| Name | Value |
| :--- | :--- |
| `CLOUDFLARE_API_TOKEN` | Scoped Cloudflare API token (`D1:Read` + `Workers R2 Storage:Edit`) |
| `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare Account ID |
| `BACKUP_ENCRYPTION_KEY` | Passphrase from `openssl rand -base64 32` |

### Repository Variables (optional, only if you changed defaults)
| Name | Default |
| :--- | :--- |
| `D1_DATABASE_NAME` | `filmsammlung-db` |
| `R2_BACKUP_BUCKET` | `filmsammlung-backups` |

---

## 4. Test the Backup

1. Go to **GitHub → Actions → Automated Encrypted D1 Backup to R2**.
2. Click **Run workflow** (e.g., tag `manual`).
3. Confirm in **Cloudflare Dashboard → R2 → `filmsammlung-backups`** that `manual/YYYY-MM/filmsammlung-db-YYYY-MM-DD_HHMMSSZ.sql.gz.enc` and `.sha256` appeared, and verify the job log shows your storage and Class A/B usage counters.

---

## 5. How to Decrypt & Roll Back / Restore

### Option 1: Via GitHub Actions (`restore-d1.yml`) – Recommended

1. Go to **GitHub → Actions → Restore D1 Database from R2 Backup**.
2. Click **Run workflow** and enter:
   - `backup_key`: Exact R2 path (e.g. `daily/2026-12/filmsammlung-db-2026-12-18_030000Z.sql.gz.enc`).
   - `target_db`: Target database name (default: `filmsammlung-db`).
   - `dry_run`: Set to **`true`** for a zero-risk dry run. It downloads, decrypts, checks SHA-256 and validates the entire schema and row counts in an in-memory SQLite engine without touching your remote D1 database!
   - `pre_restore_backup`: Set to **`true`** (default) to automatically export and save an encrypted safety backup (`pre-restore/safety-...`) of your target D1 database to R2 before overwriting it.
   - `drop_existing`: Set to `true` (default) to dynamically drop existing tables/indexes/triggers in safe foreign-key order.
   - `restore_mode`: `direct` (restores directly into `target_db`) or `staging` (creates a temporary staging database first).

### Option 2: Local CLI Restore

Decrypt locally and inspect or test in a separate D1 database before touching production:

```bash
# 1. Download encrypted backup and checksum from R2
npx wrangler r2 object get filmsammlung-backups/daily/2026-12/filmsammlung-db-2026-12-18_030000Z.sql.gz.enc \
  --file=restore.sql.gz.enc --remote
npx wrangler r2 object get filmsammlung-backups/daily/2026-12/filmsammlung-db-2026-12-18_030000Z.sql.gz.enc.sha256 \
  --file=restore.sha256 --remote

# 2. Verify SHA-256 checksum
echo "$(cat restore.sha256)  restore.sql.gz.enc" | sha256sum -c -

# 3. Decrypt & decompress (prompts for BACKUP_ENCRYPTION_KEY)
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
  -in restore.sql.gz.enc -out restore.sql.gz
gunzip -c restore.sql.gz > restore.sql

# 4. Option A (Safest): Import into a fresh D1 database, verify, then switch database_id in wrangler.jsonc
npx wrangler d1 create filmsammlung-db-restored
npx wrangler d1 execute filmsammlung-db-restored --remote --file=restore.sql

# 4. Option B: Extract specific deleted rows from restore.sql and re-insert into live DB
```
