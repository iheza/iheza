#!/usr/bin/env python3
"""
Verification test for the report-card subject de-duplication fix.

Reproduces the production bug: a student has MULTIPLE subject records named
"Kiswahili" (different ids, e.g. one per chain) AND multiple grade rows for
those subjects in the same term. The /student-report-card endpoint must return
exactly ONE Kiswahili row.

Run against the local test DB:
    python3 backend/test_report_card_dedupe.py
"""
import asyncio
import os
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")

# Import the endpoint function directly so we test the real logic.
sys.path.insert(0, str(ROOT_DIR))
import server  # noqa: E402


async def main():
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]
    server.db = db  # point the endpoint at our test DB

    tag = uuid.uuid4().hex[:8]
    student_id = f"TEST-STU-{tag}"
    term = "Term 3"
    year = "2026"

    # 1) Create a student
    await db.students.insert_one({
        "id": student_id,
        "name": f"TEST STUDENT {tag}",
        "class_name": f"TEST-CLASS-{tag}",
    })

    # 2) Create THREE subject records all named "Kiswahili" (different ids)
    kis_ids = [f"SUB-KIS-{tag}-{i}" for i in range(3)]
    for sid in kis_ids:
        await db.subjects.insert_one({"id": sid, "name": "Kiswahili", "code": "KIS"})
    # plus one other subject
    math_id = f"SUB-MATH-{tag}"
    await db.subjects.insert_one({"id": math_id, "name": "Mathematics", "code": "MAT"})

    # 3) Create duplicate grade rows: 3 Kiswahili rows + 1 Math row
    now = datetime.now(timezone.utc).isoformat()
    for i, sid in enumerate(kis_ids):
        await db.grades.insert_one({
            "id": f"GRD-KIS-{tag}-{i}",
            "student_id": student_id,
            "subject_id": sid,
            "term": term,
            "academic_year": year,
            "score": 70 + i,
            "recorded_at": now,
        })
    await db.grades.insert_one({
        "id": f"GRD-MATH-{tag}",
        "student_id": student_id,
        "subject_id": math_id,
        "term": term,
        "academic_year": year,
        "score": 80,
        "recorded_at": now,
    })

    # 4) Call the real endpoint
    result = await server.get_full_student_report_card(
        student_id=student_id, term=term, academic_year=year, current_user={"role": "admin"}
    )

    grades = result["grades"]
    kis_rows = [g for g in grades if (g.get("subject_name") or "").lower() == "kiswahili"]
    math_rows = [g for g in grades if (g.get("subject_name") or "").lower() == "mathematics"]

    print(f"Total grades returned: {len(grades)}")
    print(f"Kiswahili rows: {len(kis_rows)} (expected 1)")
    print(f"Mathematics rows: {len(math_rows)} (expected 1)")

    ok = len(kis_rows) == 1 and len(math_rows) == 1 and len(grades) == 2

    # Cleanup
    await db.students.delete_many({"id": student_id})
    await db.subjects.delete_many({"id": {"$in": kis_ids + [math_id]}})
    await db.grades.delete_many({"student_id": student_id})
    client.close()

    if ok:
        print("\nPASS: report card de-duplicates subjects by name correctly.")
        return 0
    print("\nFAIL: duplicate subjects still present.")
    return 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
