# Google Sheets one-way integration

This integration is not configured by the repository. No Google account, credentials,
spreadsheet or Netlify environment has been set up by this change.

## Google Cloud

1. In a Google Cloud project, enable the Google Sheets API and configure its OAuth
   consent screen. Set publishing status and test users as required by Google.
   Google verification or organization approval may be required before production.
   Testing-mode refresh tokens can expire after seven days; reconnect if needed.
2. Create an OAuth 2.0 **web application** client. Register the exact redirect URI
   `https://YOUR-SITE/.netlify/functions/sheets` (and a separate localhost URI for
   local development). The configured `GOOGLE_OAUTH_REDIRECT_URI` must match.
3. The requested scope is `https://www.googleapis.com/auth/spreadsheets`. It grants
   broad access to spreadsheets available to the Google account, not just the
   selected destination. Review Google's consent-screen and scope requirements.
4. Each authorized Management, HR Admin or HR Intern user connects their own
   Google account. Give that Google account edit access to the destination
   spreadsheet before synchronizing.

   The deployed Supabase schema and RLS must already support the report sources
   used by the application, and `profiles` must expose the signed-in user's
   `id`, `role`, and `status` (`active`) to that user. No database changes are
   included in this integration. Verify the deployed schema and RLS before enabling
   the feature; insufficient access or incompatible columns causes an error.

## Netlify configuration

Set these as **server-side Netlify environment variables**, available to Functions:

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Existing Supabase project HTTPS URL |
| `SUPABASE_ANON_KEY` | Existing publishable/anon key, never a service-role key |
| `GOOGLE_CLIENT_ID` | OAuth web client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth web client secret |
| `GOOGLE_OAUTH_REDIRECT_URI` | Exact registered callback URL |
| `APP_URL` | Site origin with trailing `/`, for example `https://YOUR-SITE/` |
| `SHEETS_ENCRYPTION_KEY` | Canonical base64 encoding of 32 random bytes |

Generate the encryption key securely outside source control, for example with
`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
Store it as a secret; do not paste it into source files, browser configuration,
logs, or support requests. Changing it makes existing encrypted connections
unreadable; affected users must remove their saved connection and reconnect.
Keep the key stable across deployments and instances. Use a separate key,
OAuth client and Netlify site for each environment.

Netlify Blobs must be enabled and available to the Function. The site-wide
`mthryve-sheets` store holds encrypted refresh tokens, short-lived OAuth state,
worksheet ownership, locks and last-sync timestamps. Expired authorization
states are unusable but Blobs has no automatic TTL; encrypted uncompleted
authorization entries may remain in the store until an administrator removes
them through Netlify's storage management. No report rows are stored in Blobs.
Regular Functions must complete within the five-minute operation lease; use the
normal request/response Function, not a background Function. The endpoint is a
Netlify Functions v2 module (`netlify/functions/sheets.mjs`); it must not be
converted back to the legacy `exports.handler` form, because that form's
`connectLambda()` Blobs context lacks the `uncachedEdgeURL` needed for the
strongly consistent reads that locks and OAuth state rely on.

Use Node.js 18 or newer. Install the declared dependencies with `npm ci`; Netlify's build must install
them to bundle the Function. The site publishes the repository root, so avoid
placing secret files anywhere in the publish directory. The redirect rules deny
public requests for function source and `node_modules`, but do not protect
arbitrary files in the published root.

## Use and verify

1. Deploy with the settings above. Sign in with an active authorized MThryve
   profile, open Reports, and choose Google Sheets. Connect and complete Google
   consent in the same browser session. Connection status is verified with Google.
2. Enter the spreadsheet ID (the portion between `/d/` and `/edit` in its URL),
   choose a category, and select Sync. Status refresh displays the last successful
   sync for the entered spreadsheet and category. Report UI filters do not apply:
   sync exports the entire selected report visible under the user's RLS. After
   changing the spreadsheet ID, refresh connection status to load its timestamps.
3. Each category owns a worksheet named `MThryve - CATEGORY`. The integration
   creates and remembers it; an existing unmanaged sheet with that name is never
   taken over. Each sync atomically clears and replaces cell values in that sheet,
   including stale rows, without changing other sheets. Do not put unrelated
   content in a managed sheet. If it is renamed or deleted, restore it; if
   creation succeeded but ownership could not be recorded, rename the orphan
   tab before retrying. Google edit permissions and RLS still apply.
4. Disconnect revokes the Google grant before removing the encrypted token.
   If revocation fails, revoke access in the Google account's third-party access
   settings, then use **Remove saved connection**. That action removes the
   stored token but does not itself revoke Google access.
5. Test revoked Google authorization, denied spreadsheet access, denied RLS
   reads, repeated sync after reducing source rows, and a second unrelated tab.
   Verify each category's timestamp independently. No data is imported from
   Sheets and no MThryve records are modified by synchronization.

For local development, use Netlify Dev with an authenticated Netlify site and
Blobs access, set the same server variables in the terminal or Netlify environment,
and register `http://localhost:8888/.netlify/functions/sheets` with Google.
Set `APP_URL` to `http://localhost:8888/` and use the exact same host and port
in the browser. Do not use the simple static HTTP server for Function tests.
The automated tests use mocks only: `node --test tests\sheets-integration.test.js tests\reports-foundation.test.js`.

The authorized Google account and anyone with access to the destination can see
the exported report data. Internal IDs are omitted from the export; report text
is written as literal text rather than formulas. The application cannot control
subsequent sharing or edits made directly in Google Sheets.
