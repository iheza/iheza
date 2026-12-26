#!/usr/bin/env python3
"""
READ-ONLY diagnostic: find suspected DUPLICATE payments.

A "duplicate" here = same student_id + same amount + same calendar day,
appearing more than once. These are the rows that inflate "Paid" and create
fake "Overpaid" balances (e.g. five 795,000 payments seconds apart).

This script NEVER deletes anything. It only prints a report so you can review.

Usage:
    python3 find_duplicate_payments.py                 # uses .env MONGO_URL/DB_NAME
    MONGO_URL=... DB_NAME=... python3 find_duplicate_payments.py
    python3 find_duplicate_payments.py --chain LALE    # filter to one chain
"""
import os
import sys
from collections import defaultdict
from datetime import datetime

from pymongo import MongoClient

# Load .env if present (same as server.py)
try:
    from dotenv import load_dotenv
    load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))
except Exception:
    pass

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")

chain_filter = None
if "--chain" in sys.argv:
    i = sys.argv.index("--chain")
    if i + 1 < len(sys.argv):
        chain_filter = sys.argv[i + 1]


def day_of(p):
    """Best-effort calendar day string for a payment."""
    ca = p.get("created_at") or p.get("payment_date") or p.get("date") or ""
    if isinstance(ca, datetime):
        return ca.strftime("%Y-%m-%d")
    s = str(ca)
    return s[:10] if len(s) >= 10 else s


def main():
    client = MongoClient(MONGO_URL)
    db = client[DB_NAME]
    print(f"DB: {DB_NAME}  |  chain filter: {chain_filter or '(all)'}")

    # Map student_id -> display name (try id, admission_no, _id)
    students = list(db.students.find(
        {}, {"_id": 1, "id": 1, "admission_no": 1, "first_name": 1,
             "last_name": 1, "chain": 1, "class_name": 1}
    ))
    name_by_id = {}
    chain_by_id = {}
    for s in students:
        nm = f"{s.get('first_name','')} {s.get('last_name','')}".strip()
        for ident in [s.get("id"), str(s.get("_id")), s.get("admission_no")]:
            if ident:
                name_by_id[ident] = nm
                chain_by_id[ident] = s.get("chain")

    # Group payments by (student_id, amount, day)
    groups = defaultdict(list)
    total_payments = 0
    for p in db.payments.find({}, {"_id": 0}):
        total_payments += 1
        sid = p.get("student_id")
        amt = p.get("amount", 0)
        groups[(sid, amt, day_of(p))].append(p)

    dup_groups = {k: v for k, v in groups.items() if len(v) > 1}

    # Optional chain filter
    if chain_filter:
        dup_groups = {
            k: v for k, v in dup_groups.items()
            if chain_by_id.get(k[0]) == chain_filter
        }

    print(f"Total payments scanned: {total_payments}")
    print(f"Duplicate groups found: {len(dup_groups)}\n")

    grand_extra = 0
    grand_extra_amount = 0
    for (sid, amt, day), rows in sorted(
        dup_groups.items(), key=lambda kv: -kv[1][0].get("amount", 0) * (len(kv[1]) - 1)
    ):
        extra_count = len(rows) - 1
        extra_amount = extra_count * amt
        grand_extra += extra_count
        grand_extra_amount += extra_amount
        nm = name_by_id.get(sid, "(unknown)")
        ch = chain_by_id.get(sid, "?")
        print(f"[{ch}] {nm}  student_id={sid}")
        print(f"    amount={amt:,.0f}  day={day}  occurrences={len(rows)}  "
              f"-> {extra_count} extra = {extra_amount:,.0f} inflated")
        for r in sorted(rows, key=lambda x: str(x.get("created_at", ""))):
            print(f"      - receipt={r.get('receipt_no') or r.get('id')}  "
                  f"created_at={r.get('created_at')}  method={r.get('payment_method')}")
        print()

    print("=" * 60)
    print(f"TOTAL extra (duplicate) payments: {grand_extra}")
    print(f"TOTAL inflated amount: TZS {grand_extra_amount:,.0f}")
    print("=" * 60)
    print("\nNOTE: This is READ-ONLY. Nothing was deleted.")
    print("Review the list above, then decide which to remove.")


if __name__ == "__main__":
    main()
