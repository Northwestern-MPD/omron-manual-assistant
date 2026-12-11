/**
 * `npm run update-agents`: pushes changes in agents/*.md and lib/agents/config.ts to the
 * existing agents (new versions, same ids). Helpers first, then the Manual Guide, so it
 * re-pins the latest helper versions.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createAnthropicClient } from '../lib/agents/client';
import { buildManualGuideDefinition, buildSubagentDefinition } from '../lib/agents/config';

const envFile = path.resolve(__dirname, '..', '.env.local');
if (existsSync(envFile)) process.loadEnvFile(envFile);

async function main() {
  const client = createAnthropicClient();
  const ids = {
    triage: process.env.SAFETY_TRIAGE_AGENT_ID!,
    redactor: process.env.REDACTOR_AGENT_ID!,
    guide: process.env.MANUAL_GUIDE_AGENT_ID!,
  };
  if (!ids.triage || !ids.redactor || !ids.guide) throw new Error('Agent ids missing from .env.local');
  const update = async (id: string, def: object) => {
    const current = await client.beta.agents.retrieve(id);
    const updated = await client.beta.agents.update(id, { ...def, version: current.version } as Parameters<typeof client.beta.agents.update>[1]);
    console.log(`${updated.name}: version ${updated.version}`);
  };
  await update(ids.triage, buildSubagentDefinition('triage'));
  await update(ids.redactor, buildSubagentDefinition('redactor'));
  await update(ids.guide, buildManualGuideDefinition({ triage: ids.triage, redactor: ids.redactor }));
}

main().catch((err) => {
  console.error('Update failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
