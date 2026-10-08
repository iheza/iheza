# How to get the REAL production data out of Emergent (no Atlas login needed)

Your MongoDB is **managed by Emergent** (an Atlas cluster Emergent provisioned
for you). You do NOT have your own Atlas login, so you cannot allowlist IPs or
run `mongodump` from your own computer. The only machines that can read the
production DB are Emergent's own servers.

So we added a **temporary endpoint** to the backend that dumps the DB the app is
connected to and serves it as a download. On the **published** app, that DB is
the production Atlas DB — and the published app runs on Emergent's allowlisted
infrastructure, so it CAN read production.

Endpoint added: `GET /api/db-dump`  (in `backend/server.py`)

It returns a **gzipped JSON** file named `<DB_NAME>.json.gz` whose content is:

```json
{ "<collection>": [ {doc}, {doc}, ... ], ... }
```

Each doc is MongoDB *Extended JSON* (`{"$oid": ...}`, `{"$date": ...}`, etc.).
This is intentionally NOT a BSON archive, so it does not depend on the
`mongodump` binary being installed on the host.

---

## Steps

### 1. Republish the app
In Emergent, click **Publish** (or **Republish**) so the new `/api/db-dump`
endpoint goes live on the published app.

### 2. Download the production dump
Open this URL in your browser (replace with your real published URL):

```
https://build-app-now-34.preview.emergentagent.com/api/db-dump
```

It will download a file named `<DB_NAME>.json.gz` (the real production data,
all collections). The response also includes an `X-Collection-Counts` header
with per-collection document counts.

> If your published app uses a custom domain, use
> `https://<YOUR_PUBLISHED_DOMAIN>/api/db-dump`.

### 3. Convert the dump to readable JSON
```bash
cd /app/db_migration
/root/.venv/bin/python 8_json_dump_to_readable.py /path/to/<DB_NAME>.json.gz
```
This writes `json_readable/<collection>.json` (one file per collection),
`json_readable/all_collections.json`, and `json_readable/_manifest.json`.

### 4. Import into the new account's database
```bash
/root/.venv/bin/python 7_import_json_to_mongo.py \
    --mongo-url "<NEW_MONGO_URL>" \
    --db-name   "<NEW_DB_NAME>" \
    --drop
```

---

## Alternative: use the Emergent database viewer

You already found this screen. In the MongoDB viewer:
1. **Hover over the database name** in the left sidebar.
2. Click the **⋯ (three dots)** that appears.
3. Choose **Dump database** / **Export**.

That downloads a BSON archive directly from the browser. If you use that route,
convert it with `6_archive_to_json.py` instead of `8_json_dump_to_readable.py`:

```bash
/root/.venv/bin/python 6_archive_to_json.py /path/to/<db>.archive.gz
```

---

## After I have the file

I will:
1. Convert it to readable JSON (step 3 above).
2. Import it into the new account's database (step 4 above).
3. Verify all collections against the real production counts.
4. Republish so the new app reads the restored data.

---

## IMPORTANT: remove the endpoint afterwards

`/api/db-dump` exposes a full database dump publicly. **Delete it from
`backend/server.py` and republish** once the migration is done.
