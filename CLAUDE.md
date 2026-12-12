# Omron BCM-500 Manual Assistant

A patient asks questions about their Omron BCM-500 scale and gets safe answers drawn only from its manual. Design: `docs/superpowers/specs/`. Build plan: `docs/superpowers/plans/`. These docs are the source of truth.

@AGENTS.md

## Stack
- Next.js (App Router) + TypeScript + React + Tailwind CSS
- REST API routes as Vercel Functions (Node.js)
- Supabase: Auth + Postgres with row-level security (project `dbjwymrygelpqcayvqxr`)
- Claude Managed Agents: Manual Guide (`claude-sonnet-5-5`), Safety Triage and Redactor (`claude-haiku-5-5`)
- Vitest for tests. No OpenAI, no embeddings, no pgvector.

## Layout
- `app/` pages and `app/api/*` REST routes
- `lib/safety/` levels + fixed safety copy, emergency keywords, identifier scrub
- `lib/agents/` agent config and the Managed Agents wrapper
- `lib/chat/` per-message pipeline and stream encoding
- `lib/data/`, `lib/supabase/` all database access
- `agents/` system prompts; `manual/` cleaned manual files
- `scripts/` build-manual, setup-agents, update-agents, check, smoke, compare
- `supabase/migrations/` SQL
- `tests/unit/` unit tests; `tests/evals/` real-model safety and redaction sets, n8n comparison; `tests/visual/` screenshot script

## Commands
- `npm run dev`, `npm run build`
- `npm test` (unit tests, must stay green)
- `npm run test:evals` (real models; needs Claude access in `.env.local`)
- `npm run check` (confirms the Claude connection)
- `npm run build-manual`, `npm run setup-agents`, `npm run update-agents`

## Rules
- Test-first: write a failing test, watch it fail, then write the code.
- Never skip, delete or loosen a test to get to green.
- Raw patient text is never written to the database or to logs. Log ids, levels, timings and error codes only.
- Fixed safety copy (911 message, doctor line, customer care number) lives only in `lib/safety/levels.ts`.
- Back end is finished and tested before any front-end work.
- Secrets live in `.env.local` and Vercel env vars, never in the repo.
- `/docs` is always committed. Update the design and plan when a decision changes.
- Patient first: if a shortcut makes an answer less safe, less trustworthy or less private, don't take it.
