#!/usr/bin/env python3
"""
Convert a MongoDB BSON archive (.archive.gz) into plain, human/agent-readable JSON.

Why: the new-account Emergent agent needs to READ the data. A BSON archive is
binary and cannot be read directly. This script restores the archive into a
temporary local MongoDB database and exports every collection as *relaxed*
JSON (ObjectId -> plain string, dates -> ISO-8601 strings), which any agent or
tool can read and re-import.

Outputs (under db_migration/json_readable/):
  - <collection>.json          one file per collection (array of docs)
  - all_collections.json       single combined file: { "<collection>": [ ... ] }
  - _manifest.json             collection names + document counts + totals

Usage:
  /root/.venv/bin/python 6_archive_to_json.py [path/to/archive.gz]

Default archive: db_migration/dump/test_database.archive.gz
"""
import gzip
import json
import os
import subprocess
import sys
import tempfile
from datetime import datetime, timezone

from bson import json_util
from pymongo import MongoClient

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_ARCHIVE = os.path.join(SCRIPT_DIR, "dump", "test_database.archive.gz")
OUT_DIR = os.path.join(SCRIPT_DIR, "json_readable")

LOCAL_MONGO_URL = os.environ.get("LOCAL_MONGO_URL", "mongodb://localhost:27017")
TMP_DB = "migration_src"


def restore_archive(archive_path: str) -> None:
    """Restore the BSON archive into a temporary local database."""
    print(f"[1/4] Restoring archive into temp DB '{TMP_DB}' ...")
    print(f"      archive: {archive_path}")
    # Drop the temp DB first so re-runs are clean.
    client = MongoClient(LOCAL_MONGO_URL, serverSelectionTimeoutMS=5000)
    client.drop_database(TMP_DB)
    client.close()

    cmd = [
        "mongorestore",
        f"--uri={LOCAL_MONGO_URL}",
        f"--archive={archive_path}",
        "--gzip",
        f"--nsFrom=test_database.*",
        f"--nsTo={TMP_DB}.*",
        "--drop",
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        print(result.stdout)
        print(result.stderr, file=sys.stderr)
        raise SystemExit(f"mongorestore failed (exit {result.returncode})")
    print("      restore OK")


def relax(value):
    """Recursively flatten MongoDB Extended JSON wrappers into plain values.

    Handles the wrapper dicts produced by json_util:
      {"$oid": "..."}          -> "..."            (plain string)
      {"$date": "..."}         -> "..."            (ISO-8601 string)
      {"$date": {"$numberLong": "..."}} -> ISO-8601 string
      {"$numberLong": "..."}   -> int
      {"$numberDecimal": "..."}-> float (best effort)
      {"$numberDouble": "..."} -> float
      {"$binary": {...}}       -> base64 string
    """
    if isinstance(value, dict):
        # Single-key Extended JSON wrappers.
        if len(value) == 1:
            (k, v), = value.items()
            if k == "$oid":
                return str(v)
            if k == "$date":
                # $date may be an ISO string or {"$numberLong": "ms"}
                if isinstance(v, dict) and "$numberLong" in v:
                    ms = int(v["$numberLong"])
                    return datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc).isoformat()
                return v
            if k == "$numberLong":
                return int(v)
            if k in ("$numberDouble", "$numberDecimal"):
                try:
                    return float(v)
                except (TypeError, ValueError):
                    return v
            if k == "$numberInt":
                return int(v)
            if k == "$binary":
                # {"$binary": {"base64": "...", "subType": "..."}}
                if isinstance(v, dict) and "base64" in v:
                    return v["base64"]
                return v
        return {k: relax(v) for k, v in value.items()}
    if isinstance(value, list):
        return [relax(v) for v in value]
    return value



def export_collections() -> dict:
    """Export every collection to relaxed JSON. Returns {collection: count}."""
    print("[2/4] Exporting collections to relaxed JSON ...")
    os.makedirs(OUT_DIR, exist_ok=True)

    client = MongoClient(LOCAL_MONGO_URL, serverSelectionTimeoutMS=5000)
    db = client[TMP_DB]
    names = sorted(db.list_collection_names())

    counts = {}
    combined = {}
    for name in names:
        docs = []
        for doc in db[name].find({}):
            # json_util.dumps -> Extended JSON string; json.loads -> dict with
            # $oid/$date wrappers; then relax() flattens them to plain values.
            wrapped = json.loads(json_util.dumps(doc, json_options=json_util.RELAXED_JSON_OPTIONS))
            docs.append(relax(wrapped))

        counts[name] = len(docs)
        combined[name] = docs

        with open(os.path.join(OUT_DIR, f"{name}.json"), "w", encoding="utf-8") as f:
            json.dump(docs, f, ensure_ascii=False, indent=2)
        print(f"      - {name}: {len(docs)} docs")

    client.close()
    return counts, combined


def write_combined(counts: dict, combined: dict) -> None:
    print("[3/4] Writing combined all_collections.json ...")
    path = os.path.join(OUT_DIR, "all_collections.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(combined, f, ensure_ascii=False, indent=2)
    print(f"      {path} ({os.path.getsize(path):,} bytes)")


def write_manifest(counts: dict) -> None:
    print("[4/4] Writing _manifest.json ...")
    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source_archive": os.path.basename(DEFAULT_ARCHIVE),
        "format": "relaxed JSON (ObjectId -> string, dates -> ISO-8601)",
        "collection_count": len(counts),
        "total_documents": sum(counts.values()),
        "collections": counts,
    }
    path = os.path.join(OUT_DIR, "_manifest.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f"      {path}")
    print()
    print("=" * 60)
    print(f" DONE: {len(counts)} collections, {sum(counts.values())} documents")
    print(f" Output dir: {OUT_DIR}")
    print("=" * 60)


def main() -> None:
    archive = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_ARCHIVE
    if not os.path.exists(archive):
        raise SystemExit(f"Archive not found: {archive}")
    restore_archive(archive)
    counts, combined = export_collections()
    write_combined(counts, combined)
    write_manifest(counts)


if __name__ == "__main__":
    main()
