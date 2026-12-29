# MThryve Central Hub — Frontend-Only Demo

This folder is an independent frontend demonstration. It has no Supabase, database, authentication, Google Sheets, Netlify, or external API integration.

## Run

```powershell
cd "C:\Users\gregf\OneDrive\Documents\mthryve-central-hub-main\frontend only"
node server.js
```

Open `http://127.0.0.1:4174`.

## Demo behavior

- Switch between all six demonstration roles from the top-right selector.
- Navigate each role's workspace.
- Create or edit local records through floating dialogs.
- Changes are saved only to browser `localStorage`.
- Request, announcement, event, contract, certificate, OJT, finance, and personnel actions are demonstration-only.

## HR Admin demo

- HR Admin has its own navigation and data-driven workforce dashboard.
- Personnel, OJT, requisitions, ATS, contracts, certificates, requests, reports, attendance, announcements, and calendar actions update the shared demo records and persist locally.
- Requisition approval is separate from its open/filled/cancelled lifecycle. Applicant assignment requires an approved open requisition with available headcount; rejected and withdrawn applicants release capacity. Hired applicants can be linked or converted to pending personnel once.
- Manpower and OJT attendance are shown separately. The current seed contains OJT attendance only; the demo does not invent manpower attendance or SOD/EOD values.
- HR Admin can view finance records but cannot create or publish them. Finance administration remains a Management-only action.
- Role guards in this standalone demo are frontend behavior only. None of these records or actions are connected to production authentication, Supabase, or a backend.

## Management demo

- Management has a data-derived workforce dashboard and access to the shared personnel, ATS, OJT, attendance, contracts, certificates, requests, reports, announcements, and calendar workflows.
- Management can create and edit local finance records and publish drafts. Finance totals are calculated from published demo rows.
- Account administration, system-wide settings, Google Sheets reporting, and live backend operations are not implemented in this frontend-only demo.
