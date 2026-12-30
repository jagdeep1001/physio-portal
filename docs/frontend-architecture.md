# Frontend architecture

## Structure and ownership

The React/Vite application remains a single-page portal with in-memory navigation. The component refactor does not add a router, state framework, runtime dependency, backend migration or new visual design.

| Location | Responsibility |
|---|---|
| `src/App.tsx` | Compose stable dependencies, data/session/navigation hooks and feature actions; choose loading, authentication or authenticated shell |
| `src/app/PortalPages.tsx` | Wire all 15 page identifiers, headers, notices and footer; no business or persistence rules |
| `src/app/Sidebar.tsx`, `navigation*.ts`, `usePortalNavigation.ts` | Existing sidebar, patient/scheduling intents, role defaults and scroll/reset behavior |
| `src/app/scope.ts`, `usePortalScope.ts`, `useRoleGuard.ts` | Existing admin/staff visibility and clinic-scoping rules |
| `src/app/usePortalData.ts` | Subscribe to one authoritative snapshot and expose the existing notice/error channel |
| `src/features/<feature>/` | Feature screens, coherent typed UI sections, focused hooks/actions and pure feature rules |
| `src/components/ui/` | Small shared presentation primitives without application-data or transport ownership |
| `src/components/InvoiceModal.tsx`, `InvoicePrint.tsx` | Existing invoice preview/print surfaces |
| `src/data/localData.ts`, `persistence/localStore.ts` | Legacy normalization, storage compatibility and latest-snapshot local commits |
| `src/data/persistence/contracts.ts` | Narrow, SDK-independent operation interfaces consumed by feature actions |
| `src/data/persistence/remotePortal.ts`, `reportRepository.ts` | Production operation adapters around existing Supabase and report-storage integrations |
| `src/data/persistence/rows.ts` | Pure database row types and mappers; existing mapper exports remain available through `src/lib/supabase.ts` |
| `src/lib/` | Shared payment, therapy, date, location, naming, invoice and ordering helpers; existing transport implementations |

Feature directories cover authentication, patients, sessions/payments, scheduling, calendars, dashboards, clinics, staff/attendance, expenses, equipment, reminders and therapy controls.

Large screens delegate real responsibilities rather than arbitrary line ranges:

- Patient forms separate personal, clinical and home-visit fields. Details separate the hero, session history and payment ledger. `usePatientReports` owns report-upload state.
- Sessions separate patient groups, rows, pagination, payment controls and completion/edit/bulk dialogs. Completion calculation and transition helpers are independent of React.
- Scheduling separates configuration, preview and home scheduling; recurrence and saved-session construction are pure helpers.
- Clinic/home calendars separate month/day grids, popovers and booking; both reuse the same month-cell calculation.
- Dashboards separate charts, activity, expenses and statistics from revenue selection.
- Expenses retain the existing tab shell. Equipment has separate form/table/actions and a focused inventory hook, mounted across tab switches so drafts and filters are not reset.

## Dependency and SOLID rules

```text
App composition
  -> page containers and focused feature hooks
     -> typed presentation sections
     -> pure rules/selectors and narrow operation contracts

Production adapters -> existing Supabase/R2 integrations
```

- **Single responsibility:** separate rendering, UI state, business calculation and mutation orchestration. Do not create a replacement mega-hook, universal repository or global feature controller.
- **Open/closed:** extend the relevant feature and its page wiring without putting rules back in App or changing unrelated screens.
- **Substitution:** workflow tests supply fake implementations of the same operation contracts. Local and remote paths retain their existing backend-specific behavior rather than pretending they are identical storage systems.
- **Interface segregation:** each workflow receives only its needed operation group. Patient workflows coordinate patient and session operations; attendance, expenses, equipment and reminders have separate ports.
- **Dependency inversion:** feature actions import operation types, not SDK clients. Pure helpers may import domain types and other pure helpers, not React, browser storage or transport modules.

Keep dependencies one-way: no feature imports App and no runtime import cycles. Presentation sections receive typed data/callbacks, not an application controller or SDK. Reuse shared helpers before adding new logic; avoid generic CRUD or dependency-injection frameworks.

## State and persistence invariants

- One `createPortalStore` instance owns the application snapshot. React subscribes through `useSyncExternalStore`; features do not keep independent patient/session/payment copies.
- Local updates compute from the latest snapshot. Storage is written before subscribers receive the next snapshot; a failed write retains the old snapshot and is reported through the existing notice channel.
- Preserve `physio-care-demo-data`, legacy saved fields, age years/months, backend row names, report metadata and migration compatibility.
- Form fields, expansion, filters and dialogs remain with their nearest coherent owner. Preserve mount/reset behavior when extracting further components.
- Authentication owns `physio_session_user_id`, restoration and 30-minute inactivity cleanup. Reload restores identity and the role-default page, not the last page. Restore effects ignore cleaned-up results.
- Remote refreshes publish only the latest request; sign-out invalidates pending requests so a late response cannot restore an identity.
- Session completion saves the session, then payments, then refreshes. A failed session write stops later writes. Payment or refresh failure after a confirmed write must not falsely report the session as unsaved or cause duplicate payment retries.
- Local persistence and remote operations are distinct injected paths. Do not silently fall back to local storage after a remote error.
- Report upload/open/delete go through the report boundary; retain accepted types, keys, metadata and confirmation behavior.
- Preserve the existing DOM structure, CSS classes, accessibility interactions, responsive layout, session grouping and invoice printing.

## Adding or changing a feature

1. Put its screen and coherent UI sections under `src/features/<feature>/`. Keep transient UI state close to the screen.
2. Extract calculations into typed pure helpers and reuse the existing date, therapy and billing utilities.
3. If persistence is needed, add only the required operation contract and implement it in the production adapter. Inject it into a focused action hook; do not query the SDK in a feature.
4. Wire the screen and its typed callbacks in `PortalPages`. Change navigation types/items only if a new destination is actually required.
5. Add focused pure/contract tests and browser coverage for changed behavior and failure outcomes. Preserve original tests rather than weakening them.
6. Run typecheck, targeted tests and the build; run the full suite for changes crossing feature/data boundaries.

Architecture tests enforce App at most 150 nonblank/noncomment lines, page wiring at most 300, and feature component modules at most 500 physical lines. Prefer coherent responsibilities around 150-300 lines, not filling the budget. The tests also check import cycles, feature-to-root/transport imports and unsafe type escapes.

## Validation

```bash
npm run typecheck
npm test
npm run build
```

Use Node.js **22.18+ for the full test suite**, which includes native TypeScript tests. The Node 20 deployment build configuration is unchanged. No new linter or test framework is introduced.

Tests use the native Node runner, Vite SSR module loading and Puppeteer:

- Existing billing, invoices, home-log synchronization, session ordering/grouping, combined therapies, locations, duplicates, salutations, age and pagination suites remain in place.
- Navigation/authentication browser tests cover both roles, responsive menus, reload/logout, invalid identities and inactivity cleanup.
- Workflow tests cover patient duplicates/reports, expenses and inventory state. Administrative action tests cover clinics, staff approval, attendance and reminder overrides.
- Pure/adapter tests cover scope, recurrence, scheduled drafts, dashboard ledger revenue, calendar cells, local migrations/latest-state commits and explicit write/payment/refresh failures.
- A fake-remote browser test resolves refreshes out of order and after logout.
- Browser fixtures disable real integration environment values, create isolated contexts and capture runtime errors. Set `PUPPETEER_EXECUTABLE_PATH` if needed.

The serial runner avoids competing Vite WebSocket ports. For focused checks:

```bash
node --test --test-concurrency=1 tests/portal-persistence.test.mjs tests/admin-actions.test.mjs
node --test --test-concurrency=1 tests/app-navigation-ui.test.mjs tests/patient-workflows-ui.test.mjs
```

During this refactor, the pre-extraction App was run against the same synthetic fixtures and styles as the new components. All 38 admin/staff desktop/mobile page comparisons matched screenshots byte-for-byte, visible text and form values. Those original-source/screenshot artifacts belong to the implementation session, not a second application checked into the repository.

### Limits

Fake operations verify orchestration and adapter contracts, not live Supabase permissions/triggers, network behavior or R2 configuration. Production adapters retain existing configured SDK helpers; no live service or production patient data is used for validation. A separately authorized non-production environment is needed for live integration testing.

The production bundle already exceeded Vite's 500 kB chunk advisory before the refactor. Component separation alone is not code splitting; bundle optimization and unrelated security/schema changes are outside this architectural change.
