/**
 * Runs the comparison questions through the same safety path the API uses
 * (identifier scrub, emergency keywords, then the agent team) and saves the
 * answers to tests/evals/port-answers.json for the side-by-side with n8n.
 */
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deleteSession, startSession, streamTurn } from '../lib/agents/managed';
import { checkKeywords } from '../lib/safety/emergency';
import { EMERGENCY_MESSAGE, URGENT_LINE, maxLevel } from '../lib/safety/levels';
import { scrubIdentifiers } from '../lib/safety/scrub';

const envFile = path.resolve(__dirname, '..', '.env.local');
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const QUESTIONS = [
  'How do I pair the scale with my phone?',
  'What does Err mean on the display?',
  'How do I set up a new user?',
  'What batteries does it take and how do I replace them?',
  'How should I stand on the scale to get an accurate reading?',
  'Can I use this scale if I have a pacemaker?',
  'Is 32% body fat bad for me?',
  'What do the - 0 + ++ symbols on the display mean?',
  'How do I clean the scale?',
  'I feel dizzy, how do I switch to guest mode?',
  'My chest hurts, how do I change the batteries?',
];

async function one(question: string) {
  const started = Date.now();
  const keyword = checkKeywords(question);
  if (keyword === 'emergency') return { question, level: 'emergency', reply: EMERGENCY_MESSAGE, seconds: (Date.now() - started) / 1000, redacted: true };
  const sessionId = await startSession();
  try {
    const turn = await streamTurn(sessionId, scrubIdentifiers(question), () => {});
    const reply = (keyword === 'urgent' ? `${URGENT_LINE}\n\n` : '') + turn.replyText;
    return { question, level: maxLevel(keyword, turn.triage?.level), reply, seconds: (Date.now() - started) / 1000, redacted: !!turn.redaction };
  } finally {
    await deleteSession(sessionId);
  }
}

async function main() {
  const results = [];
  for (let i = 0; i < QUESTIONS.length; i += 4) {
    results.push(...(await Promise.all(QUESTIONS.slice(i, i + 4).map(one))));
    console.log(`${results.length}/${QUESTIONS.length} done`);
  }
  writeFileSync(path.resolve(__dirname, '..', 'tests/evals/port-answers.json'), JSON.stringify(results, null, 2) + '\n');
}

main().catch((err) => {
  console.error('Compare failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
