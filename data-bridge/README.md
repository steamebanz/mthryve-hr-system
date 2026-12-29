# MThryve Data Bridge

Standalone inbound migration and integration platform. Google Sheets are read-only sources; MThryve remains the system of record. The project is isolated under `data-bridge/` and does not change the Management System application or its production database.

## Local demo and tests

Requirements: Node.js 18+ and Python 3.

From this directory:

```powershell
npm test
python -m http.server 4173 --bind 127.0.0.1
```

Open `http://127.0.0.1:4173/?demo=1`. Demo mode uses synthetic rows and browser-local state only. It does not connect to Google, MThryve, or a database.

## Legacy migration preflight

The local cleaned workbook can be analyzed without installing Python packages or sending source values to a server:

```powershell
python migration\prepare_migration.py --input ..\MThryve_Migration_Cleaned_9_Worksheets.xlsx
python -m unittest discover -s migration -p "test_*.py" -v
```

The default report contains worksheet names, header labels, counts, and candidate destination modules/tables; it does not print row data. To retain original rows for an authorized human review, explicitly add `--manifest <private-local-path>`. The manifest contains personal data and is review-only: it sets every destination payload to null and cannot write to Supabase. An optional `--existing-index <private-local-json>` performs exact employee-number/email/event-ID candidate matching; it never matches on names alone.

Data Bridge source configurations now accept a worksheet-specific header row. The row number is saved with each source and used by preview, mapping, polling, and backfill. Updating an existing source’s header row refreshes its header snapshot and creates a fresh empty mapping version in place; it clears the stable-key selection, keeps already-staged rows unchanged, and does not create a source or start another backfill. Repeated/blank header labels are disambiguated with their column positions while original header text is retained.

This tooling does not enable a database import. See [the legacy migration report and execution gates](./migration/LEGACY-MIGRATION-REPORT.md) before configuring sources or requesting writes.

If the inbound API is deployed but its required auth credentials are missing, the application explicitly selects the demo. If the API cannot be reached or returns an unexpected error, it shows an unavailable state rather than silently replacing server data with demo data.

## Standalone Netlify deployment

Prepare a separate Netlify site from this repository; do not modify the existing Management System site or repository-root Netlify configuration:

1. Set the Netlify site's base directory to `data-bridge/`.
2. Keep the included `netlify.toml` settings: publish directory `.`, functions directory `netlify/functions`, and rewrites limited to `/api/inbound` and `/api/inbound/*`. There is no build step; Node.js 18 or newer is required for the functions.
3. Configure the environment variables below for the deploy context. Never add a service-role key or browser-visible Google secret.
4. Ensure the deployed site's Netlify Blobs context is available. Both functions use `getStore('mthryve-data-bridge-inbound-v1')`; Netlify Blobs uses this stable namespace and requires no SQL migration or separate bucket/key environment variable.
5. Register the exact Google redirect URI below only when credentials and Google authorization are intentionally configured. No real Google account has been connected and this project has not been deployed.

The scheduled function exports Netlify Functions v2 schedule metadata for `*/15 * * * *`. It attempts at most three sources and one 25-row chunk per source per run. Per-source schedules range from 15 minutes to 24 hours. Each run also advances a bounded scan of authentication-session Blobs, examining at most 100 records; expired sessions are removed without touching Google credentials or active sessions. A persisted prefix traversal avoids first-page starvation, so cleanup can take multiple runs. Failures are logged without session details and retried on a later scan; expiration is still enforced on every request.

Configure these site environment variables:

| Variable | Purpose |
| --- | --- |
| `APP_URL` | Full HTTPS Data Bridge URL ending in `/`, for example `https://bridge.example.com/`. Local development may use `http://localhost:<port>/`. State-changing API requests require an `Origin` matching this configured origin. |
| `SUPABASE_URL` | HTTPS URL of the MThryve Supabase project. |
| `SUPABASE_ANON_KEY` | Supabase publishable key (`sb_publishable_…`) or legacy JWT whose role is `anon`. Never use a service-role key. |
| `INBOUND_GOOGLE_CLIENT_ID` | Google OAuth web-client ID. |
| `INBOUND_GOOGLE_CLIENT_SECRET` | Google OAuth web-client secret; server-side only. |
| `INBOUND_GOOGLE_REDIRECT_URI` | `https://<bridge-host>/.netlify/functions/inbound/oauth/callback`. The origin must match `APP_URL`. |
| `INBOUND_TOKEN_ENCRYPTION_KEY` | Canonical base64 encoding of 32 cryptographically random bytes. Server-side only. |

Generate a new encryption key locally and save it directly in Netlify’s secret settings:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Enable the Google Sheets API and Drive API in the Google Cloud project, configure the OAuth consent screen, and register the exact redirect URI above. The app requests read-only spreadsheet and Drive-metadata scopes plus verified account email. Refresh tokens and OAuth callback secrets are encrypted with AES-256-GCM before storage; they are never returned to the browser. Restrict the OAuth client and environment secrets to the Data Bridge site.

The deployment uses a dedicated Blobs namespace; the scheduler and inbound API use the same name. OAuth, live API access, polling, and deployment have not been tested with real credentials.

## Current capabilities and safety boundaries

- Responsive overview, source management, module mapping, review/correction, job history, and settings screens.
- Multiple Google accounts and independent spreadsheet/worksheet source configurations.
- Read-only server-side Google Sheets access, OAuth PKCE and one-use state, encrypted token storage, reconnect/disconnect handling, bounded fetches, durable staging, chunk checkpoints, retry-safe job IDs, and scheduled polling.
- Server-side authentication checks the Supabase session and active profile on every protected API request. Only `management`, `hr_admin`, and `hr_intern` profiles are permitted. Browser-provided roles and user IDs are ignored.
- Sign-in is exchanged server-side. The browser receives only a `Secure`, `HttpOnly`, `SameSite=Strict` opaque cookie; the short-lived Supabase access token is encrypted in Netlify Blobs, and the refresh token is discarded. The cookie expires with the access token; sign in again when it expires. Legacy browser-stored tokens are cleared during initialization.
- The review page shows spreadsheet, worksheet, stable source key, original row number/values, source-header snapshot, field-specific validation errors, and latest observed values for changed-row conflicts. Corrections stay in Data Bridge; they never edit the Google Sheet.
- The checked-in OJT frontend calls `save_ojt_application({ payload })`, or uses `save_ojt_application_with_masterlist({ payload, masterlist_payload })` when status is `For Start`. The client-observed fields and return expectations are documented in [ARCHITECTURE.md](./ARCHITECTURE.md). These are not verified deployed RPC contracts: no SQL function definitions, grants, or authoritative return schema are present in this repository. Official submission remains disabled and the API refuses submission without dispatching an RPC.
- Submitted/failed destination-import states cannot occur while that gate is closed. Fetch and reconciliation jobs have their own completed/failed states. Duplicate source keys, possible duplicate emails, incomplete rows, unresolved identity, and changed/missing source rows are separately identified for review.
- All thirteen requested destinations have review-only mapping and normalization profiles, with Time Tracking and Footprints registered separately. OJT Information retains its explicit field validation; the other profiles use frontend-observed candidate field names and preserve values as text because destination types and requiredness are unverified. None enables official submission.
- The candidate field profiles are not database schemas or import payloads. They support staging, source identity/duplicate checks, review, and correction only. Existing frontend selections and forms can reveal candidate field names but do not prove deployed columns, authorization, workflow side effects, or safe retry behavior.
- No migration, schema change, Supabase write, production import, automatic approval, or overwrite is performed.

Read [ARCHITECTURE.md](./ARCHITECTURE.md) before configuring a deployment or extending an adapter.
