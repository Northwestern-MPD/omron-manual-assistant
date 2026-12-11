-- This project does not grant table access to signed-in users by default.
-- Grant only what the app needs; row-level security still limits each patient to their own rows.
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.conversations to authenticated;
grant select, insert on public.messages to authenticated;
-- redaction_failures: no grant to authenticated or anon (service role only).
