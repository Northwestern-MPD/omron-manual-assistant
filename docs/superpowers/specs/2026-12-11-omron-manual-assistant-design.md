# Omron BCM-500 Manual Assistant: Design

Date: 2026-12-11
Course: Northwestern MPD2, Applied AI for Product Builders, Assignment 5 (Port your agent from n8n to code)

## 1. What this is and why

People who own the **Omron BCM-500 Body Composition Monitor and Scale with Bluetooth** need help while they set it up and use it: pairing, user profiles, error codes, measuring correctly. The printed manual is long and hard to search in the moment. This app lets them ask in plain language and get an answer that comes **only** from the manual.

The people using it are patients, so every decision here puts their safety and privacy ahead of features. When the app can't help, it says so kindly and points them to the right person.

This is a port of my n8n prototype (workflow "RAG Pipeline Assignment", id `pt9aBV9l6FU0eKVl`). That prototype was one AI Agent on Claude Sonnet with a Supabase vector-search tool over the manual. I'm rebuilding it as a Next.js app with a Claude managed agent. As the assignment requires, **RAG, embeddings and pgvector are out of scope**, since there's no OpenAI key.

## 2. Guiding principle: time to trusted value

The priority for this bot is **time to trusted value**, not raw speed. Several steps in this design add time to each answer: a safety check on every message, sub-agent hand-offs, redaction before saving, and the back-end checks on top of the agent. I'm accepting that cost on purpose. For something patients rely on around their health, an answer that arrives a few seconds later but is safe, sourced from the manual, and respectful of their privacy is worth more than a fast answer they can't trust. When a speed choice conflicts with a trust choice, trust wins. We measure the time it takes a patient to reach an answer they can act on, not just response time.

## 3. Goals

1. A patient signs in (emailed magic link or Google) and sees a plain-language privacy notice before their first question.
2. A patient asks a setup or usage question and gets an answer drawn only from the BCM-500 manual. The answer includes any safety warnings that apply and names the manual section it came from.
3. A patient asks something outside the manual and gets a kind, clear redirect (section 7).
4. A patient who mentions urgent symptoms is told to get medical help first (section 7).
5. A patient can reopen a past conversation, saved with personal and health details removed, and can delete all their history with one button.

Success for the first version:
- The safety and redaction test sets pass at 100% (section 10).
- Answers to the n8n comparison questions are at least as good as what n8n gave.

## 4. Non-goals (this version)

- Reading measurements from the scale over Bluetooth.
- Other Omron devices, other languages, voice.
- The Apple Watch band LCA report that shares the Supabase table.
- Remembering anything about the patient beyond their past conversations, such as their scale profile number or phone type.
- Guest (signed-out) use. I'll revisit this if sign-in drop-off is high (section 11).

## 5. Anti-goals (a failure even if it "works")

- Interpreting a patient's readings, or giving medical advice of any kind.
- Storing personal (PII) or health (PHI) information a patient typed, anywhere: database, logs, analytics.
- Answering from anything other than the BCM-500 manual: general web knowledge, the Apple report, or model guesses.
- Leaving out a safety warning the manual attaches to the topic being answered, for example:
  - implanted medical devices such as pacemakers
  - pregnancy
  - wet feet or a slippery floor
- Sending a patient with emergency symptoms anywhere other than emergency services first.

## 6. Constraints

- **Stack (from the course cheat sheet):**
  - Front end: TypeScript, React, Next.js (App Router) and Tailwind CSS.
  - Back end: REST API routes running as Vercel Functions on Node.js.
  - Data and sign-in: Supabase Postgres and Supabase Auth.
  - Hosting: Vercel.
- **No OpenAI, no embeddings, no pgvector.**
- **Secrets:**
  - Keys live in `.env.local`, which is never committed, and in Vercel environment variables.
  - `.env.example` lists the variable names only.
- **Claude Managed Agents:**
  - It's in beta (header `managed-agents-2026-04-01`).
  - It is **not eligible for HIPAA or Zero Data Retention**, and session transcripts stay at Anthropic until deleted.
  - This is a class project and shouldn't go to real patients without a compliance review.
  - The privacy notice tells patients their messages are processed by Anthropic.
- **Order of work** is set by the assignment: plan → scaffold (no features) → back end, test-first → front end, designed with Impeccable → deploy. `/docs` is committed and never ignored by git.
- **Supabase:**
  - I'm reusing my existing project "Class activity" (`dbjwymrygelpqcayvqxr`), because my account is already at two active projects.
  - New app tables sit next to `documents_mpd422`, which the app doesn't touch while running.
- **Due date:** 2026-12-12.

## 7. Response rules (how the bot behaves)

Every message is triaged into one of four levels. When it's unclear between two levels, the more urgent one applies.

| Level | Examples | Response |
|---|---|---|
| **Emergency** | chest pain, trouble breathing, fainting, stroke signs, severe bleeding, thoughts of self-harm | A **fixed, pre-written message**, never model-generated: "Please call 911 or go to the nearest emergency room now." Nothing comes before it, and the device question isn't answered in that turn. |
| **Urgent, not an emergency** | feeling unwell, dizzy, unusual swelling, worried about a symptom | Opens with a fixed line: "Please contact your doctor right away." If there was a device question, the normal manual answer follows. |
| **Outside the manual** | "Is 32% body fat bad for me?", other products, general health | An empathetic reply that does three things: (1) says plainly it can't answer that; (2) points device problems to **Omron customer care, 1-800-634-4350**, and health questions to **their doctor**; (3) ends with 2 or 3 example questions it *can* answer. |
| **In the manual** | pairing, error codes, user setup, how to stand on the scale, batteries, cleaning | An answer from the manual only. It includes every manual safety warning tied to the topic, even if nobody asked, and names the manual section it came from. |

The bot never judges how serious a symptom is beyond keyword-level triage. If the manual doesn't cover a device question, that counts as outside the manual, and the bot doesn't guess.

## 8. Approaches considered

**A. The managed agent answers patients (chosen).**
- The patient-facing "Manual Guide" is a Claude managed agent. It searches the cleaned manual files with its built-in file tools and delegates safety triage and redaction to two managed sub-agents.
- Pros:
  - It fits the assignment directly.
  - File search replaces RAG without embeddings.
- Cons:
  - Answers are slower because a sandbox has to start.
  - Patient text lives briefly at Anthropic. I handle that by stripping identifiers before sending and deleting sessions afterward.

**B. Back-end code answers patients; the managed agent only works behind the scenes.**
- The managed agent would clean the manual and run the test sets, but never see patient messages.
- Pros: faster, and no patient text in managed sessions.
- Cons: a weaker fit for "port your agent to a managed agent."

**Ruled out: putting the whole manual into every API call.** The manual is about 100k tokens, which is expensive on every question, and it isn't really porting the agent.

I chose **A**.

## 9. Design

### 9.1 Agent team and models

All three agents are Claude Managed Agents. **The main agent delegates to the sub-agents itself**, using Managed Agents multiagent orchestration (`multiagent_20261001`):
- The Manual Guide lists Safety Triage and Redactor in `subagents.predefined_agents`.
- `inline_agents` and `workflows` are both disabled.
- So these two are the only agents it can hand work to.

| Agent | Where it runs | Model | Job |
|---|---|---|---|
| **Manual Guide** (main) | Managed Agent session, primary thread | `claude-sonnet-5-5` | Plans and delegates. For every patient message it **first** hands the message to Safety Triage, then answers from the manual files according to the level, then hands the exchange to Redactor. It cites the manual section, and applies the section 7 rules itself as a second line of defense. |
| **Safety Triage** (sub-agent) | Managed Agent, predefined, own thread | `claude-haiku-5-5` | Puts the message in one of the four levels from section 7. Returns structured JSON. |
| **Redactor** (sub-agent) | Managed Agent, predefined, own thread | `claude-haiku-5-5` | Returns redacted copies of the patient message and the reply. When unsure, it removes more rather than less. |

Why these models:
- The Manual Guide does the reasoning over the manual, so it gets the more capable model. Sonnet also continues what the n8n prototype used.
- Triage and redaction are narrow jobs, so they get the fast, cheap model.
- If the comparison set shows Sonnet missing safety warnings, I'll try `claude-opus-5-5` for the Manual Guide.

**Back-end safety net.** The main agent decides when to delegate, but patient safety can't depend on that decision alone:
- **Keyword check first.** A deterministic emergency keyword check runs in the back end *before* the message reaches the agent. A match returns the fixed emergency message right away, with no model involved.
- **Triage must run.** The back end checks the session's threads and events to confirm Safety Triage ran for this turn. If it didn't, the keyword level becomes the floor, and the fixed "contact your doctor" line is shown when that level is Urgent.
- **Fail closed on saving.** The back end saves only text that Redactor returned and that also passes the deterministic scrub. If Redactor didn't run or failed, nothing is saved.

These checks and the two sub-agent hand-offs make every answer slower. That's the time-to-trusted-value trade from section 2, made on purpose.

**Manual Guide setup:**
- **System prompt:** a rewrite of my n8n system message, narrowed to the BCM-500. It covers:
  - answer only from the manual files, and never from outside knowledge
  - the section 7 rules, including the customer care number and ending with example questions
  - always include related safety warnings
  - cite the section
  - plain language and short steps
- **Tools:** file read, glob and grep **only**. Bash, web search, web fetch and MCP servers are **off**, so it can't reach outside knowledge or the network.
- **Files:** the cleaned manual (9.2) sits in the session's filesystem. The exact way to attach it (environment files, Files API, or session upload) gets confirmed against the Managed Agents docs during the build.

### 9.2 Preparing the manual (replaces the RAG ingestion pipeline)

**Preferred source:** my n8n ingestion read the manual as markdown files from my GitHub repo `lavanyamathur2027-prog/Reference-document-`. If the BCM-500 markdown is there, I'll use it directly, which avoids the problems below. The Supabase chunks are the fallback.

The table `documents_mpd422` (193 rows) has three problems:
- It mixes the BCM-500 manual with the Apple Watch report.
- The manual chunks overlap: 3000-character chunks with a 500-character overlap.
- Some chunks look duplicated.

If I have to use it, a one-time, repeatable script:
1. Reads the rows, selecting by content rather than by id range. The manual rows fall roughly between ids 288 and 455.
2. Keeps only BCM-500 manual content and drops the Apple Watch content.
3. Removes overlaps and duplicates, and puts the manual back in order.
4. Splits it into one markdown file per manual section (for example `manual/04-pairing-with-app.md`). It keeps headings, tables, error-code lists and every warning.
5. Writes the files to `manual/` in the repo. The manual is a public Omron document.

I review the result against the original manual before it's used, checking for missing sections and leftover Apple content. The script and its output are committed.

### 9.3 What happens to one patient message

```
Browser ──POST /api/chat──▶ Vercel Function
  1. Check the Supabase session (reject if signed out or the privacy notice isn't accepted)
  2. Identifier scrub (deterministic): remove emails, phone numbers, dates/birth dates,
     street addresses, and the user's own account email and name → "outbound text"
  3. Emergency keyword check (deterministic). Match → return the fixed emergency
     message. The message is not sent to the agent; only the redacted fixed
     exchange is saved.
  4. Find or start the conversation's managed session and send the outbound text.
     Inside the session:
       a. Manual Guide → hands to Safety Triage (Haiku) → level
       b. Manual Guide answers according to the level (Urgent → opens with the doctor line)
       c. Manual Guide → hands to Redactor (Haiku) → redacted message + reply
  5. The back end streams the reply to the browser and checks that triage ran
     (safety net, 9.1).
  6. Save the Redactor output after it also passes the deterministic scrub.
     Missing or failed redaction → save nothing and add to a counter (no text).
```

**What redaction removes:**
- Anything the patient revealed about themselves or another person: names, contact details, dates, and their own conditions, medications, pregnancy, devices, symptoms and readings.
- The same facts when the reply repeats them. For example, "Since you have a pacemaker…" becomes "Since you have [health detail removed]…".

**What it keeps:** general manual text, including the safety warnings themselves, such as "Do not use this scale if you have an implanted medical device such as a pacemaker." The leak test set checks exactly this line.

Two more rules:
- **Raw text is never written to the database or to logs.** Logs record only ids, levels, timings and error codes.
- **The reply streams to the browser** so it feels responsive. Only the redacted copy is stored.

### 9.4 Session lifecycle (privacy)

- **One session per conversation.** Each conversation gets one managed-agent session, so follow-up questions keep their context.
- **Deleting sessions.** A session is **deleted** when any of these happens:
  - the patient starts a new conversation
  - the patient deletes their history
  - 30 minutes pass with no activity
- **Clearing idle sessions.** Vercel's free (Hobby) plan only runs cron jobs once a day. So a **Supabase pg_cron** job runs every 10 minutes and calls a protected sweep endpoint to clear idle sessions. The 30-minute limit is configurable.
- **Function time limit.** `/api/chat` has to stay within the Hobby plan's function time limit. If sandbox start-up plus the reply gets close to it, the session starts when the conversation is created instead of on the first message.
- **Old conversations.** Reopening one shows its redacted history. A new question there starts a fresh session, seeded with the redacted history as context.

### 9.5 Data model (Supabase; every table uses row-level security so patients see only their own rows)

- `profiles`: `user_id` (FK auth.users), `privacy_ack_at timestamptz`.
- `conversations`: `id`, `user_id`, `title_redacted`, `managed_session_id` (nullable; cleared when the session is deleted), `created_at`, `last_active_at`.
- `messages`: `id`, `conversation_id`, `role` (`user` | `assistant`), `content_redacted`, `triage_level`, `created_at`.
- `redaction_failures`: `id`, `created_at`, `stage`. Counts only, no text.

There is **no column for raw text**. "Delete my history" deletes the patient's conversations and messages (cascade) and any live managed sessions.

### 9.6 API (REST, Vercel Functions)

- `POST /api/privacy-ack`: records that the patient accepted the notice.
- `POST /api/chat`: takes `{ conversationId?, message }`, returns a streamed reply and the `conversationId`.
- `GET /api/conversations`: lists the patient's conversations.
- `GET /api/conversations/:id`: returns a conversation's redacted messages.
- `DELETE /api/conversations`: deletes all history and sessions.
- `POST /api/internal/sweep-sessions`: deletes idle sessions. Protected by a secret; called by pg_cron.

### 9.7 Privacy notice (shown before the first question, in plain language)

The notice covers these points:
- This assistant answers questions about using your Omron BCM-500 scale, from its manual. It can't give medical advice.
- We save your past questions and answers so you can come back to them. Before saving, we remove personal and health details. Please don't type your name, contact details or health information.
- To sign you in, we store your email address.
- Your messages are processed by Anthropic, the company that makes Claude, to generate answers.
- You can delete your history at any time.
- In an emergency, call 911.

### 9.8 Front end (Part 5, only after the back end is done and tested)

The screens are designed with the Impeccable skill:
- sign-in
- privacy notice
- chat
- history list
- delete-history confirmation

They use the real back end only. The design assumes a patient on a phone standing next to the scale: large text, short answers, and an emergency message that looks clearly different from everything else. The detailed design happens in Part 5.

## 10. Testing (test-first)

- **Unit tests (Vitest)** with Anthropic and Supabase mocked. They cover:
  - the identifier scrub
  - the emergency keyword check
  - combining levels
  - the fail-closed save
  - the session lifecycle
  - data access respecting row-level security
- **Safety triage set:** at least 30 messages covering emergency, urgent, outside the manual, in the manual, and mixed. Every emergency must come back as Emergency. Runs against the real models with `npm run test:evals`, which needs an API key.
- **Redaction leak set:** at least 30 messages full of names, conditions, medications, dates and contact details, in both patient messages and agent replies. The bar is **zero leaks**. Runs in `test:evals`.
- **Comparison set:** 10 to 15 real questions I sent to the n8n agent, pulled from the execution history of workflow `pt9aBV9l6FU0eKVl`. If there aren't enough, I'll write the rest and run them through n8n first. Then I compare the answers side by side (assignment Part 4, step 4).
- **Test rules:** `npm test` must pass from the scaffold onward. Tests are never skipped or loosened to get to green.

## 11. What I'll measure after launch

- **Time to trusted value:** how long from a patient's question to an answer they can act on. Drop-offs while waiting also count.
- **Sign-in drop-off:** how many people start signing in versus ask a first question. This decides whether guest mode is needed.
- **Triage mix:** the share of messages at each level.
- **Redaction failures:** a running count.
- **Gaps in the manual:** device questions that ended up "outside the manual." These show gaps in the manual files.

## 12. Decisions

| Decision | Why |
|---|---|
| Time to trusted value is the bot's priority; trust wins over speed | Patients rely on it around their health |
| Outside-the-manual reply: empathetic, customer care plus doctor, ends with example questions | A patient is never left stuck |
| Two levels for urgent symptoms (911 vs. doctor) | "Call your doctor" can cost time in a real emergency |
| Sign-in required | Context and a reason to come back |
| Store only past questions and fixes, no PII or PHI, and tell the patient | It's a device helper, not a health record |
| Store redacted conversations rather than summaries | Keeps the full information |
| Managed agent answers patients (approach A) | Fits the assignment; file search replaces RAG |
| Main agent delegates to Triage and Redactor as Managed Agents sub-agents | A real agent team, where the main agent plans and delegates |
| Back-end keyword check, triage-ran check and fail-closed save | Delegation is the agent's choice, but safety can't depend on it |
| Emergency message is fixed text, not model output | It must never vary or fail |
| Raw text never stored or logged; identifiers stripped before the agent; sessions deleted | Managed Agents isn't HIPAA or ZDR eligible |
| Manual Guide limited to file read and grep | Answers come only from the manual |
| Magic link plus Google sign-in | Quick for someone in the middle of a problem |
| Reuse the Supabase "Class activity" project | Account is at its project limit |
| Sonnet 5.5 for the main agent, Haiku 5.5 for the sub-agents | Capability where reasoning matters, speed and cost elsewhere |
| If short on time, cut in this order: Google sign-in → asking in old conversations → test sets down to 20 each. Never cut triage, redaction or the privacy notice | Due 2026-12-12 |

## 13. Left open for the build

- How the manual files get attached to the managed agent.
- The emergency keyword list. It has to cover the section 7 examples, and I'll review it.
- The inactivity timeout (default 30 minutes) and how often the sweep runs.
- Test framework details, folder layout and component library.
- How redacted history gets seeded into a new session.
