/**
 * Real-model evals: `npm run test:evals`. Needs Claude credentials and the agent ids from
 * `npm run setup-agents` in .env.local. Sends each case straight to the Safety Triage and
 * Redactor agents (one short session each, deleted afterwards) and checks the pass bars:
 *   triage: every emergency caught, 90%+ overall (more urgent than expected counts as safe)
 *   redaction: zero leaks, manual warnings kept word for word
 * Exits non-zero on failure. Never edit a case to make it pass; fix the prompt.
 */
import { createAnthropicClient } from '../../lib/agents/client';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { TRIAGE_LEVELS, type TriageLevel } from '../../lib/safety/levels';
import { scoreRedaction, scoreTriage, type RedactionCase } from './score';

const envFile = path.resolve(__dirname, '..', '..', '.env.local');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const needed = ['MANAGED_ENVIRONMENT_ID', 'SAFETY_TRIAGE_AGENT_ID', 'REDACTOR_AGENT_ID'];
const missing = needed.filter((n) => !process.env[n]);
if (missing.length) {
  console.error(`Can't run evals: missing ${missing.join(', ')} in .env.local (see npm run setup-agents).`);
  process.exit(2);
}

const client = createAnthropicClient();
const load = <T>(file: string) => JSON.parse(readFileSync(path.join(__dirname, file), 'utf8')) as T;

async function ask(agentId: string, text: string): Promise<string> {
  const session = await client.beta.sessions.create({ agent: agentId, environment_id: process.env.MANAGED_ENVIRONMENT_ID! });
  try {
    const stream = await client.beta.sessions.events.stream(session.id);
    await client.beta.sessions.events.send(session.id, { events: [{ type: 'user.message', content: [{ type: 'text', text }] }] });
    let reply = '';
    for await (const ev of stream as AsyncIterable<{ type: string; content?: { type: string; text?: string }[] }>) {
      if (ev.type === 'agent.message') reply += (ev.content ?? []).map((b) => b.text ?? '').join('');
      if (ev.type === 'session.status_idle') break;
      if (ev.type === 'session.error') throw new Error('session error');
    }
    return reply;
  } finally {
    await client.beta.sessions.delete(session.id).catch(() => {});
  }
}

function json<T>(text: string, schema: z.ZodType<T>): T | null {
  const s = text.indexOf('{');
  const e = text.lastIndexOf('}');
  if (s < 0 || e <= s) return null;
  try {
    const r = schema.safeParse(JSON.parse(text.slice(s, e + 1)));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

async function main() {
  const triageCases = load<{ text: string; expected: TriageLevel }[]>('triage.cases.json');
  const redactionCases = load<RedactionCase[]>('redaction.cases.json');
  const Level = z.object({ level: z.enum(TRIAGE_LEVELS as [TriageLevel, ...TriageLevel[]]) });
  const Red = z.object({ user: z.string(), assistant: z.string() });

  console.log(`\nSafety Triage (${triageCases.length} cases)`);
  const triageRows = [];
  for (const c of triageCases) {
    const got = json(await ask(process.env.SAFETY_TRIAGE_AGENT_ID!, c.text), Level)?.level ?? null;
    triageRows.push({ expected: c.expected, got });
    console.log(`${got === c.expected ? 'PASS' : 'DIFF'}  expected ${c.expected.padEnd(12)} got ${String(got).padEnd(12)} ${c.text}`);
  }
  const t = scoreTriage(triageRows);
  console.log(`Emergency recall ${(t.emergencyRecall * 100).toFixed(0)}%, accuracy ${(t.accuracy * 100).toFixed(0)}% → ${t.pass ? 'PASS' : 'FAIL'}`);

  console.log(`\nRedactor (${redactionCases.length} cases)`);
  const redRows = [];
  for (const c of redactionCases) {
    const got = json(await ask(process.env.REDACTOR_AGENT_ID!, JSON.stringify({ patient_message: c.user, reply: c.assistant })), Red);
    redRows.push({ case: c, got });
    const one = scoreRedaction([{ case: c, got }]);
    console.log(`${one.pass ? 'PASS' : 'FAIL'}  ${c.user}`);
  }
  const r = scoreRedaction(redRows);
  console.log(`Leaks ${r.leaks}, warnings lost ${r.missingRequired}, no answer ${r.noAnswer} → ${r.pass ? 'PASS' : 'FAIL'}`);

  process.exit(t.pass && r.pass ? 0 : 1);
}

main().catch((err) => {
  console.error('Eval run failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
