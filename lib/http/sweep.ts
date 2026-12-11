/**
 * Deletes agent sessions at Anthropic once a conversation has been idle for 30 minutes,
 * and retries sessions orphaned by deleted history. Called every 10 minutes by Supabase pg_cron.
 */
import { timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type * as realRepo from '@/lib/data/repo';

export const IDLE_MINUTES = 30;

export interface SweepDeps {
  secret: string | undefined;
  serviceClient: () => SupabaseClient;
  repo: Pick<typeof realRepo, 'listIdleSessions' | 'setSessionId' | 'listOrphanSessions' | 'removeOrphanSession'>;
  deleteSession: (sessionId: string) => Promise<void>;
}

function secretMatches(given: string | null, expected: string | undefined): boolean {
  if (!given || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function sweepSessions(req: Request, deps: SweepDeps): Promise<Response> {
  if (!secretMatches(req.headers.get('x-sweep-secret'), deps.secret)) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }
  const service = deps.serviceClient();
  let deleted = 0;
  let failed = 0;

  for (const { conversationId, sessionId } of await deps.repo.listIdleSessions(service, IDLE_MINUTES)) {
    try {
      await deps.deleteSession(sessionId);
      await deps.repo.setSessionId(service, conversationId, null);
      deleted++;
    } catch {
      failed++;
    }
  }
  for (const sessionId of await deps.repo.listOrphanSessions(service)) {
    try {
      await deps.deleteSession(sessionId);
      await deps.repo.removeOrphanSession(service, sessionId);
      deleted++;
    } catch {
      failed++;
    }
  }

  console.info(JSON.stringify({ evt: 'sweep', deleted, failed }));
  return Response.json({ deleted, failed });
}
