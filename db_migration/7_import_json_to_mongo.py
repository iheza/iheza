#!/usr/bin/env python3
"""
Import the plain JSON produced by 6_archive_to_json.py back into MongoDB.

This is the counterpart used in the NEW account: it reads the readable JSON
files (json_readable/<collection>.json) and inserts them into the target
database. Because the JSON is plain (no $oid/$date wrappers), we restore the
MongoDB types explicitly:
  - "_id"        -> ObjectId (if it looks like a 24-hex string)
  - "*_at"/"date*" ISO strings -> datetime (best effort)

Usage:
  /root/.venv/bin/python 7_import_json_to_mongo.py \
      --mongo-url "mongodb://localhost:27017" \
      --db-name   "iheza_db" \
      [--json-dir json_readable] \
      [--drop]

If --mongo-url / --db-name are omitted, MONGO_URL / DB_NAME env vars are used.
"""
import argparse
import json
import os
import re
from datetime import datetime, timezone

from bson import ObjectId
from pymongo import MongoClient

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_JSON_DIR = os.path.join(SCRIPT_DIR, "json_readable")

OID_RE = re.compile(r"^[0-9a-fA-F]{24}$")
ISO_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}")


def maybe_objectid(value):
    if isinstance(value, str) and OID_RE.match(value):
        try:
            return ObjectId(value)
        except Exception:  # noqa: BLE001
            return value
    return value


def maybe_datetime(value):
    if isinstance(value, str) and ISO_RE.match(value):
        try:
            return datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return value
    return value


def convert_doc(doc: dict) -> dict:
    out = {}
    for k, v in doc.items():
        if k == "_id":
            out[k] = maybe_objectid(v)
        elif isinstance(v, str):
            out[k] = maybe_datetime(v)
        else:
            out[k] = v
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--mongo-url", default=os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
    ap.add_argument("--db-name", default=os.environ.get("DB_NAME", "iheza_db"))
    ap.add_argument("--json-dir", default=DEFAULT_JSON_DIR)
    ap.add_argument("--drop", action="store_true", help="Drop each collection before import")
    args = ap.parse_args()

    if not os.path.isdir(args.json_dir):
        raise SystemExit(f"JSON dir not found: {args.json_dir}")

    client = MongoClient(args.mongo_url, serverSelectionTimeoutMS=10000)
    db = client[args.db_name]

    files = sorted(f for f in os.listdir(args.json_dir)
                   if f.endswith(".json") and not f.startswith("_") and f != "all_collections.json")

    total = 0
    for fname in files:
        coll = fname[:-5]
        with open(os.path.join(args.json_dir, fname), encoding="utf-8") as f:
            docs = json.load(f)
        if args.drop:
            db[coll].drop()
        if docs:
            db[coll].insert_many([convert_doc(d) for d in docs], ordered=False)
        total += len(docs)
        print(f"  {coll}: {len(docs)} docs")

    print(f"\nImported {total} documents into '{args.db_name}' ({len(files)} collections).")
    client.close()


if __name__ == "__main__":
    main()
