-- Taking the send lock counts as activity, so the idle sweep never deletes a session
-- that is answering a question (e.g. a reopened conversation idle for 30+ minutes).
create or replace function public.try_lock_conversation(p_conversation_id uuid, p_seconds int)
returns boolean
language sql security invoker set search_path = ''
as $$
  with locked as (
    update public.conversations
       set locked_until = now() + make_interval(secs => p_seconds),
           last_active_at = now()
     where id = p_conversation_id
       and (locked_until is null or locked_until < now())
    returning 1
  )
  select exists (select 1 from locked);
$$;
