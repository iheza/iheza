MANAGE#!/usr/bin/env python3
"""
SAFE cleanup of OVERPAID payments.

Rule (per the school's definition):
    A student's FULL FEE is the amount in `student_fees.amount`.
    ANY money paid BEYOND that full fee is a DUPLICATE / erroneous payment.

For each student:
  1. Compute the full fee (student_fees.amount; fallback to fee_structures).
  2. Sort that student's payments chronologically (oldest first).
  3. Keep payments until the running total reaches the fee.
  4. Any payment that pushes the running total BEYOND the fee is flagged as
     "excess". The excess payments are the ones to remove.

This script is DRY-RUN by default. It prints exactly what it WOULD delete.
Nothing is deleted unless you pass --apply.

After deleting (with --apply), it recomputes each affected student's
student_fees paid_amount / balance / status from the remaining payments.

Usage:
    # Dry run (safe, prints what would be removed):
    python3 cleanup_overpaid_payments.py --chain LALE

    # Actually delete the excess payments:
    python3 cleanup_overpaid_payments.py --chain LALE --apply

    # All chains:
    python3 cleanup_overpaid_payments.py --apply

Env:
    MONGO_URL, DB_NAME  (same as server.py; loaded from .env if present)
"""
import os
import sys
from collections import defaultdict
from datetime import datetime, timezone

# Ensure pymongo is importable. If the system python lacks it, re-exec into
# the project venv (/root/.venv) which has the backend dependencies installed.
try:
    from pymongo import MongoClient
except ModuleNotFoundError:
    _venv_py = "/root/.venv/bin/python"
    # Compare the *unresolved* executable path: the venv python is a symlink
    # to the system python, so realpath() would wrongly report them equal.
    if os.path.exists(_venv_py) and os.path.abspath(sys.executable) != os.path.abspath(_venv_py):
        os.execv(_venv_py, [_venv_py, os.path.abspath(__file__)] + sys.argv[1:])
    raise

try:
    from dotenv import load_dotenv
    load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))
except Exception:
    pass

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")

APPLY = "--apply" in sys.argv
chain_filter = None
if "--chain" in sys.argv:
    i = sys.argv.index("--chain")
    if i + 1 < len(sys.argv):
        chain_filter = sys.argv[i + 1].upper()


def parse_dt(v):
    if isinstance(v, datetime):
        return v if v.tzinfo else v.replace(tzinfo=timezone.utc)
    try:
        return datetime.fromisoformat(str(v).replace("Z", "+00:00"))
    except Exception:
        return datetime.min.replace(tzinfo=timezone.utc)


def main():
    client = MongoClient(MONGO_URL)
    db = client[DB_NAME]
    print(f"DB: {DB_NAME}  |  chain: {chain_filter or '(all)'}  |  "
          f"MODE: {'APPLY (will delete)' if APPLY else 'DRY-RUN (no changes)'}\n")

    # ---- Build student lookup (id / admission_no / _id -> student) ----
    students = list(db.students.find(
        {}, {"_id": 1, "id": 1, "admission_no": 1, "first_name": 1,
             "last_name": 1, "chain": 1, "class_name": 1}
    ))
    ident_to_student = {}
    for s in students:
        for ident in [s.get("id"), str(s.get("_id")), s.get("admission_no")]:
            if ident:
                ident_to_student[ident] = s

    # ---- Fee totals per student (sum of student_fees.amount) ----
    fee_totals = defaultdict(float)
    for f in db.student_fees.find({}, {"student_id": 1, "amount": 1}):
        sid = f.get("student_id")
        if sid:
            fee_totals[sid] += f.get("amount") or 0

    # ---- Fee-structure fallback per (chain, class) ----
    fs_totals = defaultdict(float)
    for fs in db.fee_structures.find({"status": "active"},
                                     {"chain": 1, "class_name": 1, "amount": 1}):
        key = (fs.get("chain"), fs.get("class_name") or "")
        fs_totals[key] += fs.get("amount") or 0

    # ---- Group payments by student ----
    payments_by_student = defaultdict(list)
    for p in db.payments.find({}, {"_id": 1, "id": 1, "student_id": 1, "amount": 1,
                                   "created_at": 1, "reference_no": 1,
                                   "payment_method": 1, "fee_type": 1}):
        sid = p.get("student_id")
        if sid:
            payments_by_student[sid].append(p)

    total_to_delete = 0
    total_amount = 0
    affected_students = []

    for sid, pays in payments_by_student.items():
        student = ident_to_student.get(sid)
        if not student:
            continue
        if chain_filter and (student.get("chain") or "").upper() != chain_filter:
            continue

        # Resolve the full fee for this student
        fee = fee_totals.get(sid, 0)
        if fee <= 0:
            # try other identifiers
            for ident in [student.get("id"), str(student.get("_id")), student.get("admission_no")]:
                if ident and fee_totals.get(ident, 0) > 0:
                    fee = fee_totals[ident]
                    break
        if fee <= 0:
            # fee-structure fallback
            fee = (fs_totals.get((student.get("chain"), student.get("class_name") or ""), 0)
                   or fs_totals.get((student.get("chain"), ""), 0))
        if fee <= 0:
            continue  # no known fee -> cannot judge overpayment, skip

        # Sort chronologically (oldest first)
        pays_sorted = sorted(pays, key=lambda p: parse_dt(p.get("created_at")))

        running = 0.0
        excess = []
        for p in pays_sorted:
            amt = p.get("amount") or 0
            if running >= fee:
                # Already fully paid -> this whole payment is excess
                excess.append(p)
            elif running + amt > fee:
                # This payment pushes over the fee -> it's the excess one
                excess.append(p)
                running += amt
            else:
                running += amt

        if not excess:
            continue

        name = f"{student.get('first_name','')} {student.get('last_name','')}".strip()
        excess_amt = sum(p.get("amount") or 0 for p in excess)
        total_paid = sum(p.get("amount") or 0 for p in pays)
        print(f"[{student.get('chain')}] {name}  ({sid})")
        print(f"    fee={fee:,.0f}  total_paid={total_paid:,.0f}  "
              f"overpaid={total_paid - fee:,.0f}")
        print(f"    -> {len(excess)} excess payment(s) = {excess_amt:,.0f} to remove:")
        for p in excess:
            print(f"       - ref={p.get('reference_no') or p.get('id')}  "
                  f"amount={p.get('amount'):,.0f}  "
                  f"created_at={p.get('created_at')}  method={p.get('payment_method')}")
        print()

        total_to_delete += len(excess)
        total_amount += excess_amt
        affected_students.append((sid, student))

        if APPLY:
            ids = [p["_id"] for p in excess if "_id" in p]
            if ids:
                db.payments.delete_many({"_id": {"$in": ids}})

    print("=" * 64)
    print(f"Students affected: {len(affected_students)}")
    print(f"Excess payments {'DELETED' if APPLY else 'to delete'}: {total_to_delete}")
    print(f"Amount {'removed' if APPLY else 'to remove'}: TZS {total_amount:,.0f}")
    print("=" * 64)

    if APPLY and affected_students:
        # Recompute student_fees paid/balance/status from remaining payments
        print("\nRecomputing student_fees for affected students...")
        for sid, student in affected_students:
            idents = {sid}
            for ident in [student.get("id"), str(student.get("_id")), student.get("admission_no")]:
                if ident:
                    idents.add(ident)
            total_paid = 0
            for p in db.payments.find({"student_id": {"$in": list(idents)}}, {"amount": 1}):
                total_paid += p.get("amount") or 0
            sf = db.student_fees.find_one({"student_id": {"$in": list(idents)}})
            if not sf:
                continue
            fee = sf.get("amount") or 0
            balance = fee - total_paid
            if fee <= 0:
                status = "pending"
            elif balance <= 0:
                status = "paid"
            elif total_paid > 0:
                status = "partial"
            else:
                status = "pending"
            db.student_fees.update_one(
                {"_id": sf["_id"]},
                {"$set": {"paid_amount": total_paid, "balance": balance, "status": status}},
            )
        print("Done. student_fees recomputed.")
    elif not APPLY:
        print("\nDRY-RUN: nothing was deleted. Re-run with --apply to delete the excess payments.")


if __name__ == "__main__":
    main()
