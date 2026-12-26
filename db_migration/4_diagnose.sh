#!/usr/bin/env bash
# =============================================================================
# STEP 4: DIAGNOSE why data looks incomplete in the NEW account
# =============================================================================
# Run this in the NEW account if the chain landing page is missing or the
# financial report looks different from the old account.
#
# It answers the key question: "Is the app reading the SAME database I
# restored into?"
#
# Usage:
#   ./4_diagnose.sh
# =============================================================================
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/../backend/.env"

echo "=============================================="
echo " IHEZA migration diagnostic"
echo "=============================================="
echo ""

# ---- 1. What DB is the APP configured to use? -------------------------------
echo "[1] App configuration (backend/.env):"
if [[ -f "${ENV_FILE}" ]]; then
  grep -E "^\s*(MONGO_URL|DB_NAME)\s*=" "${ENV_FILE}" \
    | sed -E 's#(mongodb(\+srv)?://[^:]+:)[^@]+@#\1***@#' || true
else
  echo "    (no backend/.env found at ${ENV_FILE})"
fi
echo ""

# ---- 2. What DBs exist on the server? ---------------------------------------
echo "[2] Databases visible on the MongoDB server:"
if [[ -f "${ENV_FILE}" ]]; then
  MONGO_URL="$(grep -E '^\s*MONGO_URL\s*=' "${ENV_FILE}" | head -1 | sed -E 's/^\s*MONGO_URL\s*=\s*"?([^"]*)"?\s*$/\1/')"
  DB_NAME="$(grep -E '^\s*DB_NAME\s*=' "${ENV_FILE}" | head -1 | sed -E 's/^\s*DB_NAME\s*=\s*"?([^"]*)"?\s*$/\1/')"
  echo "    App MONGO_URL = ${MONGO_URL//:*@/:***@}"
  echo "    App DB_NAME   = ${DB_NAME}"
  echo ""
  echo "    Collections in the app's DB (${DB_NAME}):"
  mongosh "${MONGO_URL}/${DB_NAME}" --quiet --eval '
    const names = db.getCollectionNames().sort();
    if (names.length === 0) {
      print("      (EMPTY - the app DB has no collections!)");
    } else {
      names.forEach(c => print("      " + c + ": " + db.getCollection(c).countDocuments()));
    }
  ' 2>&1 | sed 's/^/    /'
  echo ""
  echo "    All databases on the server:"
  mongosh "${MONGO_URL}" --quiet --eval '
    db.adminCommand({ listDatabases: 1 }).databases.forEach(d => print("      " + d.name));
  ' 2>&1 | sed 's/^/    /'
else
  echo "    (cannot read backend/.env)"
fi
echo ""

# ---- 3. Verdict -------------------------------------------------------------
echo "=============================================="
echo " HOW TO READ THIS"
echo "=============================================="
cat <<'EOF'
- If the app's DB (DB_NAME) shows 0 collections or is missing `chains`,
  the restore did NOT land in the DB the app reads. Fix:
    1. Note the exact DB_NAME above.
    2. Re-run:  NEW_DB_NAME="<that DB_NAME>" ./2_restore_database.sh
    3. Republish the app.

- If the app's DB HAS chains: 7 but the landing page still shows nothing,
  the app is caching or the frontend build is stale. Fix:
    1. Hard-refresh the browser (Ctrl+Shift+R).
    2. Republish the app so the frontend rebuilds.

- If there are TWO databases (e.g. `iheza_db` AND a managed name), the
  restore went to the wrong one. Restore into the one the app uses.

- Financial report differences are almost always caused by the app reading
  a different DB (so it sees different students/student_fees/payments).
  Once the DB matches, the report will match.
EOF
