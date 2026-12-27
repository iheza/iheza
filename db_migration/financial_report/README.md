# Financial Report — Live Data Snapshot (source account)

Captured from the **live** app (`http://localhost:8001/api/financial-report-students`)
on 2026-12-27, logged in as `IHEZA/DIRECTOR/0001/2020`.

These files are the **expected** numbers. If the new account's Financial Report
tab shows different numbers, the new account is reading a different database
(or a partial restore) — see "How to fix" below.

## Files

| File | What it is |
|------|------------|
| `financial_report_all.json` | All chains, no year filter (the default view) |
| `financial_report_DLP.json` | DLP chain only |
| `financial_report_DUP.json` | DUP chain only |
| `financial_report_2026.json` | Year filter = 2026 |

Each file has the shape `{ "summary": {...}, "students": [...], "pagination": {...} }`.

## Expected summary — ALL chains (default view)

```json
{
  "total_students": 212,
  "total_expected": 309932500,
  "total_collected": 125966282,
  "outstanding_balance": 185020612,
  "total_overpaid": 1054394,
  "collection_rate": 40.64,
  "paid_count": 34,
  "partial_count": 97,
  "unpaid_count": 81,
  "graduated_count": 1,
  "left_count": 2
}
```

## Expected summary — per chain

**DLP**
```json
{"total_students":113,"total_expected":135600000,"total_collected":56213260,
 "outstanding_balance":80441134,"total_overpaid":1054394,"collection_rate":41.46,
 "paid_count":23,"partial_count":35,"unpaid_count":55,"graduated_count":1,"left_count":2}
```

**DUP**
```json
{"total_students":99,"total_expected":174332500,"total_collected":69753022,
 "outstanding_balance":104579478,"total_overpaid":0,"collection_rate":40.01,
 "paid_count":11,"partial_count":62,"unpaid_count":26,"graduated_count":0,"left_count":0}
```

## Expected summary — year 2026

```json
{"total_students":212,"total_expected":308357500,"total_collected":125966282,
 "outstanding_balance":183445612,"total_overpaid":1054394,"collection_rate":40.85,
 "paid_count":34,"partial_count":97,"unpaid_count":80,"graduated_count":1,"left_count":2}
```

## Source DB facts (for comparison)

- `students`: 215 total — DLP 116, DUP 99
- `payments`: 256 docs, all `academic_year` = 2026, sum = 128,611,837
- `student_fees`: 218 docs, `fee_year` = null, sum = 318,382,500
- `fee_structures`: 2, `special_fees`: 2, `expenses`: 2

## How to fix the new account

The Financial Report is computed **live from MongoDB** — there is no cached
report to copy. So the fix is to make the new account's DB match the source DB:

1. On the new account, run the diagnostic to see which DB the app reads:
   ```bash
   cd /app/db_migration && ./4_diagnose.sh
   ```
2. Re-run the restore against the **exact** `MONGO_URL` / `DB_NAME` the app uses:
   ```bash
   NEW_MONGO_URL="<app MONGO_URL>" NEW_DB_NAME="<app DB_NAME>" ./2_restore_database.sh
   ```
3. Republish the app, then hard-refresh the browser (Ctrl+Shift+R).
4. Compare the summary cards against the numbers above.

If the counts match but the money totals don't, the likely cause is a partial
restore of `payments` / `student_fees` — re-run the restore (it uses `--drop`,
so collections are replaced, not merged).

## How to re-capture this snapshot (on the source account)

```bash
TOKEN=$(curl -s -X POST http://localhost:8001/api/auth \
  -H "Content-Type: application/json" \
  -d '{"accessCode":"IHEZA/DIRECTOR/0001/2020","password":"IHEZA00000","portal":"director"}' \
  | jq -r '.sessionToken')

curl -s "http://localhost:8001/api/financial-report-students?page_size=1000" \
  -H "Authorization: Bearer $TOKEN" -o financial_report_all.json
```
