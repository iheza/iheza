#!/usr/bin/env python3
"""
Remove duplicate grade documents from the `grades` collection.

A student should only ever have ONE grade per (student_id, subject_id, term,
academic_year). Historical duplicate rows (created before the record_grade
upsert fix) caused subjects like Kiswahili to appear 2-3 times on report cards
(e.g. AHMDA ABDALLA, ALEENA ABDALLA, ARSHAN, ASHFAT in DLP Term 3).

This script keeps the MOST RECENTLY recorded document for each group and
deletes the older duplicates. It is idempotent and safe to re-run.

Usage:
    # Uses MONGO_URL / DB_NAME from backend/.env by default
    python3 backend/dedupe_grades.py

    # Or override explicitly:
    MONGO_URL="mongodb+srv://..." DB_NAME="iheza_db" python3 backend/dedupe_grades.py

    # Dry run (report only, no deletions):
    DRY_RUN=1 python3 backend/dedupe_grades.py
"""
import os
import sys
from pathlib import Path
from collections import defaultdict

from dotenv import load_dotenv
from pymongo import MongoClient

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "iheza_db")
DRY_RUN = os.environ.get("DRY_RUN", "0") == "1"


def sort_key(doc):
    return str(doc.get("recorded_at") or doc.get("updated_at") or "")


def main():
    print(f"Connecting to {MONGO_URL} / db={DB_NAME} (dry_run={DRY_RUN})")
    client = MongoClient(MONGO_URL)
    db = client[DB_NAME]
    grades = db.grades

    total = grades.count_documents({})
    print(f"Total grade documents: {total}")

    # Group by (student_id, subject_id, term, academic_year)
    groups = defaultdict(list)
    cursor = grades.find({}, {"_id": 1, "id": 1, "student_id": 1, "subject_id": 1,
                              "term": 1, "academic_year": 1, "recorded_at": 1,
                              "updated_at": 1})
    for g in cursor:
        key = (
            g.get("student_id"),
            g.get("subject_id"),
            g.get("term"),
            g.get("academic_year"),
        )
        groups[key].append(g)

    dup_groups = {k: v for k, v in groups.items() if len(v) > 1}
    print(f"Groups with duplicates: {len(dup_groups)}")

    to_delete = []
    for key, docs in dup_groups.items():
        # Keep the most recently recorded doc
        docs_sorted = sorted(docs, key=sort_key, reverse=True)
        keep = docs_sorted[0]
        for d in docs_sorted[1:]:
            to_delete.append(d["_id"])
        print(f"  student={key[0]} subject={key[1]} term={key[2]} year={key[3]} "
              f"-> {len(docs)} docs, keeping id={keep.get('id')}")

    print(f"Duplicate documents to delete: {len(to_delete)}")

    if DRY_RUN:
        print("DRY RUN - no deletions performed.")
        return

    if to_delete:
        result = grades.delete_many({"_id": {"$in": to_delete}})
        print(f"Deleted {result.deleted_count} duplicate grade documents.")
    else:
        print("No duplicates found - nothing to delete.")

    print(f"Remaining grade documents: {grades.count_documents({})}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)
