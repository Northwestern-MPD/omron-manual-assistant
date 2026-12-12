# Ask My Scale

Ask a question about your Omron BCM-500 Body Composition Monitor and Scale in plain language, and get an answer drawn only from its manual.

**Live app:** https://omron-manual-assistant.vercel.app

I built this for Northwestern MPD2, Applied AI for Product Builders, Assignment 5. It's a port of my n8n agent to code plus a team of Claude managed agents. It's an independent class project, not affiliated with Omron, and not medical advice. In an emergency, call 911.

## What it does

- Answers setup and usage questions (pairing, error codes, users, batteries, cleaning) from the manual, with every safety warning that applies and the chapter it came from.
- Gives a fixed 911 message for emergency symptoms, with no AI involved, and tells people with urgent symptoms to contact their doctor first.
- When the manual doesn't cover something, it says so kindly and points to Omron customer care (1-800-634-4350) or the patient's doctor, with example questions it can answer.
- Never interprets a reading or gives medical advice.
- Saves past conversations only after personal and health details are removed. History can be deleted with one button.

## How it works

A signed-in patient's message is first checked by the app itself: identifiers are removed and emergency words are caught. Then it goes to the **Manual Guide** (Claude Sonnet 5.5), a managed agent that can only read the manual. The Manual Guide asks **Safety Triage** (Claude Haiku 5.5) what kind of message it is, answers from the manual, and hands the exchange to the **Redactor** (Claude Haiku 5.5), which removes personal details before anything is saved. The app double-checks each step and refuses to save anything that wasn't cleaned.

Stack: Next.js, TypeScript, React and Tailwind on Vercel; Supabase for sign-in and Postgres with row-level security; Claude Managed Agents. No RAG, no embeddings, no OpenAI.

## Documents

- Design: [`docs/superpowers/specs/2026-12-11-omron-manual-assistant-design.md`](docs/superpowers/specs/2026-12-11-omron-manual-assistant-design.md)
- Build plan, and what changed during the build: [`docs/superpowers/plans/2026-12-11-omron-manual-assistant.md`](docs/superpowers/plans/2026-12-11-omron-manual-assistant.md)
- Heuristic evaluation: [`docs/heuristic-evaluation.md`](docs/heuristic-evaluation.md)
- n8n vs. this app, side by side: [`tests/evals/comparison.md`](tests/evals/comparison.md)
- Product brief and design system: [`PRODUCT.md`](PRODUCT.md), [`DESIGN.md`](DESIGN.md)

## Results

- 198 unit tests, all passing (`npm test`).
- Safety sorting against the real model: 34 of 34 correct, every emergency caught.
- Cleanup against the real model: 32 messages full of personal details, 0 leaks, no manual warnings lost.
- Accessibility: because this is a healthcare app, I scanned it with AudioEye against the WCAG rules used for ADA accessibility. It found 2 issues (faint control borders, no skip link), and both are fixed and tested.
- Same accuracy as my n8n version on 11 questions, and safer on the three that matter most. Slower, by design.

## Run it locally

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the values. With Vercel linked, `npx vercel env pull .env.local` does this.
3. `npm run dev`, then open http://localhost:3000

Other commands: `npm test` (unit tests), `npm run test:evals` (real-model safety and cleanup tests), `npm run check` (confirms the Claude connection).
