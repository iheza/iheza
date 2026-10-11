# Database Migration Guide — Move DB to a New Account

This folder contains everything needed to move your database from the **current
account** to a **new account** after the new app is deployed.

## Current setup (source)

> **IMPORTANT:** The REAL data lives in the **production Atlas cluster**, not in
> the local sandbox MongoDB. The local `test_database` is only a sandbox copy.

| Setting    | Value                        |
|------------|------------------------------|
| Cluster    | `customer-apps.hfcqut.mongodb.net` (MongoDB Atlas) |
| DB_NAME    | `build-app-now-34-test_database` |
| Collections| 29 (students, users, payments, attendance, fees, ebooks, chains, etc.) |


### ⚠️ IP allowlist requirement (read this first)

The production Atlas cluster only accepts connections from **allowlisted IPs**.
If you try to dump/restore from a machine whose IP is not allowlisted you get:

```
MongoServerSelectionError: Server selection timed out ... ensure your
Network Access List allows connections from your IP.
```

To fix, in **Atlas → Network Access → Add IP Address**, add:
- the egress IP of the machine running the dump/restore, and
- **Emergent's egress IPs** from **app.emergent.sh/ip-addresses** (needed so the
  new account's app can connect).

> This sandbox's egress IP is `35.193.209.116` (verify with
> `curl -s https://api.ipify.org`). The new account's sandbox will have a
> **different** IP, so it must be allowlisted separately.

---


## Overview of the process

```
CURRENT ACCOUNT                         NEW ACCOUNT
───────────────                         ───────────
1. Dump DB  ──►  dump/  ──transfer──►   2. Restore DB
   (mongodump)                            (mongorestore)
                                         3. Set Secrets (MONGO_URL / DB_NAME)
                                         4. Republish
```

---

## Step 1 — Dump the current database

### 1a. Dump the REAL production data (recommended)

```bash
cd /app/db_migration
chmod +x *.sh
./0_dump_production.sh
```

This connects to the production Atlas cluster and produces:

- `dump/build-app-now-34-test_database/` — BSON dump (directory form)
- `dump/build-app-now-34-test_database.archive.gz` — **compressed archive (recommended)**
- `dump/json/<collection>.json` — per-collection JSON (human readable)

> Requires the machine's IP to be allowlisted in Atlas (see the warning above).
> Equivalent to **Manage Publishes → Database → Go to database → Dump DB**.

### 1b. (Optional) Dump the local sandbox copy

If you only want the local sandbox data (NOT the real production data):

```bash
./1_dump_database.sh
```

This produces `dump/test_database.archive.gz` etc. The restore script falls back
to this automatically if the production archive is missing.


---

## Step 2 — Transfer the dump to the new account

Download the `dump/` folder (or just `dump/test_database.archive.gz`) from the
current account and upload it into the new account's `/app/db_migration/dump/`
folder. You can use the file explorer / download-upload in the IDE, or `scp`.

---

## Step 3 — Restore into the new account's database

The new account gets its **own managed database by default**. Get its connection
string from **Manage Publishes → Secrets → System keys** (`MONGO_URL`, `DB_NAME`).

### Option A — Restore from the compressed archive (recommended)

```bash
cd /app/db_migration
NEW_MONGO_URL="<new account MONGO_URL>" \
NEW_DB_NAME="<new account DB_NAME>" \
./2_restore_database.sh
```

### Option B — Import per-collection JSON

```bash
cd /app/db_migration
NEW_MONGO_URL="<new account MONGO_URL>" \
NEW_DB_NAME="<new account DB_NAME>" \
./3_import_json_collections.sh
```

Both scripts rename the old DB name (`test_database`) to the new DB name during
restore using `--nsFrom` / `--nsTo`, and print a per-collection count to verify.

---

## Step 4 — Point the new app at the database

In the **new account**: **Manage Publishes → Secrets → System keys**, set:

```
MONGO_URL = <new account MONGO_URL>
DB_NAME   = <new account DB_NAME>
```

Then **republish** the app.

---

## Using your own MongoDB Atlas cluster (optional)

Instead of the default managed DB, you can point the new account at your own
Atlas cluster:

1. In Atlas, create a database user and get the connection string
   (`mongodb+srv://user:pass@cluster.mongodb.net`).
2. In the new account: **Manage Publishes → Secrets → System keys**, update
   `MONGO_URL` and `DB_NAME`, then **republish**.
3. **Allowlist Emergent's egress IPs** in Atlas:
   - Go to **app.emergent.sh/ip-addresses** and copy the listed IPs.
   - In Atlas → **Network Access → Add IP Address**, add each IP (or the CIDR).
4. Run the restore (Step 3) against the Atlas `MONGO_URL`.

---

## Troubleshooting — "chains missing" / "financial report different"

If after restoring, the **chain landing page is empty** or the **financial
report differs** from the old account, the app is almost certainly reading a
**different database** than the one you restored into. Run the diagnostic:

```bash
cd /app/db_migration
./4_diagnose.sh
```

It prints:
- the app's configured `MONGO_URL` / `DB_NAME` (from `backend/.env`),
- the collections + counts in that DB,
- every database on the server.

**Fix:** re-run the restore using the EXACT `DB_NAME` the app uses, then
republish:

```bash
NEW_MONGO_URL="<app MONGO_URL>" NEW_DB_NAME="<app DB_NAME>" ./2_restore_database.sh
```

Common causes:
- The restore used `iheza_db` but the app's `DB_NAME` secret is different
  (e.g. a managed name like `emergent_xxxx`).
- The app was **republished after** the restore and got a fresh managed DB.
- Two databases exist and the restore landed in the wrong one.

The restore script (`2_restore_database.sh`) now prints an **OK / DIFF**
table for all 29 collections so you can confirm the data landed. Expected key
counts (from the REAL production DB, captured from the Atlas viewer):
`students`: 313, `attendance`: 31413, `payments`: 788, `student_fees`: 320,
`grades`: 2868, `student_task_completions`: 6826, `documents`: 253,
`push_subscriptions`: 508, `report_cards`: 289, `chains`: 2,
`fee_structures`: 4, `school_settings`: 1.


---

## Notes & gotchas

- **`--drop`** is used on restore so collections are replaced, not merged. Remove
  it if you want to merge into an existing DB.
- **Indexes** are included in the BSON/archive dump and are recreated by
  `mongorestore`. JSON import does **not** recreate indexes — prefer the archive.
- **Uploaded files** (e.g. `backend/uploads/ebooks/*.html`) live on disk, not in
  MongoDB. Copy the `backend/uploads/` folder to the new account separately if
  you use local file storage.
- **Secrets** (VAPID keys, JWT secret, etc.) are not in the DB. Copy the relevant
  values from `backend/.env` into the new account's Secrets if you want push
  notifications / sessions to keep working.
- Always verify counts after restore (the scripts print them automatically).

---

## Files in this folder

| File | Purpose |
|------|---------|
| `0_dump_production.sh` | **Dump the REAL production Atlas DB** (needs IP allowlist) |
| `1_dump_database.sh` | Dump the local sandbox DB (BSON + archive + JSON) |
| `2_restore_database.sh` | Restore archive/BSON into new DB (self-verifies counts) |
| `3_import_json_collections.sh` | Import per-collection JSON into new DB |
| `4_diagnose.sh` | Diagnose "missing data" (checks which DB the app reads) |
| `5_package_bundle.sh` | Build `db_migration_bundle.tar.gz` from the production dump |
| `MESSAGE_TO_NEW_ACCOUNT_AGENT.md` | Ready-to-paste instructions for the new account |
| `NEW_ACCOUNT_CHECKLIST.md` | Checklist of everything to copy |
| `db_migration_bundle.tar.gz` | Everything above + the data, for one-shot download |
| `README.md` | This guide |

