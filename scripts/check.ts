/**
 * `npm run check`: confirms this machine can reach Claude with the course credentials.
 * Run `npx vercel env pull .env.local` first so the Vercel identity token is present.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createAnthropicClient } from '../lib/agents/client';

const envFile = path.resolve(__dirname, '..', '.env.local');
if (existsSync(envFile)) process.loadEnvFile(envFile);

async function main() {
  const client = createAnthropicClient();
  const agents = await client.beta.agents.list({ limit: 5 });
  console.log(`Connected to Claude. Managed agents visible in this workspace: ${agents.data.length}.`);
}

main().catch((err) => {
  console.error('Check failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
