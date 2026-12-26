# New Account Setup Checklist — Ready to Receive the Import

The published app runs **`/app/backend/server.py`** via:
```
uvicorn server:app --host 0.0.0.0 --port 8001 --workers 1   (directory: /app/backend)
```
`server.py` reads `MONGO_URL` and `DB_NAME` from `backend/.env` (Secrets → System keys).

---

## A. App code (must match this account)

Copy the **same codebase** into the new account so collections/schema match:

- [ ] `backend/` — especially `server.py` (the live app), `database.py`,
      `dependencies.py`, `routes/`, `requirements.txt`
- [ ] `frontend/` — the React app
- [ ] `backend/.env` values → set as **Secrets** (see section D)

> Do NOT rely on `server_backup.py.bak`, `server_fixed.py`, `server_new.py` —
> only `server.py` is executed.

---

## B. Database

- [ ] Deploy the app in the new account → managed MongoDB is auto-provisioned.
- [ ] Get `MONGO_URL` and `DB_NAME` from **Manage Publishes → Secrets → System keys**.
- [ ] (Atlas option) Set your own `MONGO_URL`/`DB_NAME` and allowlist Emergent's
      egress IPs from `app.emergent.sh/ip-addresses` in Atlas → Network Access.

---

## C. Migration files (copy into new account's `/app/db_migration/`)

- [ ] `2_restore_database.sh`
- [ ] `dump/test_database.archive.gz`  (recommended, 5 MB)
      **or** `dump/test_database/` (BSON folder)
      **or** `dump/json/` (per-collection JSON)
- [ ] `README.md` (reference)

- [ ] Ensure `mongorestore` + `mongosh` are installed:
      `apt-get install -y mongodb-database-tools mongodb-mongosh`

---

## D. Secrets to copy (NOT in the database)

From this account's `backend/.env` → new account **Secrets → System keys**:

- [ ] `MONGO_URL` (new account's value)
- [ ] `DB_NAME` (new account's value)
- [ ] `JWT_SECRET` (keeps existing login tokens valid)
- [ ] `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (push notifications)
- [ ] `CORS_ORIGINS`
- [ ] Fee-reminder settings: `TERM_MONTHS`, `FEE_REMINDER_MIN_PERCENT`,
      `FEE_REMINDER_COOLDOWN_DAYS`, `FEE_REMINDER_GRACE_DAYS`,
      `FEE_REMINDER_INTERVAL_HOURS`

---

## E. Uploaded files (NOT in the database)

- [ ] Copy `backend/uploads/` (e.g. `ebooks/*.html`) to the new account.

---

## F. Run the restore

```bash
cd /app/db_migration
NEW_MONGO_URL="<new MONGO_URL>" \
NEW_DB_NAME="<new DB_NAME>" \
./2_restore_database.sh
```

Then **republish** the app so `server.py` connects to the restored data.

---

## G. Verify

- [ ] Restore script prints per-collection counts (compare to source).
- [ ] Log in with an existing user (proves `users` collection restored).
- [ ] Check students, classes, fees, payments, attendance load correctly.
