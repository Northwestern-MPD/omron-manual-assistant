-- Agent sessions whose deletion failed after the patient deleted their history.
-- The idle-session sweep retries these. Service role only: no grants, no policies.
create table public.orphan_sessions (
  session_id text primary key,
  created_at timestamptz not null default now()
);
alter table public.orphan_sessions enable row level security;
