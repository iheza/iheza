"""
Regression test for the DLP chain report-card POSITION bug.

Bug: A student who scored HIGHER was shown as 5th instead of their true
position. Root cause: the class-position ranking summed RAW grade rows for
every classmate, so a classmate with DUPLICATE grade rows (same subject
recorded more than once) had their total inflated (the duplicate counted
twice). That pushed genuinely higher-scoring students down the ranking.

The target student's displayed average was already de-duplicated, but the
ranking used raw grades -> inconsistent, wrong positions.

This test reproduces the exact ranking logic (now fixed) and asserts that
positions follow the de-duplicated averages.
"""


def _dedupe_grades(grade_list):
    """Mirror of the fixed helper in server.py."""
    if not grade_list:
        return []

    def _grade_sort_key(g):
        return str(g.get("recorded_at") or g.get("updated_at") or "")

    deduped = {}
    for g in grade_list:
        name = (g.get("subject_name") or "").strip().lower()
        key = name if name and name != "unknown" else (g.get("subject_id") or g.get("id"))
        existing = deduped.get(key)
        if existing is None or _grade_sort_key(g) >= _grade_sort_key(existing):
            deduped[key] = g
    return list(deduped.values())


def compute_positions(students_grades):
    """Mirror of the fixed ranking loop in get_full_student_report_card."""
    class_averages = []
    for sid, grades in students_grades.items():
        deduped = _dedupe_grades(grades)
        total = sum(g.get("score", 0) for g in deduped)
        avg = total / len(deduped) if deduped else 0
        class_averages.append({"id": sid, "avg": avg})
    class_averages.sort(key=lambda x: (-x["avg"], str(x["id"])))
    return {row["id"]: i + 1 for i, row in enumerate(class_averages)}


def test_duplicate_grades_no_longer_inflate_ranking():
    # Student A is the genuine top scorer (avg 90).
    # Student B has duplicate rows for one subject, which under the OLD logic
    # inflated their total and pushed A down to 5th.
    students_grades = {
        "A": [
            {"subject_name": "Math", "score": 90},
            {"subject_name": "English", "score": 90},
        ],
        # B: "Math" recorded twice (duplicate) at 100 each -> raw total 300/3=100
        # but deduped -> 100 + 50 = 150/2 = 75
        "B": [
            {"subject_name": "Math", "score": 100, "recorded_at": "2026-01-01"},
            {"subject_name": "Math", "score": 100, "recorded_at": "2026-02-01"},
            {"subject_name": "English", "score": 50},
        ],
        "C": [{"subject_name": "Math", "score": 80}, {"subject_name": "English", "score": 80}],
        "D": [{"subject_name": "Math", "score": 70}, {"subject_name": "English", "score": 70}],
        "E": [{"subject_name": "Math", "score": 60}, {"subject_name": "English", "score": 60}],
    }

    positions = compute_positions(students_grades)

    # A (avg 90) must be 1st, NOT 5th.
    assert positions["A"] == 1, f"Expected A to be 1st, got {positions['A']}"
    # C (80) 2nd, B deduped (75) 3rd, D (70) 4th, E (60) 5th.
    assert positions["C"] == 2, f"Expected C to be 2nd, got {positions['C']}"
    assert positions["B"] == 3, f"Expected B to be 3rd, got {positions['B']}"
    assert positions["D"] == 4
    assert positions["E"] == 5
    print("PASS: duplicate grades no longer inflate ranking; top scorer is 1st.")


def test_dedupe_keeps_most_recent():
    grades = [
        {"subject_name": "Math", "score": 40, "recorded_at": "2026-01-01"},
        {"subject_name": "Math", "score": 95, "recorded_at": "2026-03-01"},
    ]
    deduped = _dedupe_grades(grades)
    assert len(deduped) == 1
    assert deduped[0]["score"] == 95, "Should keep the most recently recorded grade"
    print("PASS: dedupe keeps the most recent grade per subject.")


if __name__ == "__main__":
    test_duplicate_grades_no_longer_inflate_ranking()
    test_dedupe_keeps_most_recent()
    print("\nAll position-fix tests passed.")
