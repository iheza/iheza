#!/usr/bin/env python3
"""
Convert the gzipped JSON dump produced by the temporary `/api/db-dump` endpoint
into the readable per-collection JSON that `7_import_json_to_mongo.py` consumes.

The endpoint returns a single gzipped file whose content is:
    { "<collection>": [ {doc}, {doc}, ... ], ... }
where each doc is MongoDB *Extended JSON* (json_util.dumps), i.e. it may contain
wrappers like {"$oid": "..."} and {"$date": {"$numberLong": "..."}}.

This script:
  1. Reads the .json.gz dump (from the endpoint) OR a plain .json dump.
  2. Flattens the Extended-JSON wrappers into plain values (ObjectId -> string,
     dates -> ISO-8601 strings) using the same `relax()` logic as
     6_archive_to_json.py, so the output format is identical.
  3. Writes one file per collection + all_collections.json + _manifest.json
     into db_migration/json_readable/ (the dir 7_import_json_to_mongo.py reads).

Usage:
  /root/.venv/bin/python 8_json_dump_to_readable.py [path/to/dump.json.gz]

Default input: db_migration/dump/production_dump.json.gz
"""
import gzip
import json
import os
import sys
from datetime import datetime, timezone

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_INPUT = os.path.join(SCRIPT_DIR, "dump", "production_dump.json.gz")
OUT_DIR = os.path.join(SCRIPT_DIR, "json_readable")


def relax(value):
    """Recursively flatten MongoDB Extended JSON wrappers into plain values.

    Mirrors the logic in 6_archive_to_json.py so downstream import is identical.
    """
    if isinstance(value, dict):
        if len(value) == 1:
            (k, v), = value.items()
            if k == "$oid":
                return str(v)
            if k == "$date":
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
                if isinstance(v, dict) and "base64" in v:
                    return v["base64"]
                return v
        return {k: relax(v) for k, v in value.items()}
    if isinstance(value, list):
        return [relax(v) for v in value]
    return value


def load_dump(path: str) -> dict:
    """Load the dump file (gzipped or plain JSON) into {collection: [docs]}."""
    print(f"[1/3] Reading dump: {path}")
    if path.endswith(".gz"):
        with gzip.open(path, "rt", encoding="utf-8") as f:
            data = json.load(f)
    else:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    if not isinstance(data, dict):
        raise SystemExit("Unexpected dump format: top-level JSON is not an object.")
    print(f"      {len(data)} collections found")
    return data


def export(data: dict):
    """Write per-collection JSON + combined + manifest. Returns counts."""
    print("[2/3] Writing readable JSON ...")
    os.makedirs(OUT_DIR, exist_ok=True)

    counts = {}
    combined = {}
    for name in sorted(data.keys()):
        docs = [relax(d) for d in data[name]]
        counts[name] = len(docs)
        combined[name] = docs
        with open(os.path.join(OUT_DIR, f"{name}.json"), "w", encoding="utf-8") as f:
            json.dump(docs, f, ensure_ascii=False, indent=2)
        print(f"      - {name}: {len(docs)} docs")

    with open(os.path.join(OUT_DIR, "all_collections.json"), "w", encoding="utf-8") as f:
        json.dump(combined, f, ensure_ascii=False, indent=2)
    return counts


def write_manifest(counts: dict, source: str) -> None:
    print("[3/3] Writing _manifest.json ...")
    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source_dump": os.path.basename(source),
        "format": "relaxed JSON (ObjectId -> string, dates -> ISO-8601)",
        "collection_count": len(counts),
        "total_documents": sum(counts.values()),
        "collections": counts,
    }
    with open(os.path.join(OUT_DIR, "_manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print()
    print("=" * 60)
    print(f" DONE: {len(counts)} collections, {sum(counts.values())} documents")
    print(f" Output dir: {OUT_DIR}")
    print("=" * 60)


def main() -> None:
    src = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_INPUT
    if not os.path.exists(src):
        raise SystemExit(f"Dump not found: {src}")
    data = load_dump(src)
    counts = export(data)
    write_manifest(counts, src)


if __name__ == "__main__":
    main()
