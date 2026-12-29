# MThryve Consolidated UI, RBAC and Workspace Audit

**Audit date:** 2026-12-29

**Scope:** Read-only repository, test, SQL snapshot, and workspace verification.

**Safety result:** No application code, database migration, SQL policy, Supabase record, Google worksheet, or historical import was changed.

## 1. Overall Progress

| Stage | Status | Evidence / remaining work |
|---|---|---|
| 1. Project structure and architecture | **PASSED** | Inspected entry point, shared auth, shared Supabase client, MTDataService, module scripts, SQL snapshots, tests, and Data Bridge. |
| 2. UI consistency audit | **PARTIAL** | Confirmed the final access/navigation layer exists and removes chat, AI, and back controls. Theme flexibility, legacy duplicate patterns, and several legacy labels require live visual verification. |
| 3. Management workspace | **PASSED — repository evidence** | `management` has the broad route set in `PAGE_POLICY`; tests cover Team Overview, HR, Personnel, OJT, ATS, reports, finance, requests, history, announcements, and calendar. Live accounts were unavailable. |
| 4. HR Admin workspace | **PARTIAL** | HR routes and account read-only behavior pass tests. Finance management is incorrectly implemented for HR Admin/HR Intern, and live RLS could not be inspected. |
| 5. HR Intern workspace | **FAILED** | Repository policy gives HR Intern OJT, reports, manpower/ATS, and account access, but `mt-finance.js` incorrectly gives HR Intern management/create/delete/void access. Own published-only finance is not enforced. |
| 6. OIC workspace | **PARTIAL / app scope corrected** | OIC has Finance access, but attendance reads are now fail-closed and Team Overview no longer uses department-wide OIC membership. Live RLS and a verified assignment index remain untested. |
| 7. Independent Contractor workspace | **PARTIAL** | Profile, requests/history, announcements, and own published finance are implemented. Time In/Out and contractor-specific SOD/EOD behavior are not enabled: `canClock()` accepts only `intern`. |
| 8. General Intern workspace | **PARTIAL** | Own profile, own OJT records, own onboarding, own reports, own attendance, and announcements are implemented in code. OJT navigation and HR management are controlled by module role checks, but live role-specific visual verification was unavailable. |
| 9. Backend authorization and RLS | **BLOCKED** | Live DDL/RLS/grants/RPC definitions and test accounts were unavailable. Checked-in SQL is a legacy snapshot and only snapshots-based findings can be confirmed. |
| 10. Functional and regression testing | **PASSED — repository tests** | Main application suite: 141/141 passing after restoring the missing root `@netlify/blobs` test dependency. Data Bridge suite: 44/44 passing. Migration Python suite: 3/3 passing. |
| 11. Consolidated findings | **PASSED** | This report consolidates evidence and prioritizes fixes. |

**Overall verification:** partially complete. Core route and module tests pass, but live Supabase authorization, live role accounts, browser screenshots, and the live Google sheet remain blocked.

## 2. Role-by-Role Comparison

The page policy is in [mt-auth.js](./mt-auth.js:26). Navigation is rebuilt in [mt-access-control.js](./mt-access-control.js:114). Module-specific permissions are in `MTDataService` consumers rather than route names alone.

| Role | Expected | Actual implementation | Correctly accessible / verified | Incorrect or missing | Backend finding |
|---|---|---|---|---|---|
| Management | Team Overview, Profile, manpower, ATS, personnel, OJT, masterlist, requests, calendar/history, footprints, requirements, contracts, finance, announcements, organization, reports | Broad route policy and management-only Team Overview | Management route checks and tests for Personnel/ATS/OJT/Finance/Reports/Announcements/Requests pass | Legacy `thryveone-core.js` contains separate role navigation and AI/chat until cleanup runs; live account/SQL not verified | SQL snapshot does not prove live RLS/RPC grants |
| HR Admin | HR dashboard/profile/manpower/ATS/personnel/OJT/masterlist/requests/calendar/history/footprints/requirements/contracts/finance/announcements/org/reports | `hr_admin` routes match Management for HR modules and is read-only for account profiles | ATS/personnel/OJT/reports/accounts/announcements/requests/calendar tests pass | Finance implementation incorrectly allows management operations | Live RLS/finance RPC contracts unverified |
| HR Intern | Same authorized subset with own finance read-only | `hr_intern` is in HR route policy and account read-only tests | Account view, requirements review, ATS, reports, and HR routes pass repository tests | Finance management is incorrectly allowed; potentially wrong payslip label; live OJT masterlist scope untested | Live RLS and record policy unverified |
| OIC | Dashboard/profile/assigned personnel/assigned attendance/operational monitoring, no Finance or unrelated HR | Route policy includes Finance and Time Tracking; OIC attendance and Team reads are now fail-closed until assignment data is verifiable | Profile, own requests, calendar/announcements and OIC route guard pass | **Finance exposed**; live assignment index and RLS are still required | Application fix prevents unscoped reads, but live RLS must enforce assigned-person scope |
| Independent Contractor | Dashboard/profile/time tracking/attendance/rendered hours/documents/requests/history/announcements | Contractor has profile, requests/history, calendar, announcements, Finance own published records, and Time Tracking route | Own finance published filtering is implemented in code; route/restoration tests pass | No clock controls because `canClock` accepts only `intern`; payslip terminology remains in Finance/Requests; no contractor-specific live test accounts | Attendance and finance RLS unverified |
| General Intern | Profile/OJT progress/time/rendered/SOD-EOD/documents-requests/history/announcements | Intern is allowed OJT page and own OJT application/masterlist/onboarding/requirements queries; clock and SOD/EOD support only intern | Intern attendance, reports, own OJT records, duplicate prevention, and session scoping pass tests | Navigation label remains “OJT Information” rather than “My OJT Progress”; no explicit visible removal verification for every legacy duplicate; payslip appears in legacy request UI | Live deployed RLS for OJT/onboarding/attendance unverified |

## 3. Removed-Feature Verification

| Requirement | Result | Evidence |
|---|---|---|
| General Intern no longer sees “My OJT Application” | **PARTIAL** | There is no exact “My OJT Application” label found in the canonical `mt-access-control` navigation. Intern OJT module is a self/OJT progress view in production code, but browser-level removal of legacy clones was not tested with real intern sessions. |
| General Intern cannot access OJT Applications/Masterlist/Onboarding management | **PASS — code-level** | `currentUserCanManage()` restricts management actions to Management/HR roles. Intern queries are filtered to `profile_id = current user` for applications, masterlist, and onboarding. Live RLS is still not confirmed. |
| HR Intern sees OJT Info instead of My OJT Application | **PASS — repository navigation** | Canonical navigation uses “OJT Information” and the route guard grants HR Intern access. |
| My Payslips removed | **FAILED** | [mt-access-control.js](./mt-access-control.js:46) still labels Finance & Payslips. [index.html](./index.html:556) still describes Requests with Payslip and exposes Payslip in the request modal. |
| History and Requirements/Documents consolidated | **PARTIAL** | Canonical History route and Profile Requirements exist. The legacy `History` and contracts/document views remain separate in the code and live browser consolidation was not visually verified. |
| Time Tracking and Rendered Hours consolidated | **PASS — repository implementation** | [mt-time-footprints.js](./mt-time-footprints.js:102) provides one Time Tracking & Footprints page with Time Tracking and Rendered Hours tabs. |
| Time In/Out and SOD/EOD together | **PARTIAL** | Intern Time In/Out and SOD/EOD sections are implemented together on the same module. Independent Contractor clock/report support is not implemented. |

## 4. UI Consistency Findings

1. **MEDIUM — Multiple theme systems:** [thryveone-core.js](./thryveone-core.js:10) defines 12 palette families and [mt-ui-polish2/mt-access-enhance] contain additional theme behavior. The final access layer does not prove a single existing theme is enforced.
2. **MEDIUM — Legacy navigation conflicts:** `thryveone-core.js` defines a legacy role navigation map containing Matt, Messenger, and other old items. The canonical access layer rebuilds navigation after load and removes AI/chat selectors, but repeated legacy boot and cleanup layers create a risk of duplicate/incorrect nav.
3. **MEDIUM — Outdated Finance wording:** Finance and Requests retain “Payslip” and “Payslips” labels even when the requested role workspaces prohibit payslip access.
4. **MEDIUM — OJT naming:** The canonical navigation uses “OJT Information.” A General Intern is expected to see “My OJT Progress.” Intern filtering does not change the navigation label.
5. **MEDIUM — Legacy demo/preview UI:** Several legacy scripts still contain browser-local sample data and localStorage features. Canonical live modules are expected to use Supabase/MTDataService, and tests cover failure behavior, but stale legacy DOM injection could remain in live mode without browser verification.

No live visual viewport, screenshots, or responsive overlap/clipping test was performed because browser tooling was unavailable and no live authenticated sessions were provided.

## 5. Security Findings

### Deployment caveat

Checked-in SQL is a legacy snapshot, not proof of live Supabase deployment. Live DDL, RLS, grants, Auth sessions, and RPC bodies could not be tested.

### Snapshot-based security review

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🔴 CRITICAL | supabase-update-v2.sql | 33-35 | Resignation insert/update policies may allow a user to assign themselves as supervisor and approve or change their own resignation. | 9/10 |
| 2 | 🟠 HIGH | supabase-update-v2.sql | 2,7,32,39,42-45,48 | RLS helpers/policies use role/department but do not require `profiles.status = 'active'`; suspended or inactive sessions may retain direct database access. | 8/10 |
| 3 | 🟠 HIGH | supabase-update-v2.sql | 9-21 | The first self-signup with no existing Management profile becomes Management through a SECURITY DEFINER provisioning function. | 8/10 |
| 4 | 🟡 MEDIUM | supabase-update-v2.sql | 2,42-45,48 | OIC scope is department-wide rather than explicitly assigned-personnel; requirements, storage, and infractions reuse this helper. | 8/10 |

### Additional workspace authorization findings

1. **🔴 CRITICAL — live RLS for most candidate tables is unverified.** The MTDataService allowlist includes personnel, ATS, OJT, finance, attendance, and other tables, but no live policy/column/grant evidence was available. Direct Supabase access may therefore differ from frontend route checks.
2. **🟠 HIGH — OIC attendance required assignment-safe fail-closed handling.** [mt-time-footprints.js](./mt-time-footprints.js:60) previously sent no identity filter. It now performs no OIC attendance read until a verified assignment contract exists; live RLS still requires implementation/verification.
3. **🟠 HIGH — HR Intern has Finance management operations.** [mt-finance.js](./mt-finance.js:8) includes `hr_intern` in `canManage`; it can see all profiles/records and has create/edit/delete/void UI. [mt-auth.js](./mt-auth.js:41) routes Finance to every role.
4. **🟡 MEDIUM — OIC is explicitly allowed Finance.** [mt-auth.js](./mt-auth.js:41) includes OIC in Finance access and [mt-finance.js](./mt-finance.js:10) permits own published rows.
5. **🟡 MEDIUM — Independent Contractor has no clock control.** [mt-time-footprints.js](./mt-time-footprints.js:24) restricts Time In/Out to `intern`, not Independent Contractor.
6. **🟡 MEDIUM — First-Management bootstrap and inactive-profile behavior are snapshot risks; they require live remediation if deployed.**

## 6. Functional Test Results

| Area | Result | Evidence |
|---|---|---|
| Main application suite | **PASSED** | 141/141 tests passed after dependency restoration. |
| Data Bridge suite | **PASSED** | 44/44 tests passed. |
| Migration preflight suite | **PASSED** | 3/3 tests passed. |
| Routing restoration for six roles | **PASSED** | Calendar/Time Tracking route restore tests pass. |
| HR account access | **PASSED** | Management edit; HR Admin/HR Intern read-only; other roles denied. |
| Personnel status/assignment | **PASSED** | Active Management/HR restriction and stale-session protections pass. |
| ATS | **PASSED** | RPC-only workflow tests pass. |
| Requests/History | **PASSED** | Six-role routing and reviewed transition tests pass. |
| Finance | **PARTIAL PASS** | Own-record filtering tests pass, but role policy is contradictory with the brief. |
| Attendance/SOD-EOD | **PARTIAL PASS** | Intern-only clock/report tests pass. OIC reads are now fail-closed and tested; OIC assignment data and contractor clock remain untested. |
| Live RLS/deployed SQL | **NOT TESTED** | No live Supabase credentials/schema. |
| Live Google sheet | **NOT TESTED** | No live Google OAuth or spreadsheet connection. |
| Real role browser sessions | **NOT TESTED** | Demo/test harnesses only; no separate live HR, OIC, contractor, or intern accounts. |
| UI screenshots/responsive layout | **NOT TESTED** | Browser desktop/mobile verification unavailable. |

## 7. Prioritized Fix List

### CRITICAL

1. **Enforce assignment scope and active-status authorization at the live database layer.**
   - Files: `supabase-update-v2.sql`, [mt-time-footprints.js](./mt-time-footprints.js:60), [cloud.js](./cloud.js:70)
   - **Application-side fix applied:** OIC has no attendance read and Team Overview returns no personnel until assignment data is verifiable.
   - Remaining correction: Verify and, if absent, add live RLS predicates requiring active profiles and explicit personnel assignments for OIC. Do not rely on `profile.dept` or frontend filters.

2. **Inspect and correct resignation self-supervisor policy.**
   - Files: `supabase-update-v2.sql:33-35`
   - Recommended correction: Prohibit caller-supplied supervisor identity, derive/validate supervisor relationships server-side, and separate employee checklist updates from HR/OIC approval columns/status transitions.

### HIGH

3. **Restrict HR Intern Finance to own published records.**
   - Files: [mt-finance.js](./mt-finance.js:8), [mt-auth.js](./mt-auth.js:41)
   - Remove `hr_intern` from `canManage`; match the brief’s read-only own-record policy.

4. **Remove OIC Finance access.**
   - Files: [mt-auth.js](./mt-auth.js:41), [mt-finance.js](./mt-finance.js:10)
   - Remove `oic` from the Finance page policy and finance read policy.

5. **Implement OIC assignment-based attendance/personnel scope.**
   - Files: [mt-time-footprints.js](./mt-time-footprints.js:60), [cloud.js](./cloud.js:68), [supabase-update-v2.sql](./supabase-update-v2.sql:2)
   - Replace department-wide scope with verified `personnel_assignments` membership in UI queries and RLS.

6. **Require active status in every live RLS authorization helper/policy.**
   - File: `supabase-update-v2.sql`
   - Add active-profile predicates or session revocation on status change.

7. **Harden first-user/role provisioning.**
   - File: `supabase-update-v2.sql:9-21`
   - Revoke privileged signup/profile creation to anonymous/untrusted callers and separate trusted bootstrap.

### MEDIUM

8. **Remove payslip terminology and access for contractor, intern, and OIC workspaces.**
   - Files: [mt-access-control.js](./mt-access-control.js:46), [index.html](./index.html:556), [mt-finance.js](./mt-finance.js:71)
   - Retain finance where required by role, but remove Payslip labels and Request Hub Payslip actions.

9. **Give Independent Contractor explicit approved Time In/Out/SOD/EOD behavior if required.**
   - File: [mt-time-footprints.js](./mt-time-footprints.js:24)
   - Confirm whether contractor clocking is in the deployed workflow; if yes, use a contractor-approved RPC, not a client-side role change.

10. **Rename General Intern OJT navigation.**
    - File: [mt-access-control.js](./mt-access-control.js:42)
    - Show “My OJT Progress” for Intern; retain “OJT Information” for management/HR.

11. **Remove legacy duplicate navigation/chat/AI layers.**
    - Files: [thryveone-core.js](./thryveone-core.js:59), [mt-access-control.js](./mt-access-control.js:79)
    - Retain one canonical navigation renderer and remove legacy demo-only clones.

### LOW

12. **Unify visual theme and legacy labels.**
    - Files: `thryveone-core.js`, `mt-access-enhance.js`, `mt-ui-polish.js`
    - Remove conflicting palettes and consolidate sidebars/cards/buttons around the existing production theme.

## 8. Verification and Remaining Actions

No live role or deployed database validation was possible. Before historical migration resumes:

1. Obtain current deployed DDL, RLS policies, grants, RPC SQL, and role/status constraints.
2. Create or use separate non-production test accounts for Management, HR Admin, HR Intern, OIC, Independent Contractor, and General Intern.
3. Test direct REST/Supabase calls for each role, including denied table access and mutation attempts.
4. Confirm assignment-based OIC policy and remove department-wide fallbacks.
5. Confirm contractor clocking and SOD/EOD requirements with the live implementation.
6. Run a browser visual pass for desktop/mobile navigation, removed features, loading/empty/error states, and duplicate elements.
7. Only after these checks, resume live migration as a separate explicit approval.
