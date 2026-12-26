#!/usr/bin/env bash
# =============================================================================
# STEP 0: DUMP the REAL PRODUCTION database (Atlas)
# =============================================================================
# The real data lives in the Emergent-managed production Atlas cluster, NOT in
# the local sandbox MongoDB. This script dumps it.
#
# PREREQUISITE: the machine running this must have its egress IP allowlisted in
# MongoDB Atlas -> Network Access. Otherwise you get:
#   "Server selection timed out ... ensure your Network Access List allows
#    connections from your IP."
#
# Usage:
#   ./0_dump_production.sh
# =============================================================================
set -euo pipefail

# ---- Production connection (from PRODUCTION_CLEANUP_SCRIPT.js) --------------
PROD_MONGO_URL="${PROD_MONGO_URL:-mongodb+srv://build-app-now-34:d73em5klqs2c73c1psf0@customer-apps.hfcqut.mongodb.net/?appName=build-app-now-34&maxPoolSize=5&retryWrites=true&timeoutMS=10000&w=majority}"
PROD_DB_NAME="${PROD_DB_NAME:-build-app-now-34-test_database}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DUMP_DIR="${SCRIPT_DIR}/dump"
ARCHIVE="${DUMP_DIR}/${PROD_DB_NAME}.archive.gz"
JSON_DIR="${DUMP_DIR}/json"

echo "=============================================="
echo " Dumping PRODUCTION database"
echo "   Cluster : customer-apps.hfcqut.mongodb.net"
echo "   DB_NAME : ${PROD_DB_NAME}"
echo "   Output  : ${DUMP_DIR}"
echo "=============================================="

# ---- 0. Connectivity check --------------------------------------------------
echo ""
echo "[0/4] Checking connectivity (10s)..."
if ! timeout 20 mongosh "${PROD_MONGO_URL}" --quiet --eval 'db.adminCommand({ping:1})' >/dev/null 2>&1; then
  echo ""
  echo "ERROR: Cannot reach the production Atlas cluster." >&2
  echo "This is almost always an IP allowlist problem." >&2
  echo "  - Your egress IP: $(curl -s --max-time 10 https://api.ipify.org || echo 'unknown')" >&2
  echo "  - Add it in Atlas -> Network Access -> Add IP Address." >&2
  echo "  - Also add Emergent's egress IPs from app.emergent.sh/ip-addresses." >&2
  exit 1
fi
echo "      Connected OK."

mkdir -p "${DUMP_DIR}" "${JSON_DIR}"

# ---- 1. Full BSON dump (directory form) -------------------------------------
echo ""
echo "[1/4] Creating BSON dump (directory form)..."
mongodump --uri="${PROD_MONGO_URL}" --db="${PROD_DB_NAME}" --out="${DUMP_DIR}"

# ---- 2. Compressed single-file archive (best for transfer) ------------------
echo ""
echo "[2/4] Creating compressed archive..."
mongodump --uri="${PROD_MONGO_URL}" --db="${PROD_DB_NAME}" --archive="${ARCHIVE}" --gzip

# ---- 3. Per-collection JSON export ------------------------------------------
echo ""
echo "[3/4] Exporting each collection to JSON..."
COLLECTIONS=$(mongosh "${PROD_MONGO_URL}" --quiet --eval "db.getSiblingDB('${PROD_DB_NAME}').getCollectionNames().join('\n')")
for coll in ${COLLECTIONS}; do
  echo "   - ${coll}"
  mongoexport --uri="${PROD_MONGO_URL}" --db="${PROD_DB_NAME}" --collection="${coll}" \
    --jsonArray --out="${JSON_DIR}/${coll}.json" >/dev/null 2>&1 || \
    echo "     (skipped ${coll}: export failed)"
done

# ---- 4. Verify --------------------------------------------------------------
echo ""
echo "[4/4] Verifying dump counts..."
mongosh "${PROD_MONGO_URL}" --quiet --eval "
  const d = db.getSiblingDB('${PROD_DB_NAME}');
  const names = d.getCollectionNames().sort();
  print('Collections: ' + names.length);
  names.forEach(c => print('  ' + c + ': ' + d.getCollection(c).countDocuments()));
"

echo ""
echo "=============================================="
echo " Production dump complete!"
echo "   Archive : ${ARCHIVE}"
echo "   BSON dir: ${DUMP_DIR}/${PROD_DB_NAME}"
echo "   JSON dir: ${JSON_DIR}"
echo "=============================================="
echo ""
echo "Next: repackage the bundle with this archive:"
echo "   ./5_package_bundle.sh"
