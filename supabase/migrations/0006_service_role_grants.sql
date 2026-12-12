-- This project grants no table privileges to service_role by default.
-- The server-only service client needs exactly these, and nothing on messages or profiles:
--   cleanup job: find idle conversations and clear their agent session id
--   leftover sessions after history deletion: record, list, remove
--   failure counter: add a row (stage only, never patient text)
grant select, update on public.conversations to service_role;
grant select, insert, update, delete on public.orphan_sessions to service_role;
grant insert on public.redaction_failures to service_role;
