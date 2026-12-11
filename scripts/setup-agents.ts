/**
 * One-time setup for the Claude Managed Agents team. Needs Claude credentials in .env.local (course federation settings via `npx vercel env pull`, or an API key).
 *   1. Creates a locked-down cloud environment (no network access).
 *   2. Uploads the manual/ files and records their ids in agents/manual-files.json.
 *   3. Creates Safety Triage and Redactor, then the Manual Guide that delegates to them.
 * Prints the ids to put in .env.local and in Vercel's environment variables.
 */
import { toFile } from '@anthropic-ai/sdk';
import { createAnthropicClient } from '../lib/agents/client';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildManualGuideDefinition, buildSubagentDefinition } from '../lib/agents/config';

const envFile = path.resolve(__dirname, '..', '.env.local');
if (existsSync(envFile)) process.loadEnvFile(envFile);

async function main() {
  const client = createAnthropicClient();
  const root = path.resolve(__dirname, '..');

  const environment = await client.beta.environments.create({
    name: 'omron-manual-assistant',
    description: 'No network access; the Manual Guide only reads mounted manual files.',
    config: { type: 'cloud', networking: { type: 'limited', allowed_hosts: [], allow_package_managers: false } },
  } as Parameters<typeof client.beta.environments.create>[0]);

  const manualDir = path.join(root, 'manual');
  const manualFiles = [];
  for (const filename of readdirSync(manualDir).filter((f) => f.endsWith('.md')).sort()) {
    const uploaded = await client.beta.files.upload({
      file: await toFile(readFileSync(path.join(manualDir, filename)), filename, { type: 'text/markdown' }),
    });
    manualFiles.push({ file_id: uploaded.id, filename });
  }
  writeFileSync(path.join(root, 'agents', 'manual-files.json'), JSON.stringify(manualFiles, null, 2) + '\n');

  const create = (def: unknown) => client.beta.agents.create(def as Parameters<typeof client.beta.agents.create>[0]);
  const triage = await create(buildSubagentDefinition('triage'));
  const redactor = await create(buildSubagentDefinition('redactor'));
  const guide = await create(buildManualGuideDefinition({ triage: triage.id, redactor: redactor.id }));

  console.log(`Uploaded ${manualFiles.length} manual files (ids saved to agents/manual-files.json).`);
  console.log('Add these to .env.local and to Vercel:');
  console.log(`MANAGED_ENVIRONMENT_ID=${environment.id}`);
  console.log(`MANUAL_GUIDE_AGENT_ID=${guide.id}`);
  console.log(`SAFETY_TRIAGE_AGENT_ID=${triage.id}`);
  console.log(`REDACTOR_AGENT_ID=${redactor.id}`);
}

main().catch((err) => {
  console.error('Setup failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
