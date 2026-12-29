# MThryve legacy migration report

## Scope and safety

The local source available in this workspace is `MThryve_Migration_Cleaned_9_Worksheets.xlsx`. It contains the nine requested worksheets, but the live spreadsheet named `MThryve_Migration_Ready_Cleaned` and its `Master List - Migration` tab were not connected or independently inspected. The local workbook has a `Master List` tab instead. No Google account, live Supabase schema connection, production database write, SQL migration, or worksheet backfill was executed.

The analysis script is [prepare_migration.py](./prepare_migration.py). It reads the XLSX export locally, reports counts and candidate destinations, preserves original row values in an optional explicitly written review manifest, and performs no database writes. “Source-complete” below means only that the worksheet row has the source fields listed in the script’s minimal preflight rule; it does not mean the row is valid for a deployed database table or authorized to import.

## Worksheet findings

| Worksheet | Rows | Source-complete | Incomplete | Duplicate-key candidates* | Recommended destination | Candidate existing tables (unverified) |
|---|---:|---:|---:|---:|---|---|
| Application Form | 28 | 28 | 0 | 0 | ATS / Recruitment | `applicants`, `ats_applications`, `recruitment_records` |
| Employee Information | 34 | 28 | 6 | 0 | Employee Information / Personnel | `personnel`, `profiles`, `profile_details` |
| OJT Application Form | 221 | 115 | 106 | 24 | OJT Applications | `ojt_applications`, `ojt_application_history` |
| OJT Information Form | 48 | 48 | 0 | 1 | OJT Personnel / Onboarding | `ojt_masterlist`, `ojt_onboarding_records`, `ojt_onboarding_submissions` |
| Intern Master | 54 | 41 | 13 | 0 | OJT Personnel / Masterlist | `ojt_masterlist` |
| Time Tracker | 343 | 320 | 23 | 0 | Attendance / Time Tracking | `attendance`, `daily_reports` |
| Requirement List | 13 | 11 | 2 | 0 | Requirements / Documents | `profile_requirements`, `ojt_onboarding_submissions`, `requirements` |
| HR Summary | 54 | 54** | 0 | 0 | Derived HR report; do not import as transactions | None |
| Master List | 30 | 19 | 11 | 1 | Personnel reconciliation; do not independently insert | `personnel` |
| **Total** | **825** | **664** | **161** | **26** |  |  |

\* Duplicate-key candidates count repeated rows after the first row for the same selected reliable identifier, not confirmed duplicate people or submissions. The 24 OJT application email repeats may be separate applications. Keep every candidate for review. The OJT Information Form repeats one email; Master List repeats one employee number. No rows were removed or merged.

\** HR Summary is a derived report; its 54 rows are not counted as importable records. Excluding that report, 610 of 771 operational-source rows meet the limited source-completeness rule. Database-valid records are **not established**.

The report marks 771 operational-source records for human review because no destination contract is verified. Among those records, 445 have no usable selected source identity key: 24 OJT applications lack email, all 54 Intern Master rows lack email, all 343 Time Tracker rows lack Event ID, all 13 Requirement List rows lack a stable identifier, and 11 Master List rows lack employee number. The remaining records still require reconciliation against existing database rows and schema/workflow review.

Additional structural observations from the local workbook:

- The 9 requested worksheets are present. None of the 7 explicitly excluded worksheet names is present, and no additional unclassified worksheets are present.
- Every local sheet’s header row is row 1. `OJT Information Form` contains duplicate case-insensitive “Phone number” headings; the Data Bridge now disambiguates those labels by column index and retains the original labels/values.
- `Time Tracker` has 343 rows, but no row has a populated `Event ID`; `Rendered Hours`, `Total Rendered`, and `Remaining Hours` appear together, so raw log events must be distinguished from computed totals before choosing an attendance representation.
- `Intern Master` has no populated email address in its 54 data rows. Names alone cannot safely reconcile it with OJT applications or employee records.
- `HR Summary` overlaps the intern roster and contains rendered/remaining hours and progress. Treat it as a comparison report, not a second source of transaction rows.
- `Master List` has only Full Name, Department, and Employee Number; use it as an employee-number cross-check. Do not insert it as a second personnel roster. The local export cannot validate the remote `Master List - Migration` header issue.
- `Requirement List` has document links but no record-level stable key or verified profile foreign key in the local data.
- The application forms contain free-text/status and repeated candidate submissions. Do not infer stage changes or merge on name.

## Supabase/application schema findings

The checked-in [MTDataService](../../mt-data-service.js) allowlist includes the candidate tables named above, along with related history/onboarding tables. Application operations go through the shared authenticated Supabase client, require an active session, and return backend authorization errors; the allowlist is not proof of deployed columns or insert permissions.

The checked-in SQL (`supabase-schema.sql`, `supabase-update-v2.sql`, `supabase-update-v3.sql`) is a set of legacy snapshots, not the current deployed DDL:

- The base snapshot defines old `profiles` and `requirements` shapes; v2 changes legacy roles/policies and adds unrelated tables; v3 adds a generic `records` table with JSON data and kind-based RLS.
- The checked-in SQL does not define the current application’s `personnel`, ATS, attendance, OJT, or onboarding table contracts. It does not establish their current columns, foreign keys, unique constraints, triggers, grants, or live RLS policies.
- The checked-in OJT frontend calls `save_ojt_application` and `save_ojt_application_with_masterlist`, but their deployed definitions/grants/transaction guarantees are not available in the repository. Data Bridge’s official submission remains fail-closed.
- There is no verified idempotent migration ledger or transactional cross-table import RPC in the checked-in contracts.

Therefore current deployed records, unique constraints, foreign keys, active RLS policies, and production RPCs could not be inspected from this workspace. This is a material schema gap, not evidence that the tables are absent in production. No schema-changing SQL was generated or run. If deployed inspection confirms there is no suitable source-idempotency mechanism, the smallest safe change to evaluate is a restricted migration ledger with a unique source-system/worksheet/source-record key and module-specific, transactional import functions that execute under reviewed authorization; do not apply that design without the actual DDL and RLS contract.

## Merge/reconciliation and import gates

The local manifest assigns a deterministic source-record key and retains source row/header/raw values. A supplied local existing-identity index can produce **candidate** matches using only employee number, email, or Event ID. Conflicting matches are ambiguous; absent or repeated identifiers remain manual review. Candidate matching never writes, merges, invents destination IDs, or overwrites existing records. No record is considered import-ready.

Data Bridge now stores a header-row number per worksheet. For an existing source with bad headers, an authorized reviewer can edit that source in place: the selected row is re-read from that exact worksheet, old staged rows are preserved, the key selection is cleared, and a new empty mapping version is created. Active jobs must finish first. This operation creates neither a duplicate source nor a new backfill. The local `Master List` has valid row-1 headings, but the remote `Master List - Migration` issue still needs a live source preview to confirm the correct header row and mapping.

Before any import:

1. Connect the exact live Google spreadsheet read-only in a non-production Data Bridge environment and inspect `Master List - Migration` headers and row counts. Reuse an existing source configuration; do not backfill again merely to fix headers.
2. Obtain current deployed DDL, table constraints, FK targets, RLS policies, grants, trigger/RPC definitions, and a safe existing-record identity index.
3. Approve an explicit destination/field mapping and reconciliation rules for each module. Keep unmatched/ambiguous/incomplete rows in a review queue. Never promote a source status that causes an approval, account, onboarding, or other workflow side effect without explicit policy.
4. Implement and test import adapters using the authenticated MThryve path/`MTDataService` and reviewed module-specific transactional APIs. Do not use a service-role key or direct RLS bypass. Confirm retry idempotency and audit behavior in non-production.
5. Review the dry-run duplicate, incomplete, unmatched, and conflict report. Obtain explicit user approval for database writes and the final approved migration run.
6. Verify through authorized website roles that rows appear in ATS, Personnel, OJT, Attendance, and Requirements. Reconcile rendered-hour totals, and test that ordinary new/updated operations still go through Supabase.

## Prepared tooling and validation

- `prepare_migration.py`: local XLSX reader, worksheet-specific header-row support, original-value preservation, conservative date normalization with warnings, required-field counts, duplicate-identifier review, deterministic keys, optional identifier-only reconciliation, and PII-free default report.
- `test_prepare_migration.py`: synthetic workbook tests for row preservation, duplicate headings, idempotent source keys, exact-key reconciliation, and header-row selection.
- Data Bridge: per-source header-row creation and in-place correction; staged records remain unchanged and remapping is explicit.
- No SQL migrations or production import adapters were prepared because the deployed schema and safe authorization contract are unavailable.

Validation performed: Python migration unit tests pass (3 tests); Data Bridge Node test suite passes (44 tests). The XLSX preflight ran against the provided local file and returned 9 worksheets / 825 data rows without printing row contents. No live Google/Supabase or website-role verification was possible.

## Remaining manual actions

- Provide authorized read-only access to the actual live spreadsheet and a non-production/current schema inspection path.
- Confirm the `Master List - Migration` tab and its intended header row from a live preview.
- Review the 771 operational data-bearing rows and the 26 duplicate-key candidates, including the 445 rows without a selected reliable identity.
- Resolve table/column/FK/RLS/RPC contracts and any minimum safe schema changes.
- Approve import rules and a production write window after non-production verification. No writes have been requested or executed.
