# Message to paste to the Emergent agent in the NEW account

---

I'm migrating an existing app's database into this new account. The REAL data
lives in a **production MongoDB Atlas cluster**, and I have a `mongodump` archive
ready to restore. Please help me load it.

**Context:** The app runs `backend/server.py` via
`uvicorn server:app --host 0.0.0.0 --port 8001` (directory `/app/backend`).
It reads `MONGO_URL` and `DB_NAME` from `backend/.env` (Secrets → System keys).

**Source data (for reference):**
- Cluster: `customer-apps.hfcqut.mongodb.net` (MongoDB Atlas)
- DB name: `build-app-now-34-test_database`
- 29 collections (students, users, payments, attendance, fees, ebooks, chains, …)


---

## ⚠️ CRITICAL: IP allowlist

The production Atlas cluster only accepts connections from **allowlisted IPs**.
If you try to connect from a non-allowlisted IP you get:

```
MongoServerSelectionError: Server selection timed out ... ensure your
Network Access List allows connections from your IP.
```

**Before anything else**, make sure the IPs that need access are added in
**Atlas → Network Access → Add IP Address**:
- **Emergent's egress IPs** from **app.emergent.sh/ip-addresses** (so this new
  account's app can connect), and
- the egress IP of any machine doing the dump/restore.

> Note: giving the connection string alone is NOT enough — without the IP
> allowlist, the connection will time out.

---

## Steps

1. Deploy/run the app so the managed MongoDB is provisioned.

2. Give me the database connection details from
   **Manage Publishes → Secrets → System keys**:
   - `MONGO_URL`
   - `DB_NAME`

3. Download the migration bundle directly from the OLD account's app using the
   temporary endpoint I added (no manual upload needed). NOTE the path is
   `/api/db-migration-bundle` (the backend is served under `/api`):
   ```bash
   mkdir -p /app/db_migration
   cd /app/db_migration
   curl -L -o db_migration_bundle.tar.gz \
     "https://build-app-now-34.preview.emergentagent.com/api/db-migration-bundle"
   tar -xzf db_migration_bundle.tar.gz
   ```
   (If the old app is later published to a custom domain, use
   `https://<OLD_APP_PUBLIC_URL>/api/db-migration-bundle` instead.)
   Verify the download with:
   ```bash
   sha256sum db_migration_bundle.tar.gz
   # expected: <SEE LATEST HASH IN README / re-run 5_package_bundle.sh>
   ```
   (If the direct download is unavailable, fall back to manually uploading
   `db_migration_bundle.tar.gz` into `/app/db_migration/` and extracting it.)

4. Make sure the MongoDB CLI tools are installed:
   ```bash
   apt-get install -y mongodb-database-tools mongodb-mongosh
   ```

5. Run the restore (replace the two values with the ones from step 2):
   ```bash
   cd /app/db_migration
   NEW_MONGO_URL="<MONGO_URL>" \
   NEW_DB_NAME="<DB_NAME>" \
   ./2_restore_database.sh
   ```
   This restores the production archive into the new DB, renaming
   `build-app-now-34-test_database` → `<DB_NAME>`, and prints per-collection
   counts to verify.

6. Republish the app so `backend/server.py` connects to the restored data.

**The bundle contains:**
- `0_dump_production.sh` — dumps the REAL production Atlas DB (needs allowlist)
- `2_restore_database.sh` — the restore script (self-verifies counts)
- `4_diagnose.sh` — run this if data looks incomplete (see below)
- `5_package_bundle.sh` — rebuilds the bundle from a fresh production dump
- `dump/build-app-now-34-test_database.archive.gz` — the data (all 28 collections)
- `README.md` — full migration guide
- `NEW_ACCOUNT_CHECKLIST.md` — what the new account needs

**IMPORTANT — if the chain landing page is missing or the financial report
looks different from the old account:**

This almost always means the app is reading a DIFFERENT database than the one
you restored into (e.g. the restore used one DB name but the app's `DB_NAME`
secret is something else, or the app was republished and got a fresh managed
DB). To confirm and fix:

```bash
cd /app/db_migration
./4_diagnose.sh
```

It prints the app's configured `MONGO_URL`/`DB_NAME`, the collections in that
DB, and all databases on the server. Then:

1. If the app's DB is empty or missing `chains`, re-run the restore with the
   EXACT `DB_NAME` the app uses:
   ```bash
   NEW_MONGO_URL="<app MONGO_URL>" NEW_DB_NAME="<app DB_NAME>" ./2_restore_database.sh
   ```
2. Republish the app.
3. Hard-refresh the browser (Ctrl+Shift+R).

The restore script prints a per-collection OK/DIFF table so you can confirm
all 29 collections (including `students`: 313, `attendance`: 31413,
`payments`: 788, `student_fees`: 320, `grades`: 2868,
`student_task_completions`: 6826, `chains`: 2) landed correctly.


**Also copy these (NOT in the database):**
- Secrets from the old `backend/.env`: `JWT_SECRET`, `VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CORS_ORIGINS`, and the fee-reminder
  settings (`TERM_MONTHS`, `FEE_REMINDER_MIN_PERCENT`,
  `FEE_REMINDER_COOLDOWN_DAYS`, `FEE_REMINDER_GRACE_DAYS`,
  `FEE_REMINDER_INTERVAL_HOURS`).
- The `backend/uploads/` folder (e.g. `ebooks/*.html`) — files live on disk,
  not in MongoDB.

**Verify after restore:** log in with an existing user, and check students,
classes, fees, payments, and attendance load correctly.

---

## If the new account uses your own MongoDB Atlas cluster instead

1. In Atlas, create a DB user and get the connection string
   (`mongodb+srv://user:pass@cluster.mongodb.net`).
2. Set `MONGO_URL` / `DB_NAME` in **Secrets → System keys**, then republish.
3. **Allowlist Emergent's egress IPs** in Atlas → Network Access using the IPs
   from **app.emergent.sh/ip-addresses** (otherwise the connection is refused).
4. Run the restore (step 5 above) against the Atlas `MONGO_URL`.
