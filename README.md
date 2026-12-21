# ImmersiSpec Twin: interactive prototype

ImmersiSpec Twin is a decision-governance layer for interior design, fit-out, refurbishment and workplace projects. This repository holds a clickable prototype: a marketing website plus the web app for the three project roles (Designer, Client Approver and Contractor).

Every decision is linked to a room or BIM element, the selected option and its specification, the cost allowance and difference, the approver and the model revision. The **Revision-Drift Guard** re-opens approvals on elements that change in a new model revision and keeps approvals on elements that did not change.

> **Prototype scope.** Only account records use Firebase (a Firestore `users` collection). Projects, decisions, approvals, receipts, revisions, procurement and activity are demonstration data held in the browser. The app does not connect to Revit, IFC, Autodesk Platform Services or a CDE. Receipt verification is simulated and is not a cryptographic signature.

## Getting started

Requirements: Node.js 20 or later.

```bash
npm install
npm run dev        # http://localhost:5173
```

Other scripts:

| Script | What it does |
| --- | --- |
| `npm test` | Runs the Vitest suite once (unit and integration tests) |
| `npm run test:watch` | Runs Vitest in watch mode |
| `npm run test:live` | Opt-in: runs the account flows against the real Firestore in `.env`. It creates one test account and deletes it again |
| `npm run build` | Type-checks, then builds to `dist/` |
| `npm run preview` | Serves the production build |

### Firebase configuration

`src/lib/firebase.ts` is the only place Firebase is configured. It reads every value from `.env` (`VITE_FIREBASE_*`). `.env` is git-ignored. `.env.example` lists the required keys for a fresh setup.

Firebase is used only for the Firestore `users` collection: registration, login, profile update, password change and account deletion. Firebase Authentication and Analytics are not used.

### Firestore rules (read this before sharing the prototype)

This is a **demonstration-only** sign-in. The app stores a PBKDF2-SHA256 hash and salt for each password, never the plain password. However, it has no Firebase Authentication, so Firestore security rules cannot tell one user from another. Anyone holding the web config can read and write the `users` collection. Use a dedicated demo Firebase project, use test accounts only, and never reuse a real password.

Suggested rules for the demo project (a starting point; they have not been deployed or tested against your project). They confine the app to the `users` collection and check the shape of each record:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      function validUser(d) {
        return d.keys().hasOnly(['fullName', 'email', 'emailLower', 'organisation', 'role',
                                 'passwordHash', 'passwordSalt', 'passwordIterations',
                                 'hashAlgorithm', 'createdAt', 'updatedAt'])
          && d.role in ['designer', 'client', 'contractor']
          && d.emailLower is string && d.emailLower.size() <= 254
          && d.fullName is string && d.fullName.size() <= 120
          && d.organisation is string && d.organisation.size() <= 160;
      }
      allow read: if true;                       // login looks a user up by emailLower
      allow create: if validUser(request.resource.data);
      allow update: if validUser(request.resource.data)
                    && request.resource.data.emailLower == resource.data.emailLower
                    && request.resource.data.role == resource.data.role;
      allow delete: if true;
    }
    match /{document=**} {
      allow read, write: if false;               // nothing else is stored in Firestore
    }
  }
}
```

A production build would replace this with Firebase Authentication (or another identity provider) and owner-only rules.

## Using the demo

1. Open **Get started** and register three accounts, one per role. Use made-up details.
2. **Designer:** open *3D option review* and select an element (for example WALL-002, the reception feature wall). Compare options, preview them in the model, then create or edit decisions. Toggle *Status colours* and *Cut-away walls*.
3. **Client Approver:** open the *Approval inbox*. Approve, reject, request changes or comment. Approving above the allowance needs a cost note. Anything more than £5,000 over the allowance escalates to the Client Project Director. The Director is a demonstration persona without a login, so the Client Approver records the Director's response with *Record Director's decision* (for example on DEC-LON-008). It is saved in the Director's name and authority, with a note saying who recorded it. Each approval issues a receipt with a simulated verification check.
4. **Designer:** open *Model revisions* and run the Revision-Drift Guard on the incoming Rev D:
   - WALL-002 changes from Premium Oak to Textured Stone and LIGHT-003 from Light A to Light B, so both re-open.
   - FLOOR-001 (Carpet A) and FURN-004 (Chair A) are unchanged, so their approvals are kept.

   The register, dashboards, readiness, receipts and procurement all update.
5. **Contractor:** review *Approved specifications* and export approved decisions from *Procurement export* as CSV or PDF. Re-opened decisions are flagged and excluded.

Project data is saved in the browser. To start again from the original scenario, including the unprocessed Rev D, clear the site data for the app in your browser.

## How the rules work

| Area | Rule |
| --- | --- |
| Approval matrix | Within allowance: Client Project Manager. Up to £5,000 over: Client Project Manager with a cost note. More than £5,000 over: escalated to the Client Project Director, whose approval or rejection a Client Approver records |
| Revision-Drift Guard | Elements are compared by stable element ID, selected option and a parameter hash. Approved, pending or escalated decisions on changed elements become *Re-opened* and their receipts are superseded |
| Room completeness | Approved decisions ÷ required decisions (one per element) |
| Decision Integrity Index | 100 minus the average decision risk. Risk is built from five fixed rules (age 20, dependencies 15, cost exposure 25, lead time 25, revision drift 15 points). No AI |
| Last responsible moment | Decide-by date = site date − supplier lead time − 14-day buffer. Missed (passed), Critical (≤ 14 days), Approaching (≤ 35 days), On track |
| Procurement export | Approved decisions only. Re-opened decisions are listed as excluded |

## Project structure

```
src/
  domain/        Pure rules: approval, drift, readiness, LRM, receipts, selectors (unit tested)
  data/          Seed data (London, Manchester, Edinburgh projects) and pricing
  store/         Zustand stores: demo data, session, UI
  lib/           Firebase config, auth (service, PBKDF2, Firestore repository), procurement export, pilot form
  three/         Procedural Three.js scene: layout, builders, materials, textures, viewer, snapshots
  components/    UI kit, app shell, marketing layout, 3D viewer components
  pages/         Marketing, auth and app pages
```

## Tests

`npm test` runs 150 tests in 11 files. They cover:

- the domain rules: approval matrix, drift guard, readiness, LRM and receipts;
- the auth service and Firestore repository, against an in-memory repository;
- the session store, 3D layout, pilot form validation, procurement export and selectors;
- routed integration tests for the app pages and role gates, including the Director's response, dashboards, revisions and procurement;
- integration tests for registration, login, profile update, logout and account deletion through the real pages.

Firestore is stubbed out in `npm test`, so those tests never touch the network. `npm run test:live` is the only command that uses the real Firestore project.
