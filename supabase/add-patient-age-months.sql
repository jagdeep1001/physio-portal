alter table public.patients
  add column if not exists age_months integer check (age_months between 0 and 11);
