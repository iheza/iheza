#!/usr/bin/env python3
"""
Recompute student_fees.paid_amount / balance / status from the payments collection.

PROBLEM
-------
The `student_fees` collection stores a denormalized `paid_amount` counter that is
incremented/decremented whenever a payment is recorded/edited/deleted. Over time
this counter drifts out of sync with the actual `payments` collection (e.g. a
payment was imported directly, a payment was edited without the counter being
updated, or a record was seeded). This caused the Financial Report to disagree
with the Fees Management screen.

Example (Maliha Saleh Hassan, DLP/STU0443/2024):
    student_fees.amount      = 2,040,000
    student_fees.paid_amount = 1,925,000   <-- STALE
    student_fees.balance     = 2,040,000   <-- STALE
    student_fees.status      = 'pending'   <-- STALE
    payments (actual)        = 810,000     <-- TRUE amount paid

FIX
---
For every student_fees record, sum the ACTUAL payments for that student (matching
on any of the student's identifiers: UUID id, MongoDB _id, admission_no) and write
back the correct `paid_amount`, `balance`, and `status`.

The `payments` collection is the single source of truth for money received.

Idempotent: safe to run multiple times. Only writes when a value actually changes.

Usage:
    cd backend
    python3 sync_student_fees_paid_amount.py            # apply fixes
    python3 sync_student_fees_paid_amount.py --dry-run  # preview only
"""

import asyncio
import os
import sys

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(ROOT_DIR, '.env'))

MONGO_URL = os.environ.get('MONGO_URL', 'mongodb://localhost:27017')
DB_NAME = os.environ.get('DB_NAME', 'test_database')

DRY_RUN = '--dry-run' in sys.argv


def compute_status(total_fee, paid_amount):
    if total_fee <= 0:
        return 'pending'
    balance = total_fee - paid_amount
    if balance <= 0:
        return 'paid'
    if paid_amount > 0:
        return 'partial'
    return 'pending'


async def main():
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]

    print(f"Connected to {DB_NAME}  (dry_run={DRY_RUN})")

    # Build a map of student identifiers -> canonical student id.
    # A student may be referenced by UUID `id`, MongoDB `_id`, or `admission_no`.
    students = await db.students.find(
        {}, {"_id": 1, "id": 1, "admission_no": 1}
    ).to_list(100000)

    # identifier -> set of all identifiers for that student
    ident_to_group = {}
    for s in students:
        idents = set()
        if s.get("id"):
            idents.add(s["id"])
        if s.get("_id") is not None:
            idents.add(str(s["_id"]))
        if s.get("admission_no"):
            idents.add(s["admission_no"])
        for i in idents:
            ident_to_group[i] = idents

    # Sum payments per identifier
    paid_by_ident = {}
    async for p in db.payments.find({}, {"_id": 0, "student_id": 1, "amount": 1}):
        sid = p.get("student_id")
        if sid:
            paid_by_ident[sid] = paid_by_ident.get(sid, 0) + (p.get("amount") or 0)

    # For each student_fees record, resolve the true paid amount across all
    # identifiers that belong to the same student.
    fixed = 0
    checked = 0
    async for fee in db.student_fees.find({}):
        checked += 1
        sid = fee.get("student_id")
        if not sid:
            continue

        group = ident_to_group.get(sid, {sid})
        true_paid = sum(paid_by_ident.get(i, 0) for i in group)

        total_fee = fee.get("amount") or 0
        balance = total_fee - true_paid
        status = compute_status(total_fee, true_paid)

        old_paid = fee.get("paid_amount")
        old_balance = fee.get("balance")
        old_status = fee.get("status")

        # Only update if something actually changed
        changed = (
            old_paid != true_paid
            or old_balance != balance
            or old_status != status
        )
        if not changed:
            continue

        fixed += 1
        print(
            f"  FIX student_id={sid}  "
            f"paid {old_paid} -> {true_paid}  "
            f"balance {old_balance} -> {balance}  "
            f"status {old_status} -> {status}"
        )

        if not DRY_RUN:
            await db.student_fees.update_one(
                {"_id": fee["_id"]},
                {"$set": {
                    "paid_amount": true_paid,
                    "balance": balance,
                    "status": status,
                }},
            )

    print(
        f"\nDone. Checked {checked} student_fees records, "
        f"{'would fix' if DRY_RUN else 'fixed'} {fixed}."
    )
    client.close()


if __name__ == "__main__":
    asyncio.run(main())
