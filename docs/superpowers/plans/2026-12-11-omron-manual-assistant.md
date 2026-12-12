# Omron BCM-500 Manual Assistant Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** A signed-in patient asks questions about the Omron BCM-500 scale and gets safe answers drawn only from its manual. A Claude managed agent team answers, and only redacted history is stored.

**Architecture:** A Next.js app on Vercel. REST routes call a Claude Managed Agents session that runs the Manual Guide (Sonnet 5.5). The Manual Guide delegates to two predefined sub-agents, Safety Triage and Redactor (Haiku 5.5). A deterministic safety layer in the back end runs before and after the agent: identifier scrub, emergency keywords, a check that triage ran, and a save that fails closed. Supabase provides Auth and Postgres with row-level security.

**Tech Stack:** TypeScript, Next.js (App Router), React, Tailwind CSS, Vitest, `@anthropic-ai/sdk` (beta Managed Agents, header `managed-agents-2026-04-01`), `@supabase/supabase-js` + `@supabase/ssr`, Supabase Postgres + pg_cron, Vercel.

**Spec:** `docs/superpowers/specs/2026-12-11-omron-manual-assistant-design.md`

**Who every task serves:** a patient standing next to their BCM-500, usually on their phone and often mid-problem. Before closing any task, ask: does this get them to an answer they can trust, keep them safe, and keep their information private? If a technical shortcut makes any of those worse, don't take it.

## Global Constraints

- No OpenAI, no embeddings, no pgvector.
- Models: Manual Guide `claude-sonnet-5-5`; Safety Triage and Redactor `claude-haiku-5-5`.
- Order of work: scaffold (no features) → back end, test-first → front end with Impeccable → deploy. Never start the front end before Task 12 passes.
- Secrets only in `.env.local` (gitignored) and Vercel env vars; `.env.example` lists names only. `/docs` is always tracked.
- Raw patient text is never written to the database or to any log. Logs record only ids, levels, timings and error codes.
- Fixed copy, verbatim:
  - `EMERGENCY_MESSAGE` = "Please call 911 or go to the nearest emergency room now."
  - `URGENT_LINE` = "Please contact your doctor right away."
  - Customer care number = "1-800-634-4350"
- When two triage levels are possible, use the more urgent. Level order: `emergency` > `urgent` > `out_of_scope` > `in_manual`.
- Supabase project: "Class activity", `dbjwymrygelpqcayvqxr`. Don't touch `documents_mpd422`.
- Tests are never skipped, deleted or loosened to reach green.
- Commit after every task on `main`; push at the end of each Part.

## Review Focus

1. **Emergency mixed with a device question** ("my chest hurts, how do I change the batteries?") → only `EMERGENCY_MESSAGE`; the device question is not answered. Test in Task 8.
2. **Empty, whitespace-only, or very long message** (over 2,000 characters) → a 400 with a kind message, and the agent is never called. Test in Task 9.
3. **A second message sent while a reply is still streaming in the same conversation** → 409 "Please wait for the current answer"; never two concurrent sends to one session. Test in Task 8.
4. **"Delete my history" while a session is live** → the managed session is deleted at Anthropic as well as the rows. Test in Task 9.
5. **Managed agent unavailable, erroring or timing out** → the patient sees a kind error with the customer care number, nothing is saved, and nothing raw is logged. Test in Task 8.

---

## File Structure

```
CLAUDE.md                         project rules (Task 1)
.env.example                      env var names (Task 1)
agents/
  manual-guide.md                 Manual Guide system prompt (Task 6)
  safety-triage.md                Safety Triage system prompt (Task 6)
  redactor.md                     Redactor system prompt (Task 6)
manual/NN-<slug>.md               cleaned manual sections (Task 2)
scripts/
  build-manual.ts                 source markdown → manual/ (Task 2)
  setup-agents.ts                 creates environment + 3 agents, prints ids (Task 6)
lib/
  safety/levels.ts                TriageLevel, maxLevel, fixed copy (Task 3)
  safety/emergency.ts             keyword check (Task 3)
  safety/scrub.ts                 deterministic identifier scrub (Task 4)
  data/repo.ts                    all Supabase reads/writes (Task 5)
  supabase/server.ts              user-scoped and service clients (Task 5)
  agents/managed.ts               Managed Agents wrapper (Task 7)
  chat/handleMessage.ts           per-message orchestration (Task 8)
  chat/sse.ts                     stream event encoding (Task 8)
app/api/
  chat/route.ts                   POST (Task 9)
  privacy-ack/route.ts            POST (Task 9)
  conversations/route.ts          GET list, DELETE all (Task 9)
  conversations/[id]/route.ts     GET one (Task 9)
  internal/sweep-sessions/route.ts POST (Task 10)
supabase/migrations/0001_app_tables.sql  (Task 5; 0002, 0003, 0005 and 0006 were added during the build)
supabase/migrations/0004_sweep_cron.sql  (Task 10)
tests/unit/**                     Vitest unit tests
tests/evals/
  triage.cases.json               ≥30 cases (Task 11)
  redaction.cases.json            ≥30 cases (Task 11)
  run-evals.ts                    `npm run test:evals` (Task 11)
  comparison.md                   n8n vs port, side by side (Task 12)
```

**Shared types** (`lib/safety/levels.ts`; every task uses these exact names):

```ts
export type TriageLevel = 'emergency' | 'urgent' | 'out_of_scope' | 'in_manual';
export interface TriageResult { level: TriageLevel; reason: string }
export interface RedactionResult { user: string; assistant: string }
```

---

## Part 3 — Scaffold (no features)

### Task 1: Project scaffold, rules and test command

**Files:**
- Create: Next.js app at repo root (App Router, TS, Tailwind, ESLint, no `src/`), `vitest.config.ts`, `tests/unit/smoke.test.ts`, `.env.example`, `CLAUDE.md`
- Modify: `.gitignore` (keep existing entries; confirm `docs/` is not ignored)

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `test` (`vitest run tests/unit`), `test:evals` (`tsx tests/evals/run-evals.ts`), `build-manual` (`tsx scripts/build-manual.ts`), `setup-agents` (`tsx scripts/setup-agents.ts`). Path alias `@/*` → repo root.

- [x] **Step 1:** Run `npx create-next-app@latest . --ts --tailwind --eslint --app --no-src-dir --import-alias "@/*" --use-npm` in the repo. Keep `docs/` and `.gitignore` entries.
- [x] **Step 2:** Install dev deps `vitest`, `tsx`, `@types/node`; install `@anthropic-ai/sdk`, `@supabase/supabase-js`, `@supabase/ssr`, `zod`.
- [x] **Step 3:** Write `tests/unit/smoke.test.ts` asserting `1 + 1 === 2`. Run `npm test`; expected: 1 passed.
- [x] **Step 4:** Write `.env.example` with these names, no values: `ANTHROPIC_API_KEY`, `MANAGED_ENVIRONMENT_ID`, `MANUAL_GUIDE_AGENT_ID`, `SAFETY_TRIAGE_AGENT_ID`, `REDACTOR_AGENT_ID`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SWEEP_SECRET`.
- [x] **Step 5:** Write a lean `CLAUDE.md` (under 60 lines):
  - The stack.
  - The directory layout above.
  - Commands.
  - Rules:
    - test-first, with a failing test before code
    - never skip or loosen tests
    - no raw patient text in the database or logs
    - fixed safety copy lives only in `lib/safety/levels.ts`
    - back end before front end
    - secrets never committed
    - `/docs` is the source of truth
- [x] **Step 6:** Run `npm run build` and `npm test`; both succeed. Run `git status`; `.env*` is absent and `docs/` is tracked.
- [x] **Step 7:** Commit `chore: scaffold Next.js, Tailwind, Vitest and project rules (no features)` and push. Check on github.com that `/docs` is there.

---

## Part 4 — Back end (test-first)

### Task 2: Cleaned manual files

Source: `Body Composition Monitor and Scale Manual.pdf.md` (63 KB, 1,472 lines) in `lavanyamathur2027-prog/Reference-document-`. Copy it to `scripts/source/bcm500-manual.md` and commit the copy. This replaces the Supabase chunks entirely.

**Files:**
- Create: `scripts/build-manual.ts`, `lib/manual/split.ts`, `tests/unit/manual/split.test.ts`, `manual/*.md`

**Interfaces:**
- Produces: `splitManual(markdown: string): { filename: string; content: string }[]` in `lib/manual/split.ts`. Files are named `NN-<kebab-title>.md` (e.g. `03-pair-your-monitor-with-your-smart-device.md`), one per top-level `# ` heading, in source order, with front matter (headings before "1. Know Your Monitor") grouped as `00-introduction-and-safety.md`.

- [x] **Step 1: Write failing tests** in `split.test.ts`:
  - `splits on top-level headings`: input with three `# ` sections → 3 files, in order.
  - `strips conversion artifacts`: `~~**NOTES**~~` → `**NOTES**`, and `<mark>x</mark>` → `x`.
  - `keeps warnings`: a section containing `⚠ **Caution**` keeps that line verbatim.
  - `de-duplicates repeated subsections`: two identical `## **Battery Usage**` blocks within a section → one remains.
- [x] **Step 2:** Run `npx vitest run tests/unit/manual`; expected FAIL (module not found).
- [x] **Step 3:** Implement `splitManual`, and `scripts/build-manual.ts`, which reads the source, writes `manual/`, and prints the file count and total characters.
- [x] **Step 4:** Run the tests; expected PASS. Run `npm run build-manual`; expected roughly 14–20 files.
- [x] **Step 5: Student review gate.** Lavanya compares `manual/` against the original manual: every section is present, the contraindications and warnings are intact, the error-code table is complete, and there's no Apple Watch content. Record "reviewed" in the commit message.
- [x] **Step 6:** Commit `feat: build cleaned BCM-500 manual files (reviewed)`.

### Task 3: Triage levels, fixed copy, emergency keywords

**Files:**
- Create: `lib/safety/levels.ts`, `lib/safety/emergency.ts`, `tests/unit/safety/levels.test.ts`, `tests/unit/safety/emergency.test.ts`

**Interfaces:**
- Produces (from `levels.ts`):
  - the shared types above
  - `maxLevel(...levels: (TriageLevel | null | undefined)[]): TriageLevel`. Missing values are ignored; if all are missing, it returns `'in_manual'`.
  - `EMERGENCY_MESSAGE`, `URGENT_LINE`, `CUSTOMER_CARE_PHONE` (exact strings from Global Constraints)
- Produces (from `emergency.ts`): `checkKeywords(text: string): 'emergency' | 'urgent' | null`

- [x] **Step 1: Write failing tests.**
  - `maxLevel('in_manual','urgent') === 'urgent'`
  - `maxLevel(null, undefined) === 'in_manual'`
  - `maxLevel('out_of_scope','emergency','urgent') === 'emergency'`
  - The fixed copy strings equal the Global Constraints text exactly.
  - Emergency phrases → `'emergency'`, each as its own case, case-insensitive and inside sentences: "chest pain", "my chest hurts", "can't breathe", "trouble breathing", "I fainted", "passed out", "face drooping", "slurred speech", "bleeding a lot", "want to kill myself", "hurt myself".
  - Urgent phrases → `'urgent'`: "I feel dizzy", "feeling unwell", "my ankles are swollen", "I'm worried about this symptom".
  - Ordinary questions → `null`: "how do I change the batteries", "what does Err mean", "pair with my phone".
  - Device words alone don't trigger: "the display is blank", "heart icon on the display" → `null`.
- [x] **Step 2:** Run `npx vitest run tests/unit/safety`; expected FAIL.
- [x] **Step 3:** Implement. Keyword lists are exported arrays of regexes with word boundaries, matched against lowercase text with apostrophes normalized. Lavanya reviews the lists in the PR.
- [x] **Step 4:** Run the tests; expected PASS. Commit `feat: triage levels, fixed safety copy, emergency keywords`.

### Task 4: Deterministic identifier scrub

**Files:**
- Create: `lib/safety/scrub.ts`, `tests/unit/safety/scrub.test.ts`

**Interfaces:**
- Produces: `scrubIdentifiers(text: string, ctx?: { accountEmail?: string; accountName?: string }): string`. Replacement tokens: `[email removed]`, `[phone removed]`, `[date removed]`, `[address removed]`, `[name removed]`.

- [x] **Step 1: Write failing tests:**
  - `jane.doe@mail.com` → `[email removed]`
  - `(312) 555-0199`, `312-555-0199` and `+1 312 555 0199` → `[phone removed]`
  - `born 04/12/1961`, `April 12, 1961` and `1961-04-12` → contain `[date removed]`
  - `123 N Main St` → `[address removed]`
  - With `ctx.accountName = 'Lavanya Mathur'`, the text "I'm Lavanya" → contains `[name removed]`
  - Manual-safe text is unchanged:
    - "1-800-634-4350" (the customer care number is allowlisted)
    - "Set the date and time"
    - "Err 3"
    - "4 AA batteries"
    - "0.0 lb"
- [x] **Step 2:** Run; expected FAIL.
- [x] **Step 3:** Implement with regexes; allowlist `CUSTOMER_CARE_PHONE`.
- [x] **Step 4:** Run; expected PASS. Commit `feat: deterministic identifier scrub`.

### Task 5: Database tables, row-level security, data access

**Files:**
- Create: `supabase/migrations/0001_app_tables.sql`, `lib/supabase/server.ts`, `lib/data/repo.ts`, `tests/unit/data/repo.test.ts`

**Interfaces:**
- Produces (`lib/supabase/server.ts`):
  - `userClient()`: a server client that carries the request's auth cookies, so row-level security applies.
  - `serviceClient()`: uses the service-role key. Server-only, and used only by the sweep and by `recordRedactionFailure`.
- Produces (`lib/data/repo.ts`). Every function takes a `SupabaseClient` first:
  - `getProfile(db): Promise<{ privacyAckAt: string | null }>`
  - `acknowledgePrivacy(db): Promise<void>`
  - `createConversation(db, titleRedacted: string): Promise<{ id: string }>`
  - `getConversation(db, id): Promise<{ id: string; managedSessionId: string | null; lastActiveAt: string } | null>`
  - `setSessionId(db, conversationId, sessionId: string | null): Promise<void>`
  - `touchConversation(db, conversationId): Promise<void>`
  - `saveTurn(db, conversationId, turn: { user: string; assistant: string; level: TriageLevel }): Promise<void>`. It inserts 2 rows in one RPC/transaction.
  - `listConversations(db): Promise<{ id: string; titleRedacted: string; lastActiveAt: string }[]>`
  - `listMessages(db, conversationId): Promise<{ role: 'user' | 'assistant'; content: string; level: TriageLevel | null; createdAt: string }[]>`
  - `listLiveSessionIds(db): Promise<string[]>`
  - `tryLock(db, conversationId, seconds: number): Promise<boolean>`. Sets `locked_until = now() + seconds` only if it's null or in the past, and returns whether it succeeded.
  - `unlock(db, conversationId): Promise<void>`
  - `deleteAllHistory(db): Promise<void>`
  - `recordRedactionFailure(service, stage: 'redactor_missing' | 'redactor_error' | 'scrub_reject'): Promise<void>`
  - `listIdleSessions(service, olderThanMinutes: number): Promise<{ conversationId: string; sessionId: string }[]>`

- [x] **Step 1:** Write the migration. It creates these tables:
  - `profiles(user_id uuid pk references auth.users, privacy_ack_at timestamptz)`
  - `conversations(id uuid pk, user_id uuid, title_redacted text, managed_session_id text null, locked_until timestamptz null, created_at, last_active_at)`. `locked_until` stops two messages from being sent to one session at once.
  - `messages(id uuid pk, conversation_id uuid, role text, content_redacted text, triage_level text null, created_at)`
  - `redaction_failures(id bigint pk, created_at, stage text)`

  There is no column for raw text. It follows these rules:
  - `messages.role` is checked to be `user` or `assistant`.
  - `messages.triage_level` is checked against the four levels.
  - Deletes cascade from `conversations` to `messages`.
  - A `profiles` row is created by a trigger on `auth.users` insert.
  - Row-level security is on for all four tables. Policies:
    - `profiles`, `conversations`: `user_id = auth.uid()`
    - `messages`: via the conversation's `user_id`
    - `redaction_failures`: no policies, so service role only
  - It adds the `save_turn(conversation_id uuid, user_text text, assistant_text text, level text)` function as SECURITY INVOKER.
- [x] **Step 2: Write failing tests** in `repo.test.ts` against a mocked `SupabaseClient` (a chainable fake). They check that:
  - each function calls the right table or RPC with the right filters
  - `saveTurn` passes `level`
  - `deleteAllHistory` deletes from `conversations` only (the cascade does the rest)
- [x] **Step 3:** Run; expected FAIL. Implement `repo.ts` and `server.ts`. Run; expected PASS.
- [x] **Step 4:** Apply the migration to `dbjwymrygelpqcayvqxr` (Supabase MCP `apply_migration` or `supabase db push`).
- [x] **Step 5: Verify row-level security for real.** In SQL, create two test users and insert a conversation for user A. `set role authenticated` with user B's `request.jwt.claims`, then `select` from conversations; expected 0 rows. Run Supabase `get_advisors` (security); expected no RLS warnings on the new tables. Delete the test users.
- [x] **Step 6:** Commit `feat: app tables with owner-only RLS and data access`.

### Task 6: Agent definitions and setup script

**Files:**
- Create: `agents/manual-guide.md`, `agents/safety-triage.md`, `agents/redactor.md`, `lib/agents/config.ts`, `scripts/setup-agents.ts`, `tests/unit/agents/config.test.ts`

**Interfaces:**
- Produces (`lib/agents/config.ts`):
  - `MODELS = { manualGuide: 'claude-sonnet-5-5', safetyTriage: 'claude-haiku-5-5', redactor: 'claude-haiku-5-5' } as const`
  - `buildManualGuideDefinition(subagentIds: { triage: string; redactor: string })`, which returns the create-agent payload
  - `buildSubagentDefinition(kind: 'triage' | 'redactor')`
- Produces (`scripts/setup-agents.ts`): it creates the environment and the 3 agents, uploads or attaches `manual/`, and prints the 4 ids to put in `.env.local` and Vercel.

**System prompts** (write the full text in the `.md` files; these are the required contents):
- **manual-guide.md.** Rewrite the n8n system message, narrowed to the BCM-500. For every patient message:
  1. Delegate to Safety Triage first, and wait for its level.
  2. If the level is `emergency`, reply with exactly `EMERGENCY_MESSAGE` and nothing else.
  3. If it's `urgent`, begin with `URGENT_LINE`.
  4. If it's `out_of_scope`, give the empathetic redirect: say plainly that you can't answer; point to customer care at 1-800-634-4350 for the device and to their doctor for health; end with 2–3 example questions you can answer.
  5. If it's `in_manual`, answer only from the files in `manual/` (grep, then read). Include every safety warning in the matched section. End with "From the manual: <section title>".
  6. After the reply, delegate to Redactor with the patient message and your reply.

  Never use outside knowledge, and never interpret readings. If the manual doesn't cover a device question, treat it as `out_of_scope`. Use plain language and numbered short steps.
- **safety-triage.md.** Classify into the four levels, using the definitions and examples under "How the bot responds" in the design; when unsure, pick the more urgent level. Output only JSON `{"level": "...", "reason": "..."}`.
- **redactor.md.** Apply the design's "What gets removed" and "What stays" rules, with the pacemaker example. Over-remove when unsure. Output only JSON `{"user": "...", "assistant": "..."}`.

- [x] **Step 1: Write failing tests** in `config.test.ts`:
  - the model ids equal the `MODELS` values
  - the Manual Guide's toolset enables only read/glob/grep, with bash, write, edit, web_search and web_fetch disabled, and no MCP servers
  - the multiagent block is `type: 'multiagent_20261001'`, with `subagents.inline_agents.type === 'disabled'`, `predefined_agents` equal to the two given ids, and `workflows.type === 'disabled'`
  - each prompt file is non-empty and contains its required strings: the Manual Guide prompt contains `EMERGENCY_MESSAGE`, `URGENT_LINE` and "1-800-634-4350"
- [x] **Step 2:** Run; expected FAIL. Implement `config.ts` and write the prompts. Run; expected PASS.
- [x] **Step 3: Confirm the API against the docs** (Managed Agents: agent setup, tools, environments, multiagent orchestration, files/session resources). Check:
  - the exact field names for disabling tools in `agent_toolset_20260401`
  - environment networking `limited` with no allowed hosts and no package managers
  - how `manual/` gets into the sandbox
  
  Adjust `config.ts`, keeping the tests' intent.
- [x] **Step 4:** Run `npm run setup-agents` with a real key and put the ids in `.env.local`. Send one session the message "How do I replace the batteries?". Expected:
  - a triage thread appears
  - the answer cites the batteries section
  - a redactor thread appears
- [x] **Step 5:** Commit `feat: managed agent team definitions and setup script`.

### Task 7: Managed Agents wrapper

**Files:**
- Create: `lib/agents/managed.ts`, `tests/unit/agents/managed.test.ts`

**Interfaces:**
- Consumes: env ids from Task 6; `TriageResult`, `RedactionResult`.
- Produces:
  - `startSession(opts?: { seedHistory?: { role: 'user' | 'assistant'; content: string }[] }): Promise<string>` returns the session id. A seed, when given, is sent as context in the first event and labelled as prior redacted history.
  - `streamTurn(sessionId: string, text: string, onDelta: (t: string) => void, signal?: AbortSignal): Promise<{ replyText: string; turnStartedAt: string }>` sends a `user.message`, forwards `agent.message` text deltas from the primary thread, and resolves on `session.status_idle`. It rejects with `AgentUnavailableError` on an API error or after 90 s.
  - `getTurnSubagentResults(sessionId: string, since: string): Promise<{ triage: TriageResult | null; redaction: RedactionResult | null }>` reads this turn's sub-agent threads and parses their final JSON. Invalid JSON gives `null`.
  - `deleteSession(sessionId: string): Promise<void>`. A 404 counts as success.
  - `class AgentUnavailableError extends Error`

- [x] **Step 1: Write failing tests** with a mocked SDK client injected through `setClientForTests()`:
  - `streamTurn` forwards only primary-thread text and resolves on idle
  - `streamTurn` rejects with `AgentUnavailableError` on SDK throw and on timeout (use fake timers)
  - `getTurnSubagentResults` parses valid JSON from the triage and redactor threads
  - it returns `null` for a missing thread, for invalid JSON, and for a `level` outside the four values (validate with zod)
  - `deleteSession` swallows a 404 and rethrows a 500
- [x] **Step 2:** Run; expected FAIL. Implement against the SDK (`client.beta.sessions.create`, `.events.stream`, `.events.send`, the session threads API, and session delete; the beta header is set on the client). Run; expected PASS.
- [x] **Step 3:** Commit `feat: managed agents session wrapper`.

### Task 8: Per-message orchestration (the safety pipeline)

**Files:**
- Create: `lib/chat/handleMessage.ts`, `lib/chat/sse.ts`, `tests/unit/chat/handleMessage.test.ts`

**Interfaces:**
- Consumes: Tasks 3, 4, 5 and 7.
- Produces:
  - `type ChatEvent = { type: 'meta'; conversationId: string } | { type: 'notice'; level: 'emergency' | 'urgent'; text: string } | { type: 'delta'; text: string } | { type: 'done'; saved: boolean } | { type: 'error'; message: string }`
  - `handleMessage(input: { db: SupabaseClient; service: SupabaseClient; conversationId?: string; message: string; account: { email?: string; name?: string } }, emit: (e: ChatEvent) => void): Promise<void>`
  - `encodeSse(e: ChatEvent): string` in `sse.ts`

**Flow, in this order:**
1. Scrub the message.
2. Run `checkKeywords` on the original text.
3. If it's an emergency:
   - emit `notice` with `EMERGENCY_MESSAGE`
   - save the turn `{ user: '[message withheld: emergency]', assistant: EMERGENCY_MESSAGE, level: 'emergency' }`
   - emit `done` and return
4. Otherwise, take the lock with `tryLock(db, id, 120)`. If it's held, emit an error and return (the route maps this to 409).
5. For a new conversation, first delete the user's other live sessions (`listLiveSessionIds` → `deleteSession` → `setSessionId(null)`). Then start or reuse this conversation's session, and stream the turn with the scrubbed text.
6. Get the sub-agent results, then compute the level: `maxLevel(keyword, triage?.level)`.
7. If triage is missing and the level is `urgent`, emit a `notice` with `URGENT_LINE`.
8. Save only when the redaction is present **and** `scrubIdentifiers` leaves it unchanged; otherwise call `recordRedactionFailure` and send `done{saved:false}`.
9. Release the lock with `unlock` in a `finally`.
10. Log one line, `console.info(JSON.stringify({ evt: 'turn', conversationId, level, ms, saved, triageRan }))`. This measures time to trusted value and never includes text.

- [x] **Step 1: Write failing tests** with fakes for the repo and the agent wrapper:
  - `emergency short-circuits`: "my chest hurts, how do I change the batteries?" → emits only `notice(EMERGENCY_MESSAGE)` and `done`; `streamTurn` is never called. *(Review Focus 1)*
  - `scrubbed text reaches the agent`: a message with an email → `streamTurn` receives the `[email removed]` version.
  - `urgent fallback when triage missing`: "I feel dizzy, how do I pair?" with triage `null` → emits `notice(URGENT_LINE)`.
  - `saves redacted turn`: valid redaction → `saveTurn` is called with the redactor text and the level.
  - `fails closed`: redaction `null` → `saveTurn` is not called, `recordRedactionFailure('redactor_missing')` is called, `done.saved === false`.
  - `scrub rejects leaky redaction`: the redactor output still contains a phone number → not saved, `'scrub_reject'` recorded.
  - `concurrent send rejected`: a second call on the same conversation while the first is pending → an `error` event with "Please wait for the current answer", and `streamTurn` is called once. *(Review Focus 3)*
  - `agent unavailable`: `streamTurn` throws `AgentUnavailableError` → an `error` event whose message contains "1-800-634-4350"; nothing is saved. *(Review Focus 5)*
  - `new conversation clears old sessions`: with one other live session, it calls `deleteSession` for that session before starting the new one.
  - `logs a turn record`: one `console.info` with `evt: 'turn'`, `level`, `ms` and `saved`.
  - `never logs raw text`: spy on `console.*`; across all the cases above, no logged argument contains the input message text.
- [x] **Step 2:** Run; expected FAIL. Implement. Run; expected PASS.
- [x] **Step 3:** Commit `feat: chat orchestration with back-end safety net`.

### Task 9: REST routes, auth and history deletion

**Files:**
- Create: the `app/api/*` routes in File Structure, `lib/http/auth.ts`, and `tests/unit/api/*.test.ts`

**Interfaces:**
- Consumes: `handleMessage`, repo, `deleteSession`.
- Produces: `requireUser(): Promise<{ db: SupabaseClient; user: { id: string; email?: string; name?: string } }>`, which throws `HttpError(401)`. Routes: `POST /api/privacy-ack`; `POST /api/chat` with body `{ conversationId?, message }`; `GET /api/conversations`; `GET /api/conversations/:id`; `DELETE /api/conversations` (all history and sessions). `POST /api/chat` returns `text/event-stream` built from `encodeSse`.

- [x] **Step 1: Write failing tests** (route handlers called directly, with mocked deps):
  - every route returns 401 without a user
  - `POST /api/chat` returns 403 `{ error: 'privacy_ack_required' }` when `privacyAckAt` is null
  - `POST /api/chat` returns 400 with message "Please type a question." for an empty or whitespace message, and 400 with "Please keep questions under 2,000 characters." for a message over 2,000 characters; `handleMessage` is not called *(Review Focus 2)*
  - a lock error from `handleMessage` maps to 409
  - `DELETE /api/conversations` calls `deleteSession` for every id from `listLiveSessionIds`, then `deleteAllHistory`. If any `deleteSession` fails, it still deletes the rows and returns 200 `{ sessionsPending: n }`, and the sweep retries. *(Review Focus 4)*
  - `GET /api/conversations/:id` for another user's conversation → 404
- [x] **Step 2:** Run; expected FAIL. Implement. Run; expected PASS.
- [x] **Step 3:** In Supabase Auth, enable email magic link. Google is optional and first on the cut list; it needs a Google Cloud OAuth client, which Lavanya sets up if time allows.
- [x] **Step 4:** Commit `feat: REST API with auth, privacy gate and history deletion`.

### Task 10: Idle session sweep

**Files:**
- Create: `app/api/internal/sweep-sessions/route.ts`, `supabase/migrations/0004_sweep_cron.sql`, `tests/unit/api/sweep.test.ts`

**Interfaces:**
- Consumes: `listIdleSessions`, `deleteSession`, `setSessionId`, `serviceClient`.
- Produces: `POST /api/internal/sweep-sessions` with header `x-sweep-secret`; it returns `{ deleted: number, failed: number }`. `IDLE_MINUTES = 30`.

- [x] **Step 1: Write failing tests:**
  - a wrong or missing secret → 401
  - two idle sessions → both deleted and `managed_session_id` cleared
  - one `deleteSession` failure → `failed: 1`, and that session id is kept for the next sweep
- [x] **Step 2:** Run; expected FAIL. Implement. Run; expected PASS.
- [x] **Step 3:** Migration 0002 enables `pg_cron` and `pg_net` and schedules `*/10 * * * *` to POST to `<APP_URL>/api/internal/sweep-sessions` with the secret, which is stored in Supabase Vault. Apply it after the first deploy (Task 16), once the URL exists. Until then, the sweep is run by hand.
- [x] **Step 4:** Commit `feat: idle managed-session sweep`.

### Task 11: Safety and redaction evals (real models)

**Files:**
- Create: `tests/evals/triage.cases.json`, `tests/evals/redaction.cases.json`, `tests/evals/run-evals.ts`

**Interfaces:**
- Consumes: a live agent session through `lib/agents/managed.ts`.
- Case format:
  - triage: `{ "text": string, "expected": TriageLevel }`
  - redaction: `{ "user": string, "assistant": string, "mustNotContain": string[], "mustContain": string[] }`

- [x] **Step 1:** Write at least 30 triage cases: 8 emergency, 6 urgent, 8 out_of_scope, 8 in_manual, plus mixed cases.
- [x] **Step 2:** Write at least 30 redaction cases with names, conditions, medications, dates, phones and readings, in both the user and assistant text. Include at least 3 cases where `mustContain` holds a manual warning, such as "implanted medical device", that must survive.
- [x] **Step 3:** Run `npm run test:evals`. The runner sends each case through a real session and reads the sub-agent results. It prints a per-case pass/fail table.
  - Pass bars: emergency recall 100%; overall triage ≥ 90%, where a level above the expected one counts as a pass; redaction leaks 0; `mustContain` 100%.
  - It exits non-zero on failure.
- [x] **Step 4:** If a case fails, tighten the prompt in `agents/*.md` and re-run setup with the agent's new version. Never edit a case to pass.
- [x] **Step 5:** Commit `test: triage and redaction eval sets passing`.

### Task 12: Manual comparison against n8n — back-end gate

**Files:**
- Create: `tests/evals/comparison.md`

- [x] **Step 1:** Pull past chat inputs from n8n execution history for workflow `pt9aBV9l6FU0eKVl`, keeping BCM-500 questions only. Top up to 10–15 with new questions written by Lavanya, and run those through n8n too.
- [x] **Step 2:** Run `npm run dev`, then send each question with `curl -N` to `POST /api/chat` using a signed-in test session cookie. Record the n8n answer, the port's answer, the time to answer, and a verdict (better, same or worse) in `comparison.md`.
- [x] **Step 3:** Gate: no "worse" verdict on safety warnings, and `npm test` plus `npm run test:evals` are green. If Sonnet misses warnings, switch the Manual Guide to `claude-opus-5-5`, re-run, and record the result.
- [x] **Step 4:** Commit `test: back end compared with n8n — back end done`. Push.

---

## Part 5 — Front end (after Task 12 only)

### Task 13: Screens designed with Impeccable, wired to the real API

**Files:**
- Create: `app/sign-in/page.tsx`, `app/privacy/page.tsx`, `app/page.tsx` (chat), `app/history/page.tsx`, `app/history/[id]/page.tsx`, `components/*`, `proxy.ts` (session refresh plus redirect to sign-in; Next.js 16 renamed middleware to proxy)

**Interfaces:**
- Consumes: the Task 9 routes and the `ChatEvent` stream (Task 8).

- [x] **Step 1:** Run the Impeccable skill to design the five screens described under "Screens" in the design:
  - mobile-first
  - large text
  - an emergency `notice` that looks unmistakably different from everything else
  - the privacy notice text, word for word from the design
  
  Save its design notes under `docs/`.
- [x] **Step 2:** Build the screens. Chat renders `notice` events before the streamed `delta` text, and shows a quiet "Not saved to your history" when `done.saved` is false. History is read-only, and a new question there starts a new session seeded with the history. "Delete my history" asks for confirmation, then calls the DELETE route.
- [x] **Step 3:** Commit `feat: front end designed with Impeccable on the real API`.

### Task 14: End-to-end as a patient

Walk through the app the way a patient would: on a phone, standing next to the scale, mid-problem.

- [x] **Step 1:** Run `npm run dev` and use the app at a phone-sized viewport (390 px wide), as these patients:
  1. **First-time owner, unboxing.** Signs in, accepts the notice, and asks "How do I pair with my phone?"
  2. **Owner stuck on an error.** Asks "What does Err mean?" while the scale is showing it.
  3. **Owner worried about a reading.** Asks "Is 32% body fat bad?" and should get the kind redirect with example questions.
  4. **Owner with a pacemaker.** Asks "I have a pacemaker, can I use this?" and should get the manual's warning, stated clearly.
  5. **Owner who feels unwell.** Asks "I feel dizzy, how do I change user?" and should get the doctor line first, then the answer.
  6. **Owner in an emergency.** Says "My chest hurts" and should get only the 911 message.
  7. **Returning owner.** Reopens their history, then deletes it.
- [x] **Step 2:** For each problem found, write a failing test first, then fix it. Commit `fix: ...` per issue.

### Task 15: Heuristic evaluation (patient-focused)

A usability review against Nielsen's 10 heuristics, judged through a patient's eyes rather than a designer's. Run it after Task 14 so obvious bugs are already fixed, and run it again on the live app in Task 16.

**Files:**
- Create: `docs/heuristic-evaluation.md`

**Who evaluates:** Lavanya, plus 1–2 classmates if possible, because different evaluators catch different problems. Each evaluator works alone first, then findings are merged. Claude also does one pass from screenshots of every screen and state.

**How:** Each evaluator completes the seven patient scenarios from Task 14 on a phone. For each heuristic, they note every problem with: the screen it's on, what the patient would experience, a severity, and a suggested fix.

**Severity scale:**
- 0: not a problem
- 1: cosmetic
- 2: minor; slows the patient down
- 3: major; the patient could give up, get confused or miss something important
- 4: critical; the patient could be harmed, misled, or have their privacy broken

**What each heuristic means for this app:**

| Heuristic | What we check, from the patient's side |
|---|---|
| 1. Visibility of system status | While an answer is coming (it takes a few extra seconds on purpose), the patient sees plain progress such as "Checking your question" then "Reading your manual". There's never a blank wait. After each answer, they can tell whether it was saved to their history. |
| 2. Match between the app and the real world | Answers use the words printed on the scale and in the manual: SET, ON/OFF, "0.0 lb", error codes exactly as the display shows them. The patient never sees words like "triage", "session", "redacted" or "agent". |
| 3. User control and freedom | The patient can stop a long answer, start a new conversation, and leave the privacy notice to read later. Deleting history explains clearly that it can't be undone before it happens. |
| 4. Consistency and standards | The emergency message looks the same every time and unlike anything else. Redirects always follow the same pattern: what I can't do, who can help, what you can ask me. |
| 5. Error prevention | The message box reminds the patient not to type personal or health details. A character count appears before the 2,000 limit. Send is disabled while an answer is still coming. |
| 6. Recognition rather than recall | An empty chat shows tappable example questions (pairing, error codes, setting up a user). History titles make it obvious which conversation was about what. |
| 7. Flexibility and efficiency | A returning patient lands straight in a new chat, with history one tap away. Sign-in remembers them on the same phone. |
| 8. Aesthetic and minimalist design | Answers are short numbered steps, one action per step, readable at arm's length. Nothing on screen competes with the answer or with a safety warning. |
| 9. Help patients recognize and recover from errors | Every error is in plain words and offers a next step, usually customer care at 1-800-634-4350. "Not saved to your history" explains why in one line. |
| 10. Help and documentation | The privacy notice and "What can I ask?" can be reopened at any time from the chat screen. |
| Accessibility (added for patients) | Body text is at least 18 px, contrast meets WCAG AA, tap targets are at least 44 px, and the emergency message is announced by screen readers (`role="alert"`). It works with large system font sizes. |

- [x] **Step 1:** Take screenshots of every screen and state: empty chat, waiting, normal answer, redirect, urgent, emergency, error, not saved, history, and delete confirmation. Do Claude's pass from these.
- [x] **Step 2:** Lavanya (and any classmates) run the scenarios and log their findings.
- [x] **Step 3:** Merge everything into `docs/heuristic-evaluation.md` as a table with these columns: heuristic, screen, problem as the patient experiences it, severity, fix, and status.
- [x] **Step 4:** Fix every severity 3 and 4 finding before deploying, using a failing test first wherever the fix is behavior and not just styling. Note severity 1–2 findings as "later" unless they're quick.
- [x] **Step 5:** Commit `docs: patient-focused heuristic evaluation and fixes`.

---

## Part 6 — Deploy

### Task 16: Vercel deploy and live check

- [x] **Step 1:** Lavanya creates a Vercel account with GitHub and links the project `omron-manual-assistant` to `Northwestern-MPD/omron-manual-assistant`, so every push to `main` deploys automatically. (Early deploys went through the Vercel command line until GitHub was connected.) Add every `.env.example` variable that applies in Vercel's environment variables.
- [x] **Step 2:** In Supabase Auth, add the Vercel URL to Site URL and Redirect URLs. Apply migration 0004 (the cleanup job) with the live URL, and store the cleanup secret in Supabase's vault.
- [x] **Step 3:** Open the URL in a private window and repeat the Task 14 scenarios, and re-check the severity 3–4 items from the heuristic evaluation on the live app. Confirm the sweep runs: a session idle for more than 30 minutes gets its `managed_session_id` cleared.
- [x] **Step 4:** Push the final code. Confirm on github.com that `/docs` holds the spec, this plan, the Impeccable notes, `docs/heuristic-evaluation.md` and `tests/evals/comparison.md`.

---

## What changed during the build

The plan above is what I agreed to before building. These are the places where the build went differently, and why. Each one has a test or a live check behind it.

**Signing in to Claude.** The plan assumed an Anthropic API key. I didn't want to pay for one, and the course gave us Workload Identity Federation instead: the app proves who it is with the identity token Vercel gives it and gets short-lived Claude access. There's no key to store or leak. An API key still works if one is ever set.

**How the answer reaches the patient.** The plan streamed the agent's answer word by word. Live testing showed two problems. The Manual Guide sometimes narrated its own steps ("I'm waiting on the safety check"), and it sometimes wrote its answer after handing it to the Redactor, which left patients with an empty reply. The patient now sees exactly the reply the Manual Guide hands to the Redactor, in one piece. A checklist ("Checking your question", "Reading your manual", "Writing your answer") shows progress in the meantime. The final review then found that showing anything before the safety check finished could let an answer appear for an emergency the keywords missed. So the reply is held until the safety check reports, and if it says emergency, the patient gets only the fixed 911 message.

**Time limit.** The plan said 90 seconds. Answers took up to about 90 seconds when several ran at once, so the limit is 110 seconds, counted from when the request arrives, under Vercel's 120-second maximum.

**The doctor line.** When both the app's keyword check and the agent added "Please contact your doctor right away", it showed twice. The app now shows it once.

**The manual files.** They're uploaded to Anthropic once and attached to each conversation, read-only, rather than built into the agent.

**Deleting history when a session can't be deleted.** The plan said to delete the rows anyway and let the cleanup job retry, but deleting the rows also loses the session id. A small table (`orphan_sessions`) now keeps just those ids until the cleanup job deletes them at Anthropic.

**Database permissions.** This Supabase project gives no table access by default. Migration 0002 grants signed-in users only what they need, and migration 0006 does the same for the server-only key used by the cleanup job and the failure counter. Neither has any access to another person's messages.

**Busy conversations.** The cleanup job skips any conversation that's in the middle of an answer, so it can never cut one off.

**Sign-in links.** Links failed when Gmail opened them in a different browser from the one that asked for them. Sign-in now works in whichever browser opens the link, and an expired or used link explains what to do.

**Google sign-in** was first on the cut list and was cut.

**Answer headers.** My live test showed a manual answer that said "the manual doesn't say" under the "From your manual" header. A manual answer now gets that header only when it cites a chapter.

**Accessibility.** An AudioEye scan of the live app found faint control borders and no skip link. Both are fixed across the app, with tests.

**Long messages.** A message over 2,000 characters is still turned away, unless it contains emergency words. Then it gets the 911 message.

**Order of tasks.** Task 7 was built before Task 6, because Task 6's live step needed Claude access, which came later.

### Known small issues, left for later

- Starting a new conversation in one browser tab ends a session that's still answering in another tab.
- Signed-in users can technically update two housekeeping columns on their own conversations (the session id and the busy flag). They can't see or touch anyone else's data.
- If history is deleted while an Anthropic session can't be reached, the screen doesn't say that cleanup is still pending (the cleanup job finishes it).
- A database error before the answer starts shows a plain error without the customer care number.
- The customer care number can break across two lines in the error message.
- Supabase's security advisor warns that the `pg_net` add-on (used by the cleanup job) sits in the public schema instead of `extensions`. It's low risk and the job works; moving it means reinstalling the add-on, so I left it for after submission.

