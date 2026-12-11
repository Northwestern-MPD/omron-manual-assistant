/**
 * `npx tsx scripts/smoke.ts "question"`: sends one question through the real agent team
 * and prints the reply plus what Safety Triage and the Redactor reported. Deletes the session after.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { deleteSession, startSession, streamTurn } from '../lib/agents/managed';

const envFile = path.resolve(__dirname, '..', '.env.local');
if (existsSync(envFile)) process.loadEnvFile(envFile);

async function main() {
  const question = process.argv[2] ?? 'How do I replace the batteries?';
  const sessionId = await startSession();
  const started = Date.now();
  try {
    const turn = await streamTurn(sessionId, question, (t) => process.stdout.write(t));
    console.log(`\n\n--- ${((Date.now() - started) / 1000).toFixed(1)}s`);
    console.log('triage:', JSON.stringify(turn.triage));
    console.log('redaction:', turn.redaction ? 'received' : 'MISSING');
    if (turn.redaction) console.log(JSON.stringify(turn.redaction, null, 2));
  } finally {
    await deleteSession(sessionId);
  }
}

main().catch((err) => {
  console.error('Smoke test failed:', err instanceof Error ? `${err.name}: ${err.message}` : err);
  process.exit(1);
});
