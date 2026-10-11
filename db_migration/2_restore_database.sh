#!/usr/bin/env bash
# =============================================================================
# STEP 2: RESTORE the dump into the NEW account's database  (v2 - robust)
# =============================================================================
# Run this AFTER the new account's app is deployed and you have its MongoDB
# connection string (either the managed DB or your own Atlas cluster).
#
# Usage:
#   NEW_MONGO_URL="mongodb+srv://user:pass@cluster.mongodb.net" \
#   NEW_DB_NAME="iheza_db" \
#   ./2_restore_database.sh
#
# IMPORTANT: NEW_DB_NAME MUST be exactly the same value the app uses for
# DB_NAME in Manage Publishes -> Secrets -> System keys. If they differ, the
# app will read an empty database and you will see "missing chains" and a
# wrong/empty financial report.
# =============================================================================
set -euo pipefail

# ---- Configuration (NEW account) --------------------------------------------
NEW_MONGO_URL="${NEW_MONGO_URL:-mongodb://localhost:27017}"
NEW_DB_NAME="${NEW_DB_NAME:-iheza_db}"

# Source dump produced by 0_dump_production.sh (real production data) or
# 1_dump_database.sh (local sandbox data).
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DUMP_DIR="${SCRIPT_DIR}/dump"
# Default to the REAL production DB name; override with OLD_DB_NAME if needed.
OLD_DB_NAME="${OLD_DB_NAME:-build-app-now-34-test_database}"
ARCHIVE="${DUMP_DIR}/${OLD_DB_NAME}.archive.gz"
BSON_DIR="${DUMP_DIR}/${OLD_DB_NAME}"

# Fall back to the local sandbox dump name if the production archive is absent.
if [[ ! -f "${ARCHIVE}" && ! -d "${BSON_DIR}" && -f "${DUMP_DIR}/test_database.archive.gz" ]]; then
  echo "NOTE: production archive not found; falling back to local test_database dump."
  OLD_DB_NAME="test_database"
  ARCHIVE="${DUMP_DIR}/${OLD_DB_NAME}.archive.gz"
  BSON_DIR="${DUMP_DIR}/${OLD_DB_NAME}"
fi

echo "=============================================="
echo " Restoring database into NEW account"
echo "   NEW_MONGO_URL : ${NEW_MONGO_URL}"
echo "   NEW_DB_NAME   : ${NEW_DB_NAME}"
echo "   Source        : ${ARCHIVE}"
echo "=============================================="

if [[ ! -f "${ARCHIVE}" && ! -d "${BSON_DIR}" ]]; then
  echo "ERROR: No dump found. Run 1_dump_database.sh first." >&2
  exit 1
fi

# ---- Restore ----------------------------------------------------------------
if [[ -f "${ARCHIVE}" ]]; then
  echo ""
  echo "[1/2] Restoring from compressed archive..."
  # --nsFrom/--nsTo renames the old DB name to the new DB name during restore.
  # --drop clears existing collections first so we get an exact copy.
  mongorestore --uri="${NEW_MONGO_URL}" \
    --archive="${ARCHIVE}" --gzip \
    --nsFrom="${OLD_DB_NAME}.*" --nsTo="${NEW_DB_NAME}.*" \
    --drop --numInsertionWorkersPerCollection=4
else
  echo ""
  echo "[1/2] Restoring from BSON directory..."
  mongorestore --uri="${NEW_MONGO_URL}" \
    --nsFrom="${OLD_DB_NAME}.*" --nsTo="${NEW_DB_NAME}.*" \
    --drop --numInsertionWorkersPerCollection=4 "${BSON_DIR}"
fi

# ---- Verify -----------------------------------------------------------------
echo ""
echo "[2/2] Verifying restored collections..."
# Expected counts from the REAL production DB (build-app-now-34-test_database),
# captured from the Atlas viewer. These are a snapshot; live data may grow.
mongosh "${NEW_MONGO_URL}/${NEW_DB_NAME}" --quiet --eval '
const expected = {
  admissions: 4, almanac_events: 69, announcements: 8, attendance: 31413,
  bin: 72, chains: 2, classes: 17, documents: 253, ebooks: 8,
  examination_reports: 4, expenses: 3, fee_reminders: 144,
  fee_structures: 4, grades: 2868, payments: 788, push_subscriptions: 508,
  qr_codes: 3, report_cards: 289, school_settings: 1, special_fees: 2,
  staff_tasks: 10, student_fees: 320, student_special_details: 1,
  student_task_completions: 6826, student_tasks: 384, students: 313,
  subjects: 28, timetables: 1, users: 28
};
let ok = true;
Object.keys(expected).sort().forEach(c => {
  const got = db.getCollection(c).countDocuments();
  const exp = expected[c];
  const mark = got === exp ? "OK " : "DIFF";
  if (got !== exp) ok = false;
  print(mark + "  " + c + ": " + got + " (expected " + exp + ")");
});
print("");
print(ok ? "ALL COLLECTIONS MATCH (exact snapshot)" : "Counts differ from the snapshot (live data may have changed since the dump)");
'


echo ""
echo "=============================================="
echo " Restore complete!"
echo "=============================================="
echo ""
echo "IMPORTANT: Make sure the new account's app uses these EXACT values:"
echo "   MONGO_URL = ${NEW_MONGO_URL}"
echo "   DB_NAME   = ${NEW_DB_NAME}"
echo "Set them in Manage Publishes -> Secrets -> System keys, then republish."
echo ""
echo "If chains are still missing after republish, run ./4_diagnose.sh to"
echo "confirm the app is reading the same DB you just restored into."
