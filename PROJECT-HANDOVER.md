# M-Thryve Frontend Handover

## Implemented

- `mt-unified-ui.css` centralizes the forest-green presentation and responsive header/sidebar layout. The legacy theme picker is hidden and the deep-forest pack is loaded for the unified appearance; red remains reserved for error and rejected states.
- The mobile header opens one sidebar drawer. Its backdrop, navigation selection and Escape close the drawer; the closed drawer is removed from keyboard navigation. At narrow widths the search and clock are hidden to keep the breadcrumb readable.
- Preserved the existing ThryveOne logo, green palette, sidebar style, Command Center header, and shared layout.
- Removed Live Operations, Creatives, and Ecommerce from the sidebar markup. The frontend navigation layer also removes dynamically created Chat / Messenger / MyKatalk links without deleting the legacy page content or shared assets.
- Added Profile and History navigation for all users, plus Team Overview, COC Reports, COE Reports, and Manpower Reports for management roles.
- Extended the existing profile view with Personal Information, Contracts, Assigned Projects, and Merits and Demerits sections. Unavailable records use empty states; no personnel details were invented.
- Replaced the Request Hub's visible submission experience with category-specific forms for all eight required request types, required-field indicators, browser validation, leave-date validation, and success/error feedback.
- Added local request history with request IDs, category and status filters, search, submission dates, and expandable details.
- Added management views. COC/COE report pages use explicit empty states. Manpower Reports summarize submitted demo requisitions, show department and position breakdowns, and support local allocation counts. Legacy Team Overview dashboard layers still display sample metrics.
- Added a compact icon navigation layout below 640px with accessible titles/labels; report tables remain horizontally scrollable on narrow screens.

## Simulated behavior and data

- Request submissions use `localStorage` key `mt_frontend_requests_v1`. They remain in the current browser and are not sent to a service.
- `Pending` is only a local preview status. Allocation changes are also stored locally and do not update a company system.
- Certificate report pages show no certificate records. The Team Overview includes legacy sample dashboard metrics and is not connected to personnel data.
- Management page visibility is a frontend presentation rule, not an authorization boundary.

## Authentication, roles and Profile (this revision)

- `mt-auth.js` exposes `window.MTAuth` (`signIn`, `signOut`, `getSession`, `getUser`, `canAccess`, `useProvider`). Only `DemoAuthProvider` exists; a Supabase provider must implement `signIn`, `restore` and `signOut` (see the comments in the file) and be registered with `MTAuth.useProvider`.
- `mt-access-control.js` (loaded last) wires the login form, session restore/logout, the `switchTab` route guard and hash router, sidebar pruning, the header user info and the Profile page, and removes leftover chat/Back-button elements.
- Demo sessions use `sessionStorage` (8h). The user is rebuilt from the provider by id, so editing storage cannot change the role.
- On login/account switch, the History view and request badge are refreshed from the active account's ownership scope; logout clears the rendered history. Legacy Resignation Queue and Documents File panels in Request Hub are hidden for non-Management roles, including when a legacy initializer adds them later.
- Profile (default landing page) shows Personal Information, Contracts / Assigned Projects, Merits and Demerits for the signed-in user, with empty states. Email and contact number are editable and stored per user (`mt_profile_v2:<userId>`); name, department, position and role are read-only. The placeholder Posts/Reports cards were dropped. Demo accounts carry no personnel records, so all record sections show empty states.
- Removed: Back button (`mt-batch6.js`), Matt FAB (`mt-batch3.js`), message bubbles (`mt-batch4.js`), PIN/signup forms and `mt-signup-fix.js`. Some dead chat code remains in legacy files but is never started.
- Request Hub/History filter by `ownerId`; Management can approve/reject/reset in History (local simulation).

### Simulated vs. connected

| Area | Status |
| --- | --- |
| Login, accounts, roles | Simulated (hardcoded demo accounts) |
| Route/nav restrictions | Simulated (browser only) |
| Requests, review outcomes, profile edits | Simulated (localStorage) |
| Merits/demerits/contracts | No data source connected; empty states |
| Backend services (Supabase) | None connected (`config.js` is empty) |

### Required before production

- Supabase Auth with an individual account per person; remove `DemoAuthProvider` and the demo credentials.
- A server-side role/profile table. Roles assigned only by authorised Management or the provisioning process; users must not be able to update their own role.
- Row Level Security on requests, profiles, contracts, merits/demerits and reports: users read/write only their own rows; Management-only tables restricted to Management; review (approve/reject) only by Management.
- Re-implement the page guards server-side; `MTAuth.canAccess` mirrors the intended policy but does not enforce it.
- Known pre-existing item: `thryveone-core.js` still contains a Team Overview renderer with placeholder KPIs that the optimisation layer overrides for display; remove it when real data is connected. `mt-access-enhance.js` still has a PIN settings field that is unreachable.

## Verification

- `node --check` passed for `mt-auth.js`, `mt-access-control.js`, `mt-frontend-optimization.js`, `mt-service-profile.js`, `mt-batch3.js`, `mt-batch4.js`, `mt-batch6.js`.
- Playwright against the served app, all three roles: invalid credentials message, empty-field validation, show/hide password, loading state, admin/admin login, session survives reload, logout returns to login; Profile loads first with the four sections; navigation shows only permitted items; `#/team-overview`, `#/coc-reports`, `#/coe-reports`, `#/manpower-reports` redirect Contractor and Intern to Profile; removed elements are absent; no page errors; no horizontal overflow at 390px.
- Account-switch verification: Management sees both synthetic ownership records and review controls when expanded; Contractor and Intern see only their own record and no review controls after switching without reloading. A forged review-button click as Contractor leaves the status unchanged. Synthetic browser test data was removed afterward.

## Earlier verification (previous revision)

- `node --check mt-frontend-optimization.js` - passed.
- `node --check mt-service-profile.js` - passed.
- Isolated Playwright frontend harness (without loading backend scripts): verified all eight request categories and their fields; rejected an invalid leave date range; saved and searched a simulated request; expanded history details; checked COC/COE filters; rejected an over-allocation and saved a valid allocation; verified management-page gating; verified profile sections; checked a 390px viewport had a 72px sidebar and no horizontal page overflow. No browser page or console errors were reported.
- The full application was not run through backend-dependent flows, per the frontend-only scope.

## Remaining frontend work

- Connect Team Overview and COC/COE reports to an approved data source in a later phase; confirm which fields and filters should appear before adding real records.
- Confirm final department and position terminology with management.
- Perform a visual review of all legacy pages in the intended deployment environment after the separately scoped backend and external-service configuration is available.

## OJT onboarding integration

- Production OJT onboarding reads the deployed `ojt_onboarding_*` tables through `MTDataService`, and routes requirement, submission-review, completion, reopening, template activation, and account-link operations through their installed RPCs.
- Document uploads and downloads use the shared Supabase client, the private `ojt-onboarding-documents` bucket, and short-lived signed URLs. The frontend does not create onboarding records or backfill existing For Start applications.
- Template listing and activation are available according to role. Template creation/editing and checklist-item saving remain disabled until the deployed `save_ojt_onboarding_template(payload jsonb)` payload and return contracts are verified.
- Database permissions, RLS, RPC definitions, and bucket policies remain managed in Supabase; this frontend change does not modify them. Production integration requires the deployed policies and authenticated Supabase configuration to be available.
- No live Supabase records were created for frontend validation.

## Production authentication persistence

- The shared Supabase client stores auth sessions in tab-scoped `sessionStorage`, restoring them on refresh while a new independent tab session requires sign-in. Existing default Supabase auth tokens in `localStorage` are removed during client initialization.
- Browser session restore or a tab opened with an opener can preserve or copy session storage; users on shared devices should explicitly sign out. Password recovery continues to use the configured Supabase redirect.

## Phase 5 manpower and recruitment

- Production Current Manpower reads `personnel`, its linked `profiles`, and `departments` through `MTDataService`. Requisitions read and write `manpower_records`; new records use the database defaults of `open` and `pending`. Page access is limited to Management, HR Admin, and HR Intern.
- Requisition urgency and sourcing/interview stages are unavailable: the verified schema has no columns or approved JSON contract for them. The supported lifecycle values are `open`, `filled`, and `cancelled`; approval is separately `pending`, `approved`, or `rejected`.
- Production ATS reads `ats_applications` and `ats_application_history` through `MTDataService`; creation, stage transitions, and notes use the deployed ATS RPCs. HR selects an existing shared applicant and a requisition; this does not create or change an OJT application. Hired, rejected, and withdrawn are terminal, and only hired applications count against capacity.
- Personnel assignments read `personnel_assignments` through `MTDataService`, displaying current and historical records separately. Reassignment uses `personnel_reassign`; hired ATS conversion uses `ats_convert_hired_to_personnel`, with duplicate and identity checks enforced by the backend.
- New ATS personnel start pending without an auth profile; linked personnel retain their status. Current position comes from the active assignment, with a clearly labelled profile fallback for personnel without one. The frontend does not modify schema, policies, or RPC definitions.

## Phase 6 personnel details

- Current Manpower provides a personnel details dialog for Management, HR Admin, and HR Intern. It shows personnel contact and employment information, current and historical assignments, and, for linked profiles, the existing personal details and requirements components. Unlinked personnel show their available personnel contact information without inventing a profile.
- Personal details remain editable only by the profile owner; HR can view them and manage profile requirements using the existing component. Personnel and account statuses are separate.
- Management, HR Admin, and HR Intern can manually change personnel status in the details dialog after confirmation: pending to active or offboarded; active to inactive or offboarded; and inactive to active or offboarded. Offboarded is terminal in this interface. The frontend updates only `personnel.status` via `MTDataService`, conditional on the previous status, and reloads the personnel list and details. This relies on the verified `personnel_manage` RLS policy and authenticated SELECT/UPDATE privileges; it does not change account status or provide status history.

## Phase 7 contracts and certificates

- Production Contracts & Certificates reads `contracts` and `certificate_records` through `MTDataService`. Management, HR Admin, and HR Intern can create and edit records and change their supported statuses. Other active users see read-only records filtered to their profile; database RLS is the security boundary. Writes use confirmed columns, validate inputs, and reload records. The personnel selector uses the linked `personnel.profile_id` and excludes unlinked personnel. Existing record ownership is not reassigned by the edit form.
- Certificate management by HR Admin and HR Intern depends on manually updating the deployed `certificates_manage_phase2b` policy to use `is_hr()` in both `USING` and `WITH CHECK`. The existing permissive `certificates_read_phase2b` self-read policy remains unchanged. Appropriate authenticated table privileges and deployed RLS are required; the frontend does not modify them.
- Contract statuses are `draft`, `pending_signature`, `active`, `expired`, and `terminated`; certificate statuses are `pending`, `issued`, and `revoked`. A status is a record field, not evidence that an electronic signature or document file exists. Neither signing nor contract/certificate file storage or PDF downloads are configured.
- Certificate reports consume the same documents-module state; fields not present in the confirmed certificate schema display as unavailable. Certificate CSV import is disabled rather than creating a separate local source. Other report integrations remain simulations. Demo document data remains per-user local storage and is not production data.
- The Documents page uses separate Phase 7 and legacy mounts inside the main application viewport. Legacy tools are labeled simulations and cannot replace the production records interface.
- Validation uses synthetic tests only. Apply the certificate policy change and manually verify all three HR roles, employee self-read, RLS-denied writes, record refresh, and report behavior against the deployed environment.
