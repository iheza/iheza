#!/usr/bin/env python3
"""Backfill the `academic_year` field on legacy payments and student_fees.

WHY THIS EXISTS
---------------
The Financial Report and Fees Management "All Students" table can filter by
year. New payments are tagged with `academic_year` at write time (see
`record_payment` in server.py), and the year filter falls back to a
`created_at` range for legacy rows that have no `academic_year` field.

That fallback works, but it is slower (it can't use the `academic_year` index)
and it can be wrong for rows whose `created_at` is a datetime object rather
than an ISO string. This script makes the data explicit and consistent by
setting `academic_year` on every legacy row based on its `created_at` year.

It is IDEMPOTENT: rows that already have `academic_year` are left untouched,
so it is safe to run multiple times.

USAGE
-----
    cd /app/backend
    python backfill_academic_year.py            # apply changes
    python backfill_academic_year.py --dry-run  # report only, no writes

The script reads MONGO_URL and DB_NAME from the environment (same as the app,
via backend/.env).
"""
import asyncio
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "iheza_db")


def _year_from_created_at(value):
    """Extract a 4-digit year from a created_at value.

    Handles datetime objects, ISO strings ("2024-05-01T..."), and plain
    date strings ("2024-05-01"). Returns None if the year can't be parsed.
    """
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.year
    text = str(value).strip()
    if len(text) >= 4 and text[:4].isdigit():
        return int(text[:4])
    return None


async def backfill_collection(db, collection_name: str, dry_run: bool) -> dict:
    """Set academic_year on every doc in `collection_name` that lacks it."""
    coll = db[collection_name]
    stats = {"scanned": 0, "updated": 0, "skipped_no_date": 0}

    # Only look at docs that don't already have academic_year.
    cursor = coll.find(
        {"academic_year": {"$exists": False}},
        {"_id": 1, "created_at": 1},
    )

    batch = []
    async for doc in cursor:
        stats["scanned"] += 1
        year = _year_from_created_at(doc.get("created_at"))
        if year is None:
            stats["skipped_no_date"] += 1
            continue
        batch.append((doc["_id"], year))

        # Flush in batches to keep memory flat and reduce round-trips.
        if len(batch) >= 500:
            if not dry_run:
                for _id, y in batch:
                    await coll.update_one({"_id": _id}, {"$set": {"academic_year": y}})
            stats["updated"] += len(batch)
            batch = []

    if batch:
        if not dry_run:
            for _id, y in batch:
                await coll.update_one({"_id": _id}, {"$set": {"academic_year": y}})
        stats["updated"] += len(batch)

    return stats


async def main():
    dry_run = "--dry-run" in sys.argv
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]

    print(f"Connected to DB '{DB_NAME}'")
    print(f"Mode: {'DRY RUN (no writes)' if dry_run else 'APPLY'}")
    print("-" * 60)

    total_updated = 0
    for name in ("payments", "student_fees"):
        stats = await backfill_collection(db, name, dry_run)
        total_updated += stats["updated"]
        print(
            f"{name:15s} scanned={stats['scanned']:6d} "
            f"updated={stats['updated']:6d} "
            f"skipped(no date)={stats['skipped_no_date']:4d}"
        )

    print("-" * 60)
    print(f"Total rows {'that would be ' if dry_run else ''}updated: {total_updated}")

    # Ensure the indexes used by the year filter exist (idempotent).
    if not dry_run:
        try:
            await db.payments.create_index([("student_id", 1), ("academic_year", 1)])
            await db.payments.create_index([("academic_year", 1), ("created_at", 1)])
            await db.payments.create_index([("chain", 1), ("academic_year", 1)])
            await db.student_fees.create_index([("student_id", 1), ("academic_year", 1)])
            await db.student_fees.create_index([("chain", 1), ("academic_year", 1)])
            print("Indexes ensured on payments and student_fees.")
        except Exception as e:  # noqa: BLE001
            print(f"WARNING: could not create indexes: {e}")

    client.close()


if __name__ == "__main__":
    asyncio.run(main())
