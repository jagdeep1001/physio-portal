-- Preserve historical payment interpretation for existing sessions.
alter table public.therapy_sessions
  add column if not exists payment_tracked boolean not null default false;

notify pgrst, 'reload schema';
