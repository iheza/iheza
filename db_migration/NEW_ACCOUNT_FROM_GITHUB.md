# Deploy iheza.online on a New Emergent Account from GitHub

Source of truth: **https://github.com/iheza/iheza.git** — branch `main`, commit `32dcc87`.

The repo contains all **code** and the **data exports** (`db_migration/export/*.json`,
`db_migration/dump/`, `backend/uploads/ebooks/`). It does **not** contain the `.env`
files (they are gitignored) or the live MongoDB database.

---

## 1. Get the code

```bash
git clone https://github.com/iheza/iheza.git /app
cd /app
git checkout main
git log --oneline -1        # must show: 32dcc87 Update stripped env names
```

If the new account already has a repo, point it at GitHub instead:

```bash
git remote add origin https://github.com/iheza/iheza.git
git fetch origin
git reset --hard origin/main
```

---

## 2. Recreate the env files (NOT in git)

### `backend/.env`

```env
MONGO_URL="<new account MONGO_URL>"
DB_NAME="<new account DB_NAME>"
CORS_ORIGINS="*"

# Web push (VAPID) — copy from the old account to keep push notifications working
VAPID_PUBLIC_KEY="BKSwdm2GWri5X76r6kCYih_NRhBiiWwB9l_vjvgWkV1nYBcoPgtzKnzCIvrGntSwZJPvjrpqq19jumiRO4CTJA0"
VAPID_PRIVATE_KEY="yXmyFjVRn_dgFyi1Sy12ZI4U1dCZQLnxHc2Qtl4y9f8"
VAPID_SUBJECT="mailto:admin@iheza.online"

# Fee reminder scheduler
TERM_MONTHS=3
FEE_REMINDER_MIN_PERCENT=20
FEE_REMINDER_COOLDOWN_DAYS=7
FEE_REMINDER_GRACE_DAYS=14
FEE_REMINDER_INTERVAL_HOURS=24
```

> `MONGO_URL` / `DB_NAME` come from **Manage Publishes → Secrets → System keys**
> in the new account. Do not copy the old `mongodb://localhost:27017` value.

### `frontend/.env`

```env
REACT_APP_BACKEND_URL=https://<new-account-preview-url>
WDS_SOCKET_PORT=443
ENABLE_HEALTH_CHECK=false
REACT_APP_AZURE_SPEECH_KEY=<copy from the old account's frontend/.env>
REACT_APP_AZURE_SPEECH_REGION=eastus
REACT_APP_AZURE_SPEECH_ENDPOINT=https://eastus.tts.speech.microsoft.com/cognitiveservices/v1
```

> Without `REACT_APP_AZURE_SPEECH_KEY` the text-to-speech feature breaks.
> Copy the key value from the old account's `frontend/.env` (it is gitignored,
> so it is not in this repo).
> `REACT_APP_BACKEND_URL` should be the new account's own URL (or leave it as the
> same-origin default — see `frontend/src/config/api.js`).

---

## 3. Load the database

The new account's MongoDB starts **empty**. Restore the exported data:

```bash
cd /app/db_migration
chmod +x *.sh
apt-get install -y mongodb-database-tools mongodb-mongosh   # if missing

NEW_MONGO_URL="<new MONGO_URL>" \
NEW_DB_NAME="<new DB_NAME>" \
./2_restore_database.sh
```

- Uses `dump/production_dump.archive.gz` (or `dump/test_database.archive.gz`).
- Prints an OK/DIFF table for all 29 collections — check the counts.
- Alternative (JSON only, no indexes): `./3_import_json_collections.sh`.

Expected key counts: `students` 313, `attendance` 31413, `payments` 788,
`student_fees` 320, `grades` 2868, `student_task_completions` 6826,
`documents` 253, `push_subscriptions` 508, `report_cards` 289, `chains` 2,
`fee_structures` 4, `school_settings` 1.

---

## 4. Republish and verify

- [ ] Republish the app in the new account.
- [ ] Log in with an existing user (proves `users` restored).
- [ ] Check students, classes, fees, payments, attendance, ebooks load.
- [ ] Check the chain landing page and financial report match the old account.
- [ ] If data looks missing, run `./4_diagnose.sh` — it shows which DB the app reads.

---

## Gotchas

- **Uploaded files** (`backend/uploads/ebooks/*.html`) are in the repo, so they
  come with the clone. If you add new uploads later, they are not in git.
- **Secrets** (VAPID keys, JWT secret) are not in the DB — copy them into the new
  account's Secrets if you want push notifications / sessions to keep working.
- **Atlas**: if you use your own cluster, allowlist Emergent's egress IPs
  (app.emergent.sh/ip-addresses) in Atlas → Network Access.
- The repo is **public** and contains production data — consider making it private.
