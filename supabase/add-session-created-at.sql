-- Leave historical creation dates unknown; only new rows get a timestamp.
alter table public.therapy_sessions add column if not exists created_at timestamptz;
alter table public.therapy_sessions alter column created_at set default now();

notify pgrst, 'reload schema';
