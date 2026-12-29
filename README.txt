M-Thryve Management System - Frontend

Run locally
1. Open a terminal in this Website folder.
2. Run: python -m http.server 8000 --bind 127.0.0.1
3. Visit: http://127.0.0.1:8000

The existing page uses browser-loaded Tailwind, Font Awesome, and Google Fonts assets; an internet connection is needed for those visual dependencies.

Sign-in (TEMPORARY DEMONSTRATION ONLY - not production authentication)
- The PIN login was replaced by a username/password form. There is no role selector; the role comes from the account.
- Demo accounts live in mt-auth.js (DemoAuthProvider) and are visible to anyone who opens the file:
  - admin / admin -> Management
  - contractor / contractor -> Independent Contractor
  - intern / intern -> Intern
- They are for the frontend demonstration only. Do not use them with real company or personnel information.
- After login every role lands on Profile (#/profile).

Interface
- The application uses a single forest-green palette. The previous header theme selector is hidden.
- At widths up to 768px, use the header menu button to open the sidebar; selecting a page closes it. Escape or the backdrop also closes it.
- Search and the clock are hidden at narrower widths to leave room for the breadcrumb and navigation.

Roles and navigation
- Everyone: Profile, Request Hub, History.
- Management only: Team Overview, COC Reports, COE Reports, Manpower Reports.
- Pages are routed by hash (#/profile, #/requests, #/history, #/team-overview, #/coc-reports, #/coe-reports, #/manpower-reports). Opening a restricted URL as another role redirects to Profile with an access-denied notice. Pages not on the allow-list (for example the legacy Home, Chat, AI, Settings) are denied for all roles.
- Request Hub / History only list requests created by the signed-in user; Management sees all and can approve/reject locally.
- IMPORTANT: all of this runs in the browser and can be bypassed with developer tools. It is a demonstration, not a security boundary. See PROJECT-HANDOVER.md for the Supabase Auth / RLS work required before real use. The system is NOT production-ready.

Removed in this version: the Back button, the Matt/AI floating chat button and panel, message bubbles, the KaTalk popup, the global post composer, and the header role switcher.

Frontend-only request workflows
- Request Hub supports Leave of Absence, Overtime, Undertime, Payroll Disputes, No In & Out, Accountability, Equipment Requisition, and Manpower Requisition.
- Submitted demo requests and manpower allocations are stored only in this browser's local storage under mt_frontend_requests_v1.
- These local records and their statuses are simulations; they are not sent to or approved by a company system.
- COC and COE Reports show empty states; the legacy Team Overview still includes sample dashboard values and is not connected to personnel data.
- Management navigation is a user-interface presentation control, not an authorization or security boundary.

Keep the existing HTML, JavaScript, logo, and visual assets together when serving or deploying the static site. For the existing Netlify deployment, publish the contents of this folder as the site root. Hard refresh with Ctrl+Shift+R after deployment.

See PROJECT-HANDOVER.md for the implemented frontend scope, verification summary, and remaining work.

For Google Sheets integration configuration and deployment limitations, see GOOGLE-SHEETS-SETUP.md.
