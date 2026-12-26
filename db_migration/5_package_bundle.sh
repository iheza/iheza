#!/usr/bin/env bash
# =============================================================================
# STEP 5: PACKAGE the migration bundle from the PRODUCTION dump
# =============================================================================
# Run this after 0_dump_production.sh succeeds. It builds
# db_migration_bundle.tar.gz containing the production archive + all scripts.
#
# Usage:
#   ./5_package_bundle.sh
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${SCRIPT_DIR}"

PROD_DB_NAME="${PROD_DB_NAME:-build-app-now-34-test_database}"
ARCHIVE="dump/${PROD_DB_NAME}.archive.gz"

if [[ ! -f "${ARCHIVE}" ]]; then
  echo "ERROR: ${ARCHIVE} not found. Run ./0_dump_production.sh first." >&2
  exit 1
fi

echo "Packaging bundle with production archive: ${ARCHIVE}"
rm -f db_migration_bundle.tar.gz
tar -czf db_migration_bundle.tar.gz \
  0_dump_production.sh \
  1_dump_database.sh \
  2_restore_database.sh \
  3_import_json_collections.sh \
  4_diagnose.sh \
  5_package_bundle.sh \
  README.md \
  NEW_ACCOUNT_CHECKLIST.md \
  MESSAGE_TO_NEW_ACCOUNT_AGENT.md \
  "${ARCHIVE}"

echo ""
echo "=== Bundle contents ==="
tar -tzf db_migration_bundle.tar.gz
echo ""
echo "=== Bundle size ==="
du -h db_migration_bundle.tar.gz
echo ""
echo "=== SHA256 ==="
sha256sum db_migration_bundle.tar.gz
echo ""
echo "Update the SHA256 in MESSAGE_TO_NEW_ACCOUNT_AGENT.md if it changed."
