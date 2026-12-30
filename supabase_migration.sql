-- ═══════════════════════════════════════════════════════════
--  PhysioCare Portal — Supabase Database Migration
--  Run this in: Supabase Dashboard → SQL Editor → New Query
-- ═══════════════════════════════════════════════════════════

create extension if not exists "pgcrypto";

-- ── Enums (safe create) ────────────────────────────────────
do $$ begin
  create type user_role as enum ('admin', 'staff');
exception when duplicate_object then null; end $$;

do $$ begin
  create type staff_status as enum ('pending', 'active', 'inactive');
exception when duplicate_object then null; end $$;

do $$ begin
  create type session_status as enum ('scheduled', 'completed', 'cancelled', 'no_show');
exception when duplicate_object then null; end $$;

do $$ begin
  create type session_type as enum ('clinic', 'home');
exception when duplicate_object then null; end $$;

do $$ begin
  create type therapy_level as enum ('basic', 'rehab', 'advance');
exception when duplicate_object then null; end $$;

do $$ begin
  create type gender_type as enum ('Female', 'Male', 'Other');
exception when duplicate_object then null; end $$;

-- ── clinics ────────────────────────────────────────────────
create table if not exists clinics (
  id      uuid primary key default gen_random_uuid(),
  name    text not null,
  address text not null default '',
  phone   text not null default '',
  active  boolean not null default true
);

-- ── profiles (staff / admins) ──────────────────────────────
-- NOTE: password is stored as plain text here for simplicity.
-- Replace with pgcrypto hashing for production.
create table if not exists profiles (
  id        uuid primary key default gen_random_uuid(),
  name      text not null,
  email     text not null unique,
  password  text not null default '',
  phone     text not null default '',
  role      user_role not null default 'staff',
  title     text not null default '',
  clinic_id uuid references clinics(id) on delete set null,
  status    staff_status not null default 'pending'
);

-- ── patients ───────────────────────────────────────────────
create table if not exists patients (
  id                 uuid primary key default gen_random_uuid(),
  clinic_id          uuid references clinics(id) on delete set null,
  salutation         text not null default '',
  primary_doctor_id  uuid references profiles(id) on delete set null,
  created_by_staff_id uuid references profiles(id) on delete set null,
  name               text not null,
  phone              text not null default '',
  date_of_birth      date,
  age                integer,
  age_months         integer check (age_months between 0 and 11),
  occupation         text not null default '',
  gender             gender_type not null default 'Female',
  address            text not null default '',
  diagnosis          text not null default '',
  referral_source    text not null default '',
  emergency_contact  text not null default '',
  notes              text not null default '',
  signs              text not null default '',
  symptoms           text not null default '',
  patient_history    text not null default '',
  case_type          text not null default '',
  condition          text not null default '',
  complications      text not null default '',
  surgeries          text not null default '',
  active             boolean not null default true,
  reports            jsonb not null default '[]',
  home_visit_details jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- ── therapy_sessions ───────────────────────────────────────
create table if not exists therapy_sessions (
  id                uuid primary key default gen_random_uuid(),
  patient_id        uuid not null references patients(id) on delete cascade,
  clinic_id         uuid references clinics(id) on delete set null,
  scheduled_at      timestamptz not null,
  created_at        timestamptz default now(),
  therapy_type      text not null default '',
  combined_therapies jsonb,
  session_type      session_type not null default 'clinic',
  therapy_level     therapy_level not null default 'basic',
  assigned_staff_id uuid references profiles(id) on delete set null,
  status            session_status not null default 'scheduled',
  completed_at      timestamptz,
  notes             text not null default '',
  treatment_notes   text not null default '',
  payment_tracked   boolean not null default false,
  amount_collected  numeric(10,2)
);

alter table therapy_sessions add column if not exists combined_therapies jsonb;
alter table therapy_sessions add column if not exists created_at timestamptz;
alter table therapy_sessions alter column created_at set default now();
alter table therapy_sessions add column if not exists payment_tracked boolean not null default false;

create table if not exists patient_payments (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references patients(id) on delete cascade,
  clinic_id   uuid references clinics(id) on delete set null,
  paid_at     timestamptz not null,
  amount      numeric(12, 2) not null default 0,
  method      text not null default 'Cash',
  notes       text not null default '',
  allocations jsonb not null default '[]',
  created_at  timestamptz not null default now()
);

create table if not exists staff_attendance (
  id              uuid primary key default gen_random_uuid(),
  staff_id        uuid not null references profiles(id) on delete cascade,
  clinic_id       uuid references clinics(id) on delete set null,
  attendance_date date not null,
  slot            text not null check (slot in ('morning', 'evening')),
  status          text not null check (status in ('present', 'absent')) default 'absent',
  notes           text not null default '',
  updated_by      uuid references profiles(id) on delete set null,
  updated_at      timestamptz not null default now(),
  unique (staff_id, attendance_date, slot)
);

-- ── Row-Level Security ─────────────────────────────────────
alter table clinics          enable row level security;
alter table profiles         enable row level security;
alter table patients         enable row level security;
alter table therapy_sessions enable row level security;
alter table patient_payments enable row level security;
alter table staff_attendance enable row level security;

-- Drop & recreate policies (safe re-run)
do $$ declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where tablename in ('clinics','profiles','patients','therapy_sessions','patient_payments','staff_attendance')
  loop
    execute format('drop policy if exists %I on %I', r.policyname, r.tablename);
  end loop;
end $$;

create policy "allow_all_clinics"          on clinics          for all using (true) with check (true);
create policy "allow_all_profiles"         on profiles         for all using (true) with check (true);
create policy "allow_all_patients"         on patients         for all using (true) with check (true);
create policy "allow_all_therapy_sessions" on therapy_sessions for all using (true) with check (true);
create policy "allow_all_patient_payments" on patient_payments for all using (true) with check (true);
create policy "allow_all_staff_attendance" on staff_attendance for all using (true) with check (true);

-- ── Indexes ────────────────────────────────────────────────
create index if not exists idx_patients_clinic    on patients(clinic_id);
create index if not exists idx_sessions_patient   on therapy_sessions(patient_id);
create index if not exists idx_sessions_clinic    on therapy_sessions(clinic_id);
create index if not exists idx_sessions_scheduled on therapy_sessions(scheduled_at);
create index if not exists idx_patient_payments_patient on patient_payments(patient_id);
create index if not exists idx_patient_payments_paid_at on patient_payments(paid_at);
create index if not exists idx_profiles_clinic    on profiles(clinic_id);
create index if not exists idx_staff_attendance_date on staff_attendance(attendance_date);
create index if not exists idx_staff_attendance_staff on staff_attendance(staff_id);
create index if not exists idx_staff_attendance_clinic on staff_attendance(clinic_id);

-- ── Seed: initial admin account ────────────────────────────
-- Login:  admin@physiocare.local  /  admin123
-- Change this password after first login via the Staff page.
insert into profiles (name, email, password, phone, role, title, clinic_id, status)
values (
  'Admin',
  'admin@physiocare.local',
  'admin123',
  '',
  'admin',
  'Clinic Administrator',
  null,
  'active'
)
on conflict (email) do nothing;

-- ── Add signs/symptoms columns to existing DB (safe, idempotent) ────────────
alter table patients add column if not exists signs     text not null default '';
alter table patients add column if not exists symptoms  text not null default '';
alter table patients add column if not exists salutation text not null default '';
alter table patients add column if not exists primary_doctor_id uuid references profiles(id) on delete set null;
alter table patients add column if not exists created_by_staff_id uuid references profiles(id) on delete set null;
alter table patients add column if not exists patient_history text not null default '';
alter table patients add column if not exists case_type       text not null default '';
alter table patients add column if not exists condition       text not null default '';
alter table patients add column if not exists age             integer;
alter table patients add column if not exists age_months      integer check (age_months between 0 and 11);
alter table patients add column if not exists occupation      text not null default '';
alter table patients add column if not exists created_at      timestamptz not null default now();
alter table patients add column if not exists updated_at      timestamptz not null default now();

-- ── Allow home-visit patients/sessions without clinic assignment ────────────
alter table patients alter column clinic_id drop not null;
alter table therapy_sessions alter column clinic_id drop not null;

-- ── Clinic expenses ──────────────────────────────────────────────────────────
create table if not exists clinic_expenses (
  id            uuid primary key default gen_random_uuid(),
  clinic_id     uuid not null references clinics(id) on delete cascade,
  category      text not null,
  amount        numeric(12, 2) not null default 0,
  date          date not null,
  recurrence    text not null default 'one-time',
  notes         text not null default '',
  created_at    timestamptz not null default now()
);

-- ── Equipment & tools ────────────────────────────────────────────────────────
create table if not exists equipment (
  id             uuid primary key default gen_random_uuid(),
  clinic_id      uuid not null references clinics(id) on delete cascade,
  name           text not null,
  category       text not null,
  purchase_date  date,
  purchase_cost  numeric(12, 2),
  quantity       numeric(12, 2) not null default 1,
  unit_price     numeric(12, 2),
  minimum_quantity numeric(12, 2) not null default 0,
  details        text not null default '',
  condition      text not null default 'Good',
  serial_number  text not null default '',
  notes          text not null default '',
  created_at     timestamptz not null default now()
);

alter table equipment add column if not exists quantity numeric(12, 2) not null default 1;
alter table equipment add column if not exists unit_price numeric(12, 2);
alter table equipment add column if not exists minimum_quantity numeric(12, 2) not null default 0;
alter table equipment add column if not exists details text not null default '';

-- ── RLS for expenses & equipment ───────────────────────────────────────────
alter table clinic_expenses enable row level security;
alter table equipment       enable row level security;

do $$ declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where tablename in ('clinic_expenses', 'equipment')
  loop
    execute format('drop policy if exists %I on %I', r.policyname, r.tablename);
  end loop;
end $$;

create policy "allow_all_clinic_expenses" on clinic_expenses for all using (true) with check (true);
create policy "allow_all_equipment"       on equipment       for all using (true) with check (true);

create index if not exists idx_clinic_expenses_clinic on clinic_expenses(clinic_id);
create index if not exists idx_clinic_expenses_date   on clinic_expenses(date);
create index if not exists idx_equipment_clinic       on equipment(clinic_id);

-- Ensure API roles can read/write (required for edit/delete via anon key)
grant all on clinic_expenses to anon, authenticated, service_role;
grant all on equipment       to anon, authenticated, service_role;
grant all on staff_attendance to anon, authenticated, service_role;

-- ── WhatsApp reminder settings ───────────────────────────────────────────────
-- Behavior config only (no secrets). A single row with clinic_id = null is the
-- global default; rows with a clinic_id override the global for that clinic.
create table if not exists reminder_settings (
  id               uuid primary key default gen_random_uuid(),
  clinic_id        uuid references clinics(id) on delete cascade,
  enabled          boolean not null default false,
  lead_hours       numeric(4, 2) not null default 2,
  include_location boolean not null default true,
  updated_at       timestamptz not null default now()
);

-- Enforce a single global row (clinic_id null) and one row per clinic.
create unique index if not exists idx_reminder_settings_global
  on reminder_settings ((clinic_id is null)) where clinic_id is null;
create unique index if not exists idx_reminder_settings_clinic
  on reminder_settings (clinic_id) where clinic_id is not null;

-- ── WhatsApp reminder send log (dedupe + audit) ──────────────────────────────
create table if not exists session_reminders (
  id                  uuid primary key default gen_random_uuid(),
  session_id          uuid not null unique references therapy_sessions(id) on delete cascade,
  status              text not null default 'sent',
  to_phone            text not null default '',
  provider_message_id text not null default '',
  error               text not null default '',
  sent_at             timestamptz not null default now()
);

alter table reminder_settings enable row level security;
alter table session_reminders enable row level security;

do $$ declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where tablename in ('reminder_settings', 'session_reminders')
  loop
    execute format('drop policy if exists %I on %I', r.policyname, r.tablename);
  end loop;
end $$;

create policy "allow_all_reminder_settings" on reminder_settings for all using (true) with check (true);
create policy "allow_all_session_reminders" on session_reminders for all using (true) with check (true);

create index if not exists idx_session_reminders_session on session_reminders(session_id);

grant all on reminder_settings to anon, authenticated, service_role;
grant all on session_reminders to anon, authenticated, service_role;

-- Seed the global default (disabled until credentials are configured).
insert into reminder_settings (clinic_id, enabled, lead_hours, include_location)
select null, false, 2, true
where not exists (select 1 from reminder_settings where clinic_id is null);

-- Refresh PostgREST/Supabase REST schema cache after adding columns.
notify pgrst, 'reload schema';
