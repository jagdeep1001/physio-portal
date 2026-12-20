-- Run after the combined_therapies migration and before deploying flexible scheduling.
alter table public.therapy_sessions add column if not exists problem text;
notify pgrst, 'reload schema';
