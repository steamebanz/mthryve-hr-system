# Architecture and security boundary

## Purpose and current state

Data Bridge is an inbound, server-mediated staging and review platform. Google Sheets are read-only source systems; MThryve remains the system of record. The standalone app lives in `data-bridge/`; its Netlify function and Blob store are independent of the existing Management System. No production database migrations or writes are included.

```text
Google Sheets → server-side fetch → durable staging → module adapter normalization
              → validation → authorized human review → authorized submission
              → durable import history
```

The final submission step is intentionally disabled. The checked-in OJT frontend reveals two RPC call shapes, but the inspected checked-in SQL files (`supabase-schema.sql`, `supabase-update-v2.sql`, and `supabase-update-v3.sql`) are legacy schema snapshots and contain no definitions for those OJT submission RPCs or their grants. Those calls and the frontend's response checks are evidence of client expectations only, not proof of deployed contracts. Data Bridge makes no OJT RPC call.

## OJT contract findings and submission gate

The current OJT frontend uses `MTDataService.rpc` after its `isHrUser` check for `management`, `hr_admin`, or `hr_intern`. `MTDataService` additionally requires an initialized active authenticated user, and `cloud.js` registers the existing shared Supabase client. Its RPC method passes the function name and arguments to that client; the repository contains no deployed function definition or RPC-specific authorization policy proving what the backend accepts.

Observed frontend expectations:

- For application statuses other than `For Start`, the UI calls `save_ojt_application({ payload })`. The payload keys are `full_name`, `email`, `phone_number`, `current_address`, `school`, `course`, `year_level`, `department_id`, `date_applied`, `target_date`, `expected_start_date`, `expected_end_date`, `required_hours`, `school_requirements`, and `status`. The UI requires applicant name, email, school, course, a selected department, and a valid UI status. Phone, address, dates, school requirements, and required hours may be null; when provided, required hours must be a non-negative number. The frontend expects `result.data` to be either one record or an array containing exactly one record, with a non-empty string `id`.
- A new or changed application with status `For Start` goes through `save_ojt_application_with_masterlist({ payload, masterlist_payload })`. The observed `masterlist_payload` keys are `application_id`, `profile_id`, `status`, `rendering_hours`, `required_hours`, `name`, `address`, `phone_number`, `email_address`, `course_taking`, `year_level`, `others`, `start_date`, `training_setup`, `requirements_link_file`, `emergency_contact_name`, `emergency_contact_relationship`, `emergency_contact_address`, `emergency_contact_phone_number`, `contact_person_name`, `contact_person_phone_number`, `contact_person_email`, `university`, and `required_documents`. The frontend checks for one returned application with a non-empty string `id`; when updating it requires that ID to equal the selected application. For a new `For Start` application it expects related Masterlist and onboarding data after refreshing, but this does not establish server transaction guarantees.
- The frontend's displayed statuses are `Pending`, `For Orientation`, `For Start`, `Active`, `Completed`, and `Withdrawn`. Data Bridge does not map a source status into a destination status: status transitions can trigger approval, Masterlist, onboarding, or account-related workflows.

Still unverified: both deployed function signatures and SQL bodies; actual parameter types and database constraints; returned row shape; function-level grants, RLS interaction, ownership checks, duplicate handling, idempotency, and transaction/rollback behavior. No local SQL definition or authoritative deployment contract was found. Consequently, the Data Bridge submission endpoint remains a fail-closed `OFFICIAL_SUBMISSION_DISABLED` response even for a valid staged record. Authorized roles are checked server-side before that response; unauthorized roles are denied. Submission retries and timeout recovery cannot be implemented or tested against an unknown RPC, so no request is dispatched and no submission can be reported as submitted or failed.

The standalone Data Bridge site does not load the Management System's `cloud.js` or `MTDataService` client. The only approved future integration path is to use the established authenticated MThryve data-service path after a deployable integration boundary and the backend contract are verified. No service-role key, direct table write, database bypass, approval, or automatic overwrite is used.

## Components

- `src/main.js` selects explicit local demo mode only when requested or when the configuration endpoint explicitly reports missing MThryve auth setup. Unexpected API/network errors are shown as unavailable; they do not silently fall back to local demo state.
- `src/live-app.js` signs in through the same-origin API and uses an opaque HttpOnly session cookie; it does not persist Supabase access or refresh tokens in browser storage. The server verifies the token with Supabase Auth and reads the active profile role for each request. Review cards show the spreadsheet, worksheet, stable source key, original row number/values, field-specific validation errors, and the latest observed source values for conflicts.
- `src/module-registry.js` lists all thirteen target modules, with Time Tracking and Footprints separate, and exposes only review-validation-ready, non-submitting adapters.
- `src/module-review-profile.js` provides the shared mapping, text normalization, correction, and mapping-validation path for every module. For non-OJT modules, candidate fields are based on names observed in existing frontend reads or writes; field types and requiredness remain unknown and are not inferred.
- `src/ojt-profile.js` provides explicit OJT field mapping, strict email/phone/date/number validation, and review-only fields. Department IDs are accepted only when present in the authenticated user’s cached department list.
- `netlify/functions/inbound.mjs` is the protected API entry point. `netlify/functions/lib/server-auth.js` exchanges credentials server-side, encrypts the short-lived Supabase access token in Blobs, issues an opaque secure cookie, and verifies active role from the profile on each request. Supabase refresh tokens are not retained. Privileged APIs allow only `management`, `hr_admin`, and `hr_intern`.
- `netlify/functions/lib/google-sheets.js` implements OAuth PKCE, one-time state, server-side token exchange/refresh/revocation, read-only Google APIs, safe spreadsheet-reference parsing, and bounded sheet ranges.
- `netlify/functions/lib/crypto-vault.js` encrypts Google refresh tokens and callback code/verifier with AES-256-GCM and associated data bound to the owner/account or OAuth state. Supabase access tokens use a separate session-bound associated-data value.
- `netlify/functions/lib/repository.js` scopes durable Blob keys to the verified MThryve owner, uses conditional writes and per-source locks, and paginates stored records.
- `netlify/functions/lib/engine.js` manages account/source configuration, versioned mappings, polling/backfill jobs, staging, validation, corrections, duplicate-key and changed-row review, missing-key reconciliation, and import history. Each staged row retains source-header and source-key information. Its submit endpoint always returns `OFFICIAL_SUBMISSION_DISABLED`.
- `netlify/functions/poll-scheduler.mjs` resumes scheduled source polling in bounded work units; job checkpoints make retries safe. The function exports the Netlify scheduled-function v2 configuration for `*/15 * * * *`.
- The scheduler also advances a persisted prefix traversal of `auth-session/` keys using the Blobs SDK's paginated listing. Each invocation examines at most 100 session records and uses strong reads and conditional tombstones before deleting expired entries. Session keys are random and immutable after creation; cleanup does not scan OAuth or user-data keys. The SDK has no conditional delete, so this protection depends on never reusing or overwriting session keys; a collision after deletion is cryptographically improbable. Failures are logged and retried in later traversals, independently of request-time expiration checks. Cleanup is eventual and depends on the scheduled function running successfully.

## Durable identity, staging, and reconciliation

- Every worksheet configuration stores its own Google account, spreadsheet, worksheet, target module, mapping version, stable-key column, and polling schedule.
- A stable source key is the preferred identity. Worksheet row numbers are not permanent identifiers. If no stable key is configured, staged rows are marked unresolved; row position is only a reconciliation hint.
- Raw source values, normalized review values, mapping version, source fingerprints, job IDs, corrections, and conflict history are staged separately from any destination record.
- A changed row does not overwrite staged values. It creates a review conflict that an authorized user may resolve by keeping the staged values or accepting the latest sheet values.
- Duplicate stable keys and duplicate email candidates are flagged for human review; email equality alone is not treated as proof of identity.
- Completed polls reconcile missing stable keys as conflicts. They never delete staged records or MThryve records.
- Jobs use idempotency records, per-source locking, bounded chunks, and durable checkpoints. Transient errors remain retryable; permanent failures are surfaced. Spreadsheet/header changes are not silently applied to an existing mapping.

## Security controls

- Supabase’s public publishable/anon key is used only server-side for authentication and profile requests. Service-role keys are rejected as auth configuration and are never exposed or used.
- Passwords are sent only to the same-origin HTTPS sign-in endpoint and are not logged or stored. The server encrypts the short-lived access token with AES-256-GCM; the browser receives an opaque `Secure`, `HttpOnly`, `SameSite=Strict` cookie, never a Supabase token. Every protected request validates the token with Supabase Auth, queries the profile with that user token, and checks active status and role. No browser-supplied user ID/role is trusted.
- Google access is read-only. OAuth tokens and secrets remain server-side; Data Bridge never returns refresh tokens or encryption keys to the browser.
- OAuth callback state is random, one-use, short-lived, owner-bound at exchange, and uses PKCE. Failed exchanges scrub the encrypted code and verifier.
- The app enforces same-origin sign-in, same-origin API access, strict spreadsheet ID/URL parsing, bounded rows/cells/request bodies, timeouts, safe error responses, and HTML escaping. The session ends when the short-lived Supabase access token expires; users sign in again rather than placing a refresh token in the browser or introducing an unverified refresh-token rotation path.
- Google accounts, source configurations, and staged data are stored in a dedicated Netlify Blobs namespace and keyed by verified MThryve user ID. No production database schema is changed.
- OAuth revocation status is surfaced; a network failure during remote revocation is reported as local-only, while local token material is removed.

## Deployment configuration

Deploy `data-bridge/` as a separate Netlify site with this directory as its base directory; do not reuse the root site's publish directory or functions. `netlify.toml` sets `publish = "."`, `functions = "netlify/functions"`, and rewrites only `/api/inbound` requests. The inbound API and scheduled worker both call `getStore('mthryve-data-bridge-inbound-v1')`; this is an isolated Netlify Blobs namespace and has no SQL/schema migration or additional Blob environment variable. Confirm the deployed site's Blobs context is available before connecting any account.

Set `APP_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `INBOUND_GOOGLE_CLIENT_ID`, `INBOUND_GOOGLE_CLIENT_SECRET`, `INBOUND_GOOGLE_REDIRECT_URI`, and `INBOUND_TOKEN_ENCRYPTION_KEY`. See [README.md](./README.md) for formats and separate-site setup steps.

Configure the Google OAuth redirect exactly as:

```text
https://<bridge-host>/.netlify/functions/inbound/oauth/callback
```

`APP_URL` is the deployed Data Bridge URL ending in `/`. Scheduled polling is configured every 15 minutes and processes at most three sources and one 25-row chunk per source per invocation; source intervals are limited to 15 minutes through 24 hours. OAuth, live API access, real Google accounts, and deployment have not been configured or tested.

## Remaining verification before official imports

1. Obtain the deployed definitions and grants for both observed OJT RPCs, then verify parameter types, return shape, authorization, ownership, duplicate handling, and idempotency in a non-production environment.
2. Verify whether the deployed user-token profile query and role checks used by this server session boundary are permitted by current RLS. Test session expiration, sign-out, and role revocation in a non-production environment.
3. Confirm each module’s deployed schema, authorization, workflow side effects, duplicate semantics, and retry behavior before replacing any review-only profile with a destination submission adapter. Candidate field lists in `src/module-review-profile.js` are not destination contracts.
4. Do not prepare or apply destination SQL migrations from the checked-in legacy snapshots alone. First obtain current deployed DDL, RLS/grants, and definitions for the relevant module workflows; then design a dedicated import ledger and module-specific transactional operations without conflicting with existing objects. A generic ledger cannot guarantee atomicity between its claim and a destination write.
5. Define production retention, audit-log access, incident response, backup/recovery, rate limits, and operational alerts before handling real personnel data.
6. Configure and test Google OAuth/Supabase/Netlify in a non-production environment. This repository’s tests use mocked API responses and do not claim live credential verification.

## One-time legacy workbook preflight

`migration/prepare_migration.py` reads the provided cleaned `.xlsx` export locally with Python’s standard library. It emits a PII-free summary by default and can create an explicit, local review manifest that preserves original row values, raw headers, row numbers, date inputs, normalization warnings, and deterministic source-record keys. The manifest never contains an import payload and marks database writes/import as disabled. When an authorized operator supplies a local identity index, reconciliation candidates use employee number, email, or event ID; names are never match keys. Duplicate source identities and ambiguous existing matches remain review items.

Each Data Bridge source records its own `headerRowNumber`. It defaults to row 1 but can be configured or corrected without creating another source. A header change is rejected while a source job is active; completed staged rows keep their original headers and values. The update clears the stable-key selection and starts a new empty mapping version, so no old mapping is silently applied to different columns. No backfill is automatically run.

The local workbook report is in [LEGACY-MIGRATION-REPORT.md](./migration/LEGACY-MIGRATION-REPORT.md). It documents workbook-level findings and candidate destinations, not verified deployed table schemas. The separate Data Bridge site still cannot perform any destination write until the live DDL/RLS/RPC contracts and the authorized migration path are verified and the user explicitly approves writes.
