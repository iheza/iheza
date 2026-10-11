#!/usr/bin/env python3
"""
Export the live IHEZA database via the token-protected /api/db-dump endpoints.

Receipt images (huge base64 blobs) are stripped to keep responses small and
avoid proxy 520 errors. Fees can be exported per chain.

Usage:
    python export_live_db.py                 # export all collections (no receipts)
    python export_live_db.py --chain DLP     # fee collections for one chain
    python export_live_db.py --all-chains    # fee collections for DLP, DUP, IHEZA, LALE

Outputs:
    db_migration/export/<collection>.json          (all collections)
    db_migration/export/<collection>__<CHAIN>.json (per-chain fees)
    db_migration/export/_manifest.json
"""
import argparse
import json
import os
import ssl
import sys
import time
import urllib.request
import urllib.error

BASE_URL = os.environ.get("BASE_URL", "https://iheza.online")
# The token is NEVER hardcoded here (this file is committed to git). Pass it via
# the MIGRATION_TOKEN environment variable, e.g.:
#   MIGRATION_TOKEN="<token>" python export_live_db.py
TOKEN = os.environ.get("MIGRATION_TOKEN", "")
if not TOKEN:
    sys.stderr.write(
        "ERROR: MIGRATION_TOKEN is not set. Export the token from the app's "
        "backend/.env and pass it via the MIGRATION_TOKEN env var.\n"
    )
    sys.exit(2)
PAGE_SIZE = int(os.environ.get("PAGE_SIZE", "100"))

MIN_PAGE_SIZE = 1
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "export")

# Cloudflare (fronting iheza.online) sometimes fails the TLS 1.3 handshake
# from this sandbox (curl exit 35). Forcing TLS 1.2 works reliably.
SSL_CTX = ssl.create_default_context()
try:
    SSL_CTX.maximum_version = ssl.TLSVersion.TLSv1_2
except Exception:  # noqa: BLE001
    pass

# Fields to strip from every document (giant base64 blobs we don't need).
EXCLUDE_FIELDS = "receipt_image,receipt_images,photo,image,images,avatar,logo,signature"

# Collections that should be exported per-chain (fees).
CHAIN_COLLECTIONS = ["student_fees", "payments", "fee_reminders", "special_fees"]

# Real chain codes present in the live data (from the users collection).
# NOTE: "TCD" is a leftover test chain ("Test Chain To Delete") and is excluded.
ALL_CHAINS = ["DLP", "DUP", "IHEZA", "LALE"]


class TooLarge(Exception):
    """Raised when the proxy rejects a response as too large (HTTP 520)."""


def get(path, retries=3):
    url = f"{BASE_URL}{path}"
    req = urllib.request.Request(url, headers={"X-Migration-Token": TOKEN})
    last_err = None
    for attempt in range(1, retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=90, context=SSL_CTX) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "replace")[:300]
            if 400 <= e.code < 500 and e.code != 429:
                raise RuntimeError(f"HTTP {e.code} for {url}: {body}")
            if e.code == 520:
                raise TooLarge(f"HTTP 520 for {url}")
            last_err = RuntimeError(f"HTTP {e.code} for {url}: {body}")
            print(f"    retry {attempt}/{retries} after HTTP {e.code}")
            time.sleep(2 * attempt)
        except TooLarge:
            raise
        except Exception as e:  # noqa: BLE001
            last_err = e
            print(f"    retry {attempt}/{retries} after error: {e}")
            time.sleep(2 * attempt)
    raise RuntimeError(f"Failed after {retries} attempts: {last_err}")


def fetch_collection(name, chain=None):
    """Page through a collection (optionally filtered by chain), shrinking on 520."""
    docs = []
    skip = 0
    pages = 0
    limit = PAGE_SIZE
    while True:
        params = f"skip={skip}&limit={limit}&exclude={EXCLUDE_FIELDS}"
        if chain:
            params += f"&chain={chain}"
        try:
            page = get(f"/api/db-dump/{name}?{params}")
        except TooLarge:
            if limit > MIN_PAGE_SIZE:
                limit = max(MIN_PAGE_SIZE, limit // 2)
                print(f"    page too large, shrinking limit to {limit} and retrying")
                continue
            raise
        pages += 1
        if not page:
            break
        docs.extend(page)
        skip += len(page)
        print(f"    page {pages}: +{len(page)} (total {len(docs)})")
        if len(page) < limit:
            break
    return docs, pages


def save(name, docs, pages, expected=None):
    out_path = os.path.join(OUT_DIR, f"{name}.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(docs, f, ensure_ascii=False, indent=2)
    status = "OK"
    if expected is not None:
        status = "OK" if len(docs) == expected else "MISMATCH"
    print(f"    -> saved {len(docs)} docs to {out_path} [{status}]\n")
    return {"exported": len(docs), "pages": pages, "status": status,
            "expected": expected}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--chain", help="Only export fee collections for this chain")
    parser.add_argument("--all-chains", action="store_true",
                        help="Export fee collections for every chain in ALL_CHAINS")
    parser.add_argument("--no-chain", action="store_true",
                        help="Export fee docs with null/empty chain (unassigned)")
    args = parser.parse_args()

    os.makedirs(OUT_DIR, exist_ok=True)
    print(f"Exporting from {BASE_URL} -> {OUT_DIR}")
    print(f"Excluding fields: {EXCLUDE_FIELDS}\n")

    manifest = {}
    total_docs = 0

    if args.no_chain:
        # Export fee docs with null/empty chain (unassigned). Uses the
        # __NONE__ sentinel understood by the /api/db-dump endpoint.
        for name in CHAIN_COLLECTIONS:
            print(f"[{name} :: (no chain)]")
            docs, pages = fetch_collection(name, chain="__NONE__")
            key = f"{name}__NOCHAIN"
            manifest[key] = save(key, docs, pages)
            total_docs += len(docs)
    elif args.chain or args.all_chains:
        chains = ALL_CHAINS if args.all_chains else [args.chain]
        for chain in chains:
            for name in CHAIN_COLLECTIONS:
                print(f"[{name} :: {chain}]")
                docs, pages = fetch_collection(name, chain=chain)
                key = f"{name}__{chain}"
                manifest[key] = save(key, docs, pages)
                total_docs += len(docs)
    else:
        collections = get("/api/db-dump/collections")
        for col in collections:
            name = col["name"]
            expected = col["count"]
            out_path = os.path.join(OUT_DIR, f"{name}.json")

            # Resume: skip if already exported with the correct count.
            if os.path.exists(out_path):
                try:
                    with open(out_path, encoding="utf-8") as f:
                        existing = json.load(f)
                    if len(existing) == expected:
                        print(f"[{name}] already exported ({len(existing)} docs) - skipping\n")
                        manifest[name] = {"expected": expected, "exported": len(existing),
                                          "pages": 0, "status": "OK"}
                        total_docs += len(existing)
                        continue
                except Exception:  # noqa: BLE001
                    pass

            print(f"[{name}] expected {expected} docs")
            docs, pages = fetch_collection(name)
            manifest[name] = save(name, docs, pages, expected=expected)
            total_docs += len(docs)

    with open(os.path.join(OUT_DIR, "_manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    mismatches = [k for k, v in manifest.items() if v["status"] != "OK"]
    print("=" * 60)
    print(f"Done. {len(manifest)} collections, {total_docs} total docs.")
    if mismatches:
        print(f"WARNING: count mismatches in: {', '.join(mismatches)}")
        return 1
    print("All collection counts match. Export complete.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
