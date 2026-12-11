-- Omron BCM-500 Manual Assistant: app tables.
-- Every table uses row-level security so a patient can only ever see their own rows.
-- There is deliberately no column for raw (unredacted) patient text.

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  privacy_ack_at timestamptz
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title_redacted text not null default 'New conversation',
  managed_session_id text,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now()
);
create index conversations_user_id_idx on public.conversations (user_id, last_active_at desc);
create index conversations_live_session_idx on public.conversations (last_active_at)
  where managed_session_id is not null;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content_redacted text not null,
  triage_level text check (triage_level in ('emergency', 'urgent', 'out_of_scope', 'in_manual')),
  created_at timestamptz not null default now()
);
create index messages_conversation_id_idx on public.messages (conversation_id, created_at);

-- Counts only. No text, no user id.
create table public.redaction_failures (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  stage text not null check (stage in ('redactor_missing', 'redactor_error', 'scrub_reject'))
);

alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.redaction_failures enable row level security; -- no policies: service role only

create policy "own profile" on public.profiles
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "own conversations" on public.conversations
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "own messages" on public.messages
  for all to authenticated
  using (exists (
    select 1 from public.conversations c
    where c.id = messages.conversation_id and c.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.conversations c
    where c.id = messages.conversation_id and c.user_id = (select auth.uid())
  ));

-- A profile row for every new sign-up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Saves one exchange (both redacted texts) atomically. Runs as the caller, so RLS applies.
create function public.save_turn(p_conversation_id uuid, p_user_text text, p_assistant_text text, p_level text)
returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  insert into public.messages (conversation_id, role, content_redacted, triage_level)
  values (p_conversation_id, 'user', p_user_text, p_level),
         (p_conversation_id, 'assistant', p_assistant_text, p_level);
  update public.conversations set last_active_at = now() where id = p_conversation_id;
end;
$$;
revoke execute on function public.save_turn(uuid, text, text, text) from public, anon;
grant execute on function public.save_turn(uuid, text, text, text) to authenticated;

-- Takes the per-conversation send lock if it is free or expired.
create function public.try_lock_conversation(p_conversation_id uuid, p_seconds int)
returns boolean
language sql security invoker set search_path = ''
as $$
  with locked as (
    update public.conversations
       set locked_until = now() + make_interval(secs => p_seconds)
     where id = p_conversation_id
       and (locked_until is null or locked_until < now())
    returning 1
  )
  select exists (select 1 from locked);
$$;
revoke execute on function public.try_lock_conversation(uuid, int) from public, anon;
grant execute on function public.try_lock_conversation(uuid, int) to authenticated;
