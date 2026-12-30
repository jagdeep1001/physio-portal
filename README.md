# PhysioCare Portal

An internal physiotherapy clinic management portal for admins and clinic staff.

## What is included

- React + TypeScript + Vite frontend.
- Supabase client configuration.
- Remote data loading is paginated with stable ordering, so sessions and related records remain visible beyond Supabase's default 1,000-row response limit.
- Demo-mode data so the portal can be reviewed before connecting Supabase.
- Supabase SQL schema with row-level security for admin/global access and staff clinic-scoped access.
- Patient records, visits, therapy scheduling, session status tracking, clinics admin, and staff approval.
- Patient salutations support **Master** consistently in forms, name parsing and persistence; existing **Miss** records remain supported.
- Patient age supports separate **years** and **months** (0-11), including months-only ages for infants. Selecting a date of birth calculates both automatically. For existing Supabase databases, apply [supabase/add-patient-age-months.sql](supabase/add-patient-age-months.sql) before saving months.
- Patients, clinic Sessions and Home Visits are ordered by the most recently added session (newest first). Historical sessions without an added date use their scheduled date; patients without sessions appear last.
- Dashboard cards are clickable: Active patients opens the patient list, Scheduled opens the calendar, and Completed, Cancelled and No show open the Sessions list (or Home Visits on the Home Dashboard) filtered to that status. The selected clinic is carried over. Home Visits now has a status filter, including a combined Cancelled + no show option.
- Clinic Sessions and Home Visits show 15 patients per page. Each patient stays on one page with all matching sessions, and patient totals and bulk edits cover the full matching group.
- In **Sessions**, click a patient's name or avatar to open their detail page. Click elsewhere on the patient header row to expand or collapse sessions, as before; the counts/chevron button also supports keyboard navigation. Other action buttons keep their own behavior.
- In Home Sessions (and clinic sessions), use a patient's **Bulk edit** action, choose sessions, set **Session status** to **Completed**, and apply. Unselected sessions stay unchanged; existing completion dates, fees, and payment records are preserved unless you edit the fee.
- **Home Visits** and clinic scheduling create a single session by default. In the therapy section, use **Same time** to create one combined session per day or **Different times** to create separate sessions per day. Select the active button again to return to a single session; draft entries are retained when switching modes.
- In **Sessions > Schedule sessions**, choose a **Default session location**, then choose a clinic or **Home visit** for each individual session in **Preview**. One recurring schedule can span several clinics and home visits, including different-time sessions on the same day. Same-time combined therapies share one location. Changing the default resets individual location choices. Home Visits also offers **Schedule across locations**. Home visits retain the existing 9 AM-10 PM half-hour slots.
- Use **Edit > Session location** to correct an existing session's clinic or change it between clinic and home, including combined sessions. The patient's registered clinic, session fees and payment records are not changed by a location-only edit. Clinic sessions appear in Sessions; home sessions appear in Home Visits. Location choices respect existing clinic access: admins can choose across clinics, while staff remain clinic-scoped. No database migration is needed for session locations.
- **Bulk edit > Session location** changes all selected sessions to a chosen clinic or **Home visit** in either Sessions or Home Visits, including combined sessions. Leave **keep current locations** selected to preserve each session's location. Unselected sessions, the patient's registered clinic and existing fees/payments stay unchanged by a location-only edit. When moving clinic sessions to home, use **Set time slot** if any current time falls outside the home-visit slots.
- After confirming and saving sessions, a confirmation popup shows how many were scheduled.
- Marking a session completed counts its session fee as received by default, so it is not left as Due: in the completion dialog, the edit dialog (when changing the status to Completed) and bulk edit. **Payment received** is always optional; switch it off to leave the fee due, or enter a smaller amount received (completion and edit dialogs) for a partial payment. Credit already on the patient's account is applied first, so it is never double-counted. In the completion dialog, **Additional therapies** lets you add any ad-hoc therapy from the same therapy list with its fee; the fee is added to the visit total (for combined sessions it is stored as an additional entry). Scheduled fees of combined sessions remain fixed.
- When completing a same-time combined session, select the conditions actually treated; only their fixed therapy fees are billed. The payment received can be entered separately. Different-time sessions are completed and paid individually.
- For a combined session, add two or more different conditions with a therapy and a required whole-rupee fee for each (zero is allowed). Fees are fixed after scheduling. Therapies share the session status, payment balance and invoice line; the invoice identifies conditions that were not completed.
- For different-time sessions, add a condition, therapy, unique time and required fee for each. Each session has an independent status, payment balance and editable fee; as elsewhere in the portal, fees are rounded to whole rupees for billing. Home visits are limited to the available distinct home-visit slots. Recurrence repeats all configured therapies on each day.
- Combined session fees are cleared from the billable total on cancellation or no-show and restored when rescheduled or completed. The breakdown remains visible. Edit conditions and therapies individually; bulk therapy, level and fee changes are blocked when a combined session is selected, but other bulk edits remain available. Manage multiple-therapy home visits in Home Visits rather than the patient daily log.
- When adding patients, live name/phone duplicate checks show existing patient details and an **Open profile** action. A match on either field blocks creation within the selected clinic; home-only patients are checked against other home-only patients. Names ignore case and extra spaces; phones ignore formatting and treat Indian +91/0091 numbers as equivalent to their ten-digit local form. Existing patient editing is unchanged. The portal rechecks current data before saving, but this is not database-level uniqueness enforcement against concurrent or direct API inserts.

## Demo access

The UI starts in local demo mode until Supabase environment variables are added.

- Admin: `admin@physiocare.local` / `admin123`
- Staff: `staff@physiocare.local` / `staff123`

## Run locally

Install dependencies and start the dev server:

```bash
npm install
npm run dev
```

### Validate changes

```bash
npm run typecheck
npm test
npm run build
```

The complete test command requires **Node.js 22.18+** because an existing test runs TypeScript natively. This is a test-runtime requirement; the deployment workflow's Node 20 build configuration is unchanged.

Tests run serially to avoid competing Vite WebSocket ports. Browser tests use isolated synthetic data with real Supabase/R2 configuration disabled. They use Puppeteer's Chrome, installed Google Chrome on macOS, or `PUPPETEER_EXECUTABLE_PATH`.

### Frontend architecture

The frontend is feature-first: App composes navigation, authentication, scoped data and feature actions; feature components own their forms, panels and dialogs. Persistence contracts separate workflows from transport implementations, while pure helpers retain scheduling and billing rules.

See [Frontend architecture](docs/frontend-architecture.md) for ownership, dependency rules, extension guidance and regression coverage.

## Connect Supabase

Pagination regression tests (Node.js 22.18+): `node --test tests/pagination.test.ts`.

Session location tests: `node --test --test-concurrency=1 tests/session-locations.test.mjs tests/session-locations-ui.test.mjs`.

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the SQL editor.
3. Create the admin auth user with `admin@physiocare.local`.
4. Update the UUID in `supabase/seed-admin-profile.sql` to match that auth user and run it.
5. Copy `.env.example` to `.env.local` and fill in your project URL and anon key.
6. Restart the dev server.

The shipped UI is intentionally demo-first; the schema and access policy are ready for wiring the live persistence layer fully in the next implementation pass.

For an existing Supabase database, first apply `alter table public.therapy_sessions add column if not exists combined_therapies jsonb;` if it has not already been applied, then run [supabase/add-session-problem.sql](supabase/add-session-problem.sql) before deploying flexible Home Visits and clinic scheduling. The stored column remains named `problem` for compatibility, although the UI calls it a condition. These targeted changes preserve existing sessions and do not modify RLS policies. The existing broad `supabase_migration.sql` has other effects and is not required for this feature.

To order patient session groups by date added, run [supabase/add-session-created-at.sql](supabase/add-session-created-at.sql). Sessions created before it runs have no added date and are ranked by session date, below dated ones.

Run [supabase/add-session-payment-tracking.sql](supabase/add-session-payment-tracking.sql) before deploying completion payment tracking. Historical sessions retain their previous payment interpretation.

Run [supabase/add-session-created-at.sql](supabase/add-session-created-at.sql) to record when new sessions are added. Existing sessions without a creation timestamp are left unchanged and use the scheduled date for ordering.

## Connect Cloudflare R2 (patient report uploads)

See [workers/r2-reports/README.md](workers/r2-reports/README.md) for bucket, Worker deploy, and frontend env setup.

## WhatsApp session reminders

Patients can be sent a WhatsApp reminder 1-2 hours before their scheduled clinic sessions
(configurable, with per-clinic overrides, and the clinic location included). Delivery uses
the Meta WhatsApp Cloud API and runs from a scheduled Cloudflare Worker.

- Configure behavior in the portal under **Reminders** (admin only).
- Run `supabase_migration.sql` to create the `reminder_settings` and `session_reminders` tables.
- Deploy the Worker and set up Meta credentials/templates following
  [workers/whatsapp-reminders/README.md](workers/whatsapp-reminders/README.md).
