# Readable Database Export (JSON) — for the new-account agent

This folder contains the **entire database exported as plain, human/agent-readable
JSON**. It was converted from the MongoDB BSON archive
(`dump/test_database.archive.gz`) so that an AI agent (or any tool) can read the
data directly — no `mongodump`/`mongorestore` binary required to *inspect* it.

## What's here

| File | Description |
|------|-------------|
| `all_collections.json` | **Everything in one file**: `{ "<collection>": [ {doc}, ... ], ... }` |
| `<collection>.json`    | One file per collection (a JSON array of documents) |
| `_manifest.json`       | Collection names + document counts + totals |

**Format:** plain JSON. MongoDB types are flattened for readability:
- `_id` (ObjectId) → plain 24-hex **string**
- dates → **ISO-8601 strings** (e.g. `"2026-04-17T12:11:36.101978+00:00"`)
- no `$oid` / `$date` / `$numberLong` wrappers anywhere

## Contents (28 collections, 1546 documents)

```
admissions: 2            almanac_events: 35       announcements: 2
attendance: 141          bin: 3                   chains: 7
classes: 21              documents: 8             ebooks: 8
examination_reports: 3   expenses: 2              fee_reminders: 393
fee_structures: 2        grades: 4                payments: 252
push_subscriptions: 118  qr_codes: 1              report_cards: 3
school_settings: 1       special_fees: 2          staff_tasks: 3
student_fees: 218        student_task_completions: 43
student_tasks: 5         students: 215            subjects: 35
timetables: 1            users: 18
```

## How to load this into the new account's database

### Option A — Python importer (recommended, no binaries needed)

```bash
# From the folder that contains this README's parent (db_migration/):
/root/.venv/bin/python 7_import_json_to_mongo.py \
    --mongo-url "$MONGO_URL" \
    --db-name   "$DB_NAME" \
    --json-dir  json_readable \
    --drop
```

`--drop` clears each collection first (safe for a fresh DB). Omit it to append.
The script restores `_id` → ObjectId and ISO date strings → `datetime`.

### Option B — mongoimport (if the MongoDB tools are installed)

```bash
for f in json_readable/*.json; do
  name=$(basename "$f" .json)
  [ "$name" = "all_collections" ] && continue
  [ "$name" = "_manifest" ] && continue
  mongoimport --uri "$MONGO_URL" --db "$DB_NAME" --collection "$name" \
              --file "$f" --jsonArray --drop
done
```

> Note: `mongoimport` will store `_id` as a **string** (not ObjectId) and dates
> as strings. That is fine for the app (it uses its own `id` UUID field), but
> Option A preserves the original types more faithfully.

## After importing

1. Set the new account's secrets: **Manage Publishes → Secrets → System keys**
   - `MONGO_URL` → your new cluster connection string
   - `DB_NAME`  → your new database name
2. Republish the app.
3. Verify counts match `_manifest.json`.

## Regenerating this export

If you have the BSON archive and want to regenerate the JSON:

```bash
/root/.venv/bin/python 6_archive_to_json.py dump/test_database.archive.gz
```
