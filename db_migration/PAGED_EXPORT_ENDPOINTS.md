# Paged Live-DB Export Endpoints (temporary, for migration)

These endpoints replace the old monolithic `GET /api/db-dump` (which dumped the
whole database in one response and hit Cloudflare's ~100 s timeout → HTTP 524).

They are **paged**, so every response is small and finishes well under 30 s.

They read the database the **published app is connected to** — i.e. the
**production** Atlas DB (`build-app-now-34-test_database`). They run on
Emergent's infrastructure, whose egress IPs are allowlisted on the managed
Atlas cluster, so they can read production.

> ⚠️ **These endpoints are TEMPORARY.** Remove them (and republish) once the
> migration is complete. See "Removal" at the bottom.

---

## Authentication

Both endpoints require this header:

```
X-Migration-Token: <MIGRATION_TOKEN>
```

- The token is read from the `MIGRATION_TOKEN` environment variable
  (Emergent → **Manage Publishes → Secrets → System keys**).
- If `MIGRATION_TOKEN` is **unset**, both endpoints return **404** (they behave
  as if they don't exist), so they can never be left open to the public.
- If the header is missing or wrong, they return **401**.
- Comparison is constant-time (`hmac.compare_digest`).
- The token is **never** hard-coded in the repo. To rotate it, update the
  `MIGRATION_TOKEN` Secret in Emergent and republish.

---

## Endpoints

### 1. List collections

```
GET /api/db-dump/collections
```

Returns `[{ "name": <collection>, "count": <n> }, ...]` for every collection.

```bash
curl -s -H "X-Migration-Token: $MIGRATION_TOKEN" \
  https://iheza.online/api/db-dump/collections
```

### 2. One page of a collection

```
GET /api/db-dump/{collection}?skip=0&limit=200
```

Returns a JSON array of raw documents, each serialized with
`bson.json_util.dumps` (**MongoDB Extended JSON**), so `ObjectId`, `datetime`,
`Decimal128`, etc. are preserved. **Every field is kept** — including
`password_hash`, `_id` and images — unless you pass `exclude`.

Query params:

| Param     | Default | Meaning                                                        |
|-----------|---------|----------------------------------------------------------------|
| `skip`    | `0`     | Number of documents to skip (paging offset).                   |
| `limit`   | `200`   | Page size. Hard-capped at `500` so a request always finishes fast. |
| `chain`   | –       | Optional: only docs where `chain == <value>`.                  |
| `exclude` | –       | Optional: comma-separated fields to strip (e.g. huge base64 receipts). |

Response headers: `X-Collection`, `X-Skip`, `X-Limit`, `X-Returned`, `X-Chain`.

```bash
# Page 1
curl -s -H "X-Migration-Token: $MIGRATION_TOKEN" \
  "https://iheza.online/api/db-dump/users?skip=0&limit=200"
# Page 2
curl -s -H "X-Migration-Token: $MIGRATION_TOKEN" \
  "https://iheza.online/api/db-dump/users?skip=200&limit=200"
```

---

## Full export (all collections)

`export_live_db.py` pages through every collection and writes one JSON file per
collection to `db_migration/export/`, plus a `_manifest.json` with counts.

```bash
cd /app/db_migration
MIGRATION_TOKEN="<token>" python3 export_live_db.py
```

Per-chain fee export (DLP / DUP / IHEZA / LALE):

```bash
MIGRATION_TOKEN="<token>" python3 export_live_db.py --all-chains
```

> The script **never** hard-codes the token; it must be passed via the
> `MIGRATION_TOKEN` env var.

---

## Expected production totals (sanity check)

| Collection | Count | Notes                          |
|------------|-------|--------------------------------|
| users      | 29    | 28 real + 1 leftover `TCD` test user |
| students   | 313   | 97 of them `LALE`              |
| payments   | 794   | ~788 expected                  |

`LALE` users = 6, `LALE` students = 97.

---

## Removal (after the migration)

1. Delete the block in `backend/server.py` between:
   - `# ============ TEMPORARY PAGED LIVE-DB EXPORT ENDPOINTS ============`
   - and the next section header (`# ============ ADMISSION MODELS & ENDPOINTS ============`).
   This removes `MIGRATION_TOKEN`, `_require_migration_token`,
   `db_dump_collections` and `db_dump_collection_page`.
2. Remove the `MIGRATION_TOKEN` line from `backend/.env` and from Emergent
   Secrets.
3. Republish.
4. Verify: `curl -s -o /dev/null -w "%{http_code}\n" https://iheza.online/api/db-dump/collections`
   should return **404**.
